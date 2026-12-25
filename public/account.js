// 별빛 대장간 — 허브 아이디로 진행 기록 저장 (Firebase).
// - 게임 모음(허브)과 원형 점 잇기가 쓰는 Firebase 프로젝트를 같이 씁니다. 같은 구글 아이디는 어느 게임에서나 같은 uid.
// - 허브에서 열리면 주소의 #hub_login=<구글 토큰> 으로 바로 로그인합니다 (토큰은 주소에서 지움).
//   한 번 로그인하면 Firebase 가 이 브라우저에 로그인을 기억합니다 (새로고침해도 유지).
// - 기록 칸: Firestore starforge/{uid} = { save: 게임 상태(JSON 글자), t: 저장 시각, updated }.
//   규칙(Firebase 콘솔 > Firestore > 규칙)으로 본인 기록만 읽고 씁니다.
// - 로그인 중에도 브라우저 저장은 계속하고, 바뀐 기록을 잠시 모아 Firestore 로 보냅니다.
import { firebaseConfig } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const COLLECTION = 'starforge';
const OWNER_KEY = 'starforge-owner'; // 이 브라우저의 저장이 어느 아이디(uid) 것인지
const BACKUP_KEY = 'starforge-save-backup'; // 로그인 때 아이디 기록으로 바뀌기 전의 이 브라우저 기록
const PUSH_DELAY = 2000;
const PUSH_MAX_WAIT = 20000; // AUTO 사냥처럼 기록이 쉬지 않고 바뀌어도 이만큼마다는 보냄

/** 허브에서 넘어온 구글 토큰. 모듈을 읽자마자 꺼내고 주소에서 지웁니다. */
let hubToken = (() => {
  const m = /(?:^#|&)hub_login=([^&]+)/.exec(location.hash || '');
  if (!m) return null;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 주소는 그대로 */ }
  try { return decodeURIComponent(m[1]); } catch { return null; }
})();

let hooks;
let A, F, auth, db; // Firebase 인증 · 저장소
let account = null; // { uid, name, picture }
let pending = null;
let timer = null;
let pendingSince = 0;
let status = 'ok'; // ok | sync | err

const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 무시 */ } };
const played = (s) => !!(s && s.stats && (s.stats.attempts || s.stats.hunts || s.stats.sold || s.stats.crafted));
const docRef = () => F.doc(db, COLLECTION, account.uid);

/** 로그인 직후: 이 브라우저의 기록과 아이디 기록 중 무엇을 쓸지 정합니다. */
function adopt(user, server) {
  account = user;
  const localState = hooks.getState();
  const owner = lsGet(OWNER_KEY);
  if (!server && (!owner || owner === account.uid)) {
    // 처음 로그인: 지금까지 이 브라우저에서 (로그인 없이) 키운 기록을 아이디로 옮깁니다.
    queueSave(localState, true);
  } else if (!server) {
    // 다른 아이디가 쓰던 기기에서 새 아이디: 앞 아이디의 기록은 넘기지 않고 새로 시작합니다.
    if (played(localState)) lsSet(BACKUP_KEY, JSON.stringify(localState));
    hooks.setState(hooks.fresh());
    queueSave(hooks.getState(), true);
  } else if (owner === account.uid && (localState.t || 0) > (server.t || 0)) {
    // 같은 아이디인데 이 브라우저 기록이 더 새것 (지난번에 못 보낸 기록): 아이디로 보냅니다.
    queueSave(localState, true);
  } else {
    if (owner !== account.uid && played(localState)) lsSet(BACKUP_KEY, JSON.stringify(localState));
    hooks.setState(server);
  }
  lsSet(OWNER_KEY, account.uid);
  renderAccount();
}

/** 바뀐 기록을 아이디로 보냅니다 (잠시 모아서). 로그인 안 했으면 아무 것도 안 합니다. */
export function queueSave(state, now = false) {
  if (!account) return;
  if (!pending) pendingSince = Date.now();
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, now ? 0 : Math.max(0, Math.min(PUSH_DELAY, pendingSince + PUSH_MAX_WAIT - Date.now())));
}

