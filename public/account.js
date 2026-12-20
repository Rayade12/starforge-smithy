// 별빛 대장간 — 구글 로그인과 계정 저장 (화면 쪽).
// - 게임 모음(허브)에서 열리면 주소의 #hub_login=<구글 토큰> 으로 바로 로그인합니다 (토큰은 주소에서 지움).
// - 아니면 머리줄의 구글 버튼으로 로그인하거나, 로그인 없이 지금처럼 이 브라우저에만 저장하며 놉니다.
// - 로그인 중에도 브라우저 저장은 계속하고, 바뀐 기록을 잠시 모아 서버로 보냅니다.
// 서버 쪽은 server.js 의 /api/… 입니다.

/** 로그인 서버 주소. 실서비스 화면은 정적 사이트라 로그인·저장은 따로 떠 있는 API 서비스(Node, server.js)가 맡습니다.
 *  표에 없는 주소(내 PC 의 Node 서버 등)는 같은 주소의 /api 를 씁니다.
 *  내 PC 에서만 ?api=http://localhost:포트 로 바꿔 시험할 수 있습니다. */
const API_BY_HOST = { 'starforge-smithy.onrender.com': 'https://starforge-smithy-api.onrender.com' };
const API = (() => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const q = local && new URLSearchParams(location.search).get('api');
  if (q && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(q)) return q;
  return API_BY_HOST[location.host] || '';
})();
const TOKEN_KEY = 'starforge-token'; // 다른 주소의 서버라 쿠키 대신 이 토큰을 Authorization 에 실어 보냄
const WAKE_MS = 90000; // 무료 서버가 잠들어 있으면 깨어날 때까지 기다리는 시간

const OWNER_KEY = 'starforge-owner'; // 이 브라우저의 저장이 어느 계정(uid) 것인지
const BACKUP_KEY = 'starforge-save-backup'; // 로그인 때 계정 기록으로 바뀌기 전의 이 브라우저 기록
const PUSH_DELAY = 1500;

/** 허브에서 넘어온 구글 토큰. 모듈을 읽자마자 꺼내고 주소에서 지웁니다. */
const hubToken = (() => {
  const m = /(?:^#|&)hub_login=([^&]+)/.exec(location.hash || '');
  if (!m) return null;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 주소는 그대로 */ }
  try { return decodeURIComponent(m[1]); } catch { return null; }
})();

let hooks;
let cfg = null;
let account = null; // { uid, name, picture }
let pending = null;
let timer = null;
let status = 'ok'; // ok | sync | err

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 무시 */ } };

const lsDel = (k) => { try { localStorage.removeItem(k); } catch { /* 무시 */ } };

async function call(method, url, body, extra = {}) {
  if (method === 'POST' && !body) body = {}; // 서버는 POST 를 JSON 으로만 받습니다
  const headers = body ? { 'content-type': 'application/json' } : {};
  const token = lsGet(TOKEN_KEY);
  if (token) headers.authorization = 'Bearer ' + token;
  const res = await fetch(API + url, {
    method,
    credentials: API ? 'omit' : 'same-origin',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    ...extra,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || String(res.status)), { status: res.status });
  return data;
}

/** 잠든 무료 서버가 깨어날 때까지 (최대 WAKE_MS) 다시 시도합니다. 서버가 답한 오류는 바로 넘깁니다. */
async function callWaking(method, url, body) {
  const until = Date.now() + WAKE_MS;
  for (;;) {
    try {
      return await call(method, url, body);
    } catch (e) {
      const retry = !e.status || e.status === 502 || e.status === 503 && e.message !== 'login off';
      if (!retry || Date.now() > until) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

const played = (s) => !!(s && s.stats && (s.stats.attempts || s.stats.hunts || s.stats.sold || s.stats.crafted));

/** 로그인 직후: 이 브라우저의 기록과 계정 기록 중 무엇을 쓸지 정합니다. */
function adopt(r) {
  account = r.user;
  const localState = hooks.getState();
  const owner = lsGet(OWNER_KEY);
  const server = r.save;
  if (!server && (!owner || owner === account.uid)) {
    // 처음 로그인: 지금까지 이 브라우저에서 (로그인 없이) 키운 기록을 계정으로 옮깁니다.
    queueSave(localState, true);
  } else if (!server) {
    // 다른 계정이 쓰던 기기에서 새 계정: 앞 계정의 기록은 넘기지 않고 새로 시작합니다.
    if (played(localState)) lsSet(BACKUP_KEY, JSON.stringify(localState));
    hooks.setState(hooks.fresh());
    queueSave(hooks.getState(), true);
  } else if (owner === account.uid && (localState.t || 0) > (server.t || 0)) {
    // 같은 계정인데 이 브라우저 기록이 더 새것 (지난번에 못 보낸 기록): 서버로 보냅니다.
    queueSave(localState, true);
  } else {
    if (owner !== account.uid && played(localState)) lsSet(BACKUP_KEY, JSON.stringify(localState));
    hooks.setState(server);
  }
  lsSet(OWNER_KEY, account.uid);
  renderAccount();
}

async function login(credential) {
  const r = await callWaking('POST', '/api/login', { credential });
  if (!r.user) throw new Error(r.error || 'login failed');
  if (r.token) lsSet(TOKEN_KEY, r.token);
  adopt(r);
}

/** 바뀐 기록을 서버로 보냅니다 (잠시 모아서). 로그인 안 했으면 아무 것도 안 합니다. */
export function queueSave(state, now = false) {
  if (!account) return;
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, now ? 0 : PUSH_DELAY);
}

async function flush(keepalive = false) {
  clearTimeout(timer);
  timer = null;
  if (!account || !pending) return;
  const save = pending;
  pending = null;
  setStatus('sync');
  try {
    await call('POST', '/api/save', { save }, keepalive ? { keepalive: true } : {});
    setStatus(pending ? 'sync' : 'ok');
  } catch (e) {
    if (e.status === 401) { account = null; lsDel(TOKEN_KEY); renderAccount(); return; } // 로그인이 끝남
    if (!pending) pending = save;
    setStatus('err');
    timer = setTimeout(flush, 15000);
  }
}

function setStatus(s) {
  status = s;
  const dot = document.getElementById('acctState');
  if (dot) {
    dot.textContent = { ok: '☁', sync: '☁…', err: '⚠' }[s];
    dot.title = { ok: '저장됨', sync: '저장 중', err: '서버 저장 실패 · 기기에는 저장됨' }[s];
  }
}

function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

function renderAccount() {
  const box = document.getElementById('acct');
  if (!box) return;
  box.innerHTML = '';
  if (account) {
    const b = document.createElement('button');
    b.className = 'icon acct-me';
    b.setAttribute('aria-label', `${account.name} · 로그아웃`);
    if (account.picture) {
      const img = document.createElement('img');
      img.src = account.picture;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      b.appendChild(img);
    } else {
      b.append('👤');
    }
    const dot = document.createElement('span');
    dot.id = 'acctState';
    b.appendChild(dot);
    b.addEventListener('click', onLogoutClick);
    box.appendChild(b);
    setStatus(status);
    return;
  }
  if (!cfg?.login) return;
  if (cfg.devLogin) {
    const b = document.createElement('button');
    b.className = 'icon';
    b.title = '테스트 로그인';
    b.textContent = '🔑';
    b.addEventListener('click', () => {
      const name = (prompt('이름') || '').trim();
      if (name) login('dev:' + name).catch(() => hooks.toast('⚠ 로그인'));
    });
    box.appendChild(b);
  }
  if (cfg.googleClientId) {
    const g = document.createElement('div');
    g.className = 'gbtn';
    box.appendChild(g);
    loadGoogle().then(() => {
      window.google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        callback: (r) => login(r.credential).catch(() => hooks.toast('⚠ 로그인')),
      });
      window.google.accounts.id.renderButton(g, { type: 'icon', shape: 'circle', size: 'small', theme: 'filled_black' });
    }).catch(() => { g.remove(); });
  }
}

async function onLogoutClick() {
  if (!(await hooks.confirm({ html: `${escapeHtml(account.name)} · 로그아웃`, yes: '로그아웃' }))) return;
  await flush();
  await call('POST', '/api/logout').catch(() => {});
  lsDel(TOKEN_KEY);
  account = null;
  renderAccount();
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * 로그인을 시작합니다. 게임은 기다리지 않고 먼저 뜹니다.
 * @param {{ getState: () => object, setState: (s: object) => void, fresh: () => object, toast: (html: string) => void,
 *           confirm: (o: { html: string, yes: string }) => Promise<boolean> }} h
 */
export async function initAccount(h) {
  hooks = h;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pending) flush(true);
  });
  try {
    cfg = await callWaking('GET', '/api/config');
  } catch {
    return; // 서버 없음 (파일로 연 경우 등): 브라우저 저장만
  }
  if (!cfg.login) return;
  if (hubToken) {
    try { await login(hubToken); return; } catch { /* 토큰이 끝났으면 지난 로그인으로 */ }
  }
  try {
    const me = await callWaking('GET', '/api/me');
    if (me.user) adopt(me);
    else { lsDel(TOKEN_KEY); renderAccount(); }
  } catch {
    renderAccount();
  }
}