async function flush() {
  clearTimeout(timer);
  timer = null;
  if (!account || !pending) return;
  const save = pending;
  pending = null;
  setStatus('sync');
  try {
    await F.setDoc(docRef(), { save: JSON.stringify(save), t: save.t || Date.now(), updated: F.serverTimestamp() });
    setStatus(pending ? 'sync' : 'ok');
  } catch (e) {
    console.warn('기록 저장 실패:', e.code || e.message);
    if (!pending) pending = save;
    pendingSince = Date.now();
    setStatus('err');
    timer = setTimeout(flush, 15000);
  }
}

function setStatus(s) {
  status = s;
  const dot = document.getElementById('acctState');
  if (dot) {
    dot.textContent = { ok: '☁', sync: '☁…', err: '⚠' }[s];
    dot.title = { ok: '저장됨', sync: '저장 중', err: '저장 실패 · 기기에는 저장됨' }[s];
  }
}

const G_ICON = '<svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.2-8.5 2.2-6.3 0-11.6-4.1-13.5-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';

function renderAccount() {
  const box = document.getElementById('acct');
  if (!box) return;
  box.innerHTML = '';
  const b = document.createElement('button');
  b.className = 'icon acct-me';
  if (account) {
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
  if (!auth) return;
  b.classList.add('gbtn');
  b.setAttribute('aria-label', '구글 로그인');
  b.title = '구글 로그인';
  b.innerHTML = G_ICON;
  b.addEventListener('click', loginPopup);
  box.appendChild(b);
}

async function loginPopup() {
  const provider = new A.GoogleAuthProvider();
  try {
    await A.signInWithPopup(auth, provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) {
      await A.signInWithRedirect(auth, provider).catch(() => hooks.toast('⚠ 로그인'));
    } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
      console.warn('로그인 실패:', e.code || e.message);
      hooks.toast('⚠ 로그인');
    }
  }
}

async function onLogoutClick() {
  if (!(await hooks.confirm({ html: `${escapeHtml(account.name)} · 로그아웃`, yes: '로그아웃' }))) return;
  await flush();
  await A.signOut(auth).catch(() => {});
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 로그인 상태가 바뀔 때마다 (처음 열 때 포함) 불립니다. */
async function onUser(u) {
  if (!u) {
    account = null;
    pending = null;
    renderAccount();
    return;
  }
  if (account && account.uid === u.uid) return;
  const user = { uid: u.uid, name: u.displayName || '대장장이', picture: u.photoURL || '' };
  let server = null;
  try {
    const snap = await F.getDoc(F.doc(db, COLLECTION, u.uid));
    const d = snap.exists() ? snap.data() : null;
    if (d && typeof d.save === 'string') server = JSON.parse(d.save);
  } catch (e) {
    // 기록을 못 읽었으면 덮어쓰지 않도록 로그인 표시만 하고 저장은 하지 않습니다.
    console.warn('기록 불러오기 실패:', e.code || e.message);
    hooks.toast('⚠ 기록');
    return;
  }
  adopt(user, server);
}

/**
 * 로그인을 시작합니다. 게임은 기다리지 않고 먼저 뜹니다.
 * @param {{ getState: () => object, setState: (s: object) => void, fresh: () => object, toast: (html: string) => void,
 *           confirm: (o: { html: string, yes: string }) => Promise<boolean> }} h
 */
export async function initAccount(h) {
  hooks = h;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && pending) flush();
  });
  try {
    const [{ initializeApp }, auths, store] = await Promise.all([
      import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js'),
    ]);
    A = auths;
    F = store;
    const app = initializeApp(firebaseConfig);
    auth = A.getAuth(app);
    db = F.getFirestore(app);
  } catch (e) {
    console.warn('로그인 기능을 불러오지 못했습니다 (이 브라우저에만 저장):', e.message);
    return;
  }
  if (hubToken) {
    const t = hubToken;
    hubToken = null;
    // 허브 아이디로 로그인 (다른 아이디로 로그인돼 있었으면 허브 아이디로 바뀜). 토큰이 끝났으면 지난 로그인 그대로.
    await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(t))
      .catch((e) => console.warn('허브 로그인 실패:', e.code || e.message));
  }
  A.onAuthStateChanged(auth, (u) => { onUser(u).catch((e) => console.warn(e)); });
}
