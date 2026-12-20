// 별빛 대장간 — 서버.
// public/ 폴더를 그대로 내보내고, Render 상태 확인용 /healthz 를 둡니다.
// 구글 로그인(게임 모음 허브에서 넘어온 로그인 포함)과 계정별 진행 기록 저장(/api/…)도 맡습니다.
// 강화·사냥 규칙은 브라우저에서 돌아갑니다. 서버는 진행 기록을 보관만 합니다.
// 포트는 환경 변수 PORT (Render 가 넣어 줌), 없으면 3400.
import http from 'node:http';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, 'public');

// ---------- 설정 ----------
// 내 PC 에서만 쓰는 config.json (저장소에 올리지 않음): { "allowDevLogin": true } 면 테스트 로그인이 켜집니다.
let local = {};
try {
  const f = path.join(HERE, 'config.json');
  if (fs.existsSync(f)) local = JSON.parse(fs.readFileSync(f, 'utf8'));
} catch (e) { console.error('config.json 을 읽지 못했습니다:', e.message); }

const PORT = Number(process.env.PORT) || 3400;
const clean = (s) => String(s || '').trim().replace(/^["']+|["']+$/g, '').trim();
/** 게임 모음(허브)·영웅의 시작과 같은 구글 클라이언트 ID. GOOGLE_CLIENT_ID 로 바꿀 수 있습니다. */
const HUB_CLIENT_ID = '312597021862-upe1hmvfi8h5aqpe074j8l9k2tkifm7u.apps.googleusercontent.com';
const GOOGLE_CLIENT_ID = clean(process.env.GOOGLE_CLIENT_ID) || HUB_CLIENT_ID;
/** 허브에서 넘어온 토큰도 받습니다. 여러 개는 쉼표로: HUB_GOOGLE_CLIENT_IDS=a,b */
const AUDIENCES = [GOOGLE_CLIENT_ID, ...(process.env.HUB_GOOGLE_CLIENT_IDS ? process.env.HUB_GOOGLE_CLIENT_IDS.split(',') : [HUB_CLIENT_ID])]
  .map(clean).filter(Boolean);

const HOSTED = !!(process.env.RENDER || process.env.NODE_ENV === 'production');
/** 호스팅에서 DATABASE_URL 이 없으면 서버 디스크가 재시작 때 지워지므로 로그인을 끕니다 (게임은 지금처럼 브라우저 저장). */
let LOGIN = !HOSTED || store.usesDatabase();
/** 테스트 로그인: 내 PC + config.json 의 allowDevLogin 일 때만. 토큰 대신 'dev:이름' 을 받습니다. */
const DEV_LOGIN = !HOSTED && local.allowDevLogin === true;

/** 게임 화면은 정적 사이트(starforge-smithy.onrender.com)에서 뜨고, 이 서버는 따로 떠서 /api 만 맡을 수 있습니다.
 *  그 화면 주소에서 오는 /api 요청을 받습니다. 여러 개는 쉼표로: ALLOWED_ORIGINS=a,b */
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://starforge-smithy.onrender.com,https://game-hub-8ksi.onrender.com')
  .split(',').map(clean).filter(Boolean);

const SESSION_DAYS = 60;
const COOKIE = 'starforge_sid';
const MAX_BODY = 64 * 1024;

let google = null;
async function verifyGoogle(idToken) {
  if (!google) {
    const { OAuth2Client } = await import('google-auth-library');
    google = new OAuth2Client();
  }
  const ticket = await google.verifyIdToken({ idToken, audience: AUDIENCES });
  const p = ticket.getPayload();
  return { id: 'g:' + p.sub, name: p.given_name || p.name || '대장장이', picture: p.picture || '' };
}

// ---------- 도우미 ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too big'), { status: 413 })); req.destroy(); return; }
      parts.push(c);
    });
    req.on('end', () => {
      try { resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('bad json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function cookieOf(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
const isHttps = (req) => (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
const cookieLine = (req, value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;

/** 화면에 돌려줄 계정 정보. uid 는 구글 ID 를 드러내지 않는 짧은 구별값 (이 기기의 저장이 누구 것인지 가릴 때 씀). */
function view(user) {
  const uid = crypto.createHash('sha256').update(user.id).digest('hex').slice(0, 16);
  return { user: { uid, name: user.name, picture: user.picture }, save: user.save || null, savedAt: user.savedAt || 0 };
}

/** 로그인 토큰: 같은 주소면 쿠키, 다른 주소(정적 사이트 화면)면 Authorization: Bearer. */
function tokenOf(req) {
  const m = /^Bearer\s+([0-9a-f]{64})$/i.exec(req.headers.authorization || '');
  return m ? m[1].toLowerCase() : cookieOf(req, COOKIE);
}

async function sessionUser(req) {
  const token = tokenOf(req);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const s = await store.get(store.sessionKey(token));
  if (!s || s.exp < Date.now()) return null;
  const user = await store.get('u:' + s.userId);
  return user ? { user, token } : null;
}

/** 진행 기록 검사: 게임 저장 형식(v, weapons) 인 객체만 받습니다. */
function validSave(s) {
  return !!(s && typeof s === 'object' && !Array.isArray(s) && Number.isInteger(s.v) && Array.isArray(s.weapons));
}

// ---------- /api ----------
async function api(req, res, url) {
  const p = url.pathname;
  if (p === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, { login: LOGIN, googleClientId: LOGIN ? GOOGLE_CLIENT_ID : '', devLogin: DEV_LOGIN });
  }
  if (!LOGIN) return sendJson(res, 503, { error: 'login off' });
  // 쓰기 요청은 JSON 만 (다른 사이트의 폼 전송을 막음).
  if (req.method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    return sendJson(res, 415, { error: 'json only' });
  }

  if (p === '/api/login' && req.method === 'POST') {
    const body = await readBody(req);
    const cred = String(body.credential || '');
    let who;
    try {
      if (DEV_LOGIN && cred.startsWith('dev:')) {
        const name = cred.slice(4).trim().slice(0, 12);
        if (!name) throw new Error('no name');
        who = { id: 'dev:' + name, name, picture: '' };
      } else {
        who = await verifyGoogle(cred);
      }
    } catch {
      // 허브 토큰이 끝난 경우 등. 오류 코드 대신 user: null (화면은 지난 로그인이나 로그인 버튼으로).
      return sendJson(res, 200, { user: null, error: 'login failed' });
    }
    let user = await store.get('u:' + who.id);
    if (!user) user = { id: who.id, created: Date.now(), save: null, savedAt: 0 };
    user.name = String(who.name).slice(0, 20);
    user.picture = who.picture;
    await store.put('u:' + who.id, user);
    const token = crypto.randomBytes(32).toString('hex');
    await store.put(store.sessionKey(token), { userId: who.id, exp: Date.now() + SESSION_DAYS * 86400000 });
    return sendJson(res, 200, { ...view(user), token }, { 'set-cookie': cookieLine(req, token, SESSION_DAYS * 86400) });
  }

  const s = await sessionUser(req);
  // 로그인 안 한 상태는 오류가 아니므로 200 + user: null (브라우저 콘솔에 빨간 줄이 남지 않게).
  if (p === '/api/me' && req.method === 'GET') return sendJson(res, 200, s ? view(s.user) : { user: null });
  if (!s) return sendJson(res, 401, { error: 'login required' });

  if (p === '/api/save' && req.method === 'POST') {
    const body = await readBody(req);
    if (!validSave(body.save)) return sendJson(res, 400, { error: 'bad save' });
    s.user.save = body.save;
    s.user.savedAt = Date.now();
    await store.put('u:' + s.user.id, s.user);
    return sendJson(res, 200, { ok: true, savedAt: s.user.savedAt });
  }

  if (p === '/api/logout' && req.method === 'POST') {
    await store.drop(store.sessionKey(s.token));
    return sendJson(res, 200, { ok: true }, { 'set-cookie': cookieLine(req, '', 0) });
  }

  return sendJson(res, 404, { error: 'not found' });
}

// ---------- 서버 ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('ok');
  }
  if (url.pathname.startsWith('/api/')) {
    const origin = req.headers.origin;
    // 내 PC 에서 시험할 때는 http://localhost:포트 도 받습니다.
    if (origin && (ALLOWED_ORIGINS.includes(origin) || (!HOSTED && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'Content-Type, Authorization');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      res.setHeader('access-control-max-age', '86400');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
    try {
      return await api(req, res, url);
    } catch (e) {
      if (!res.headersSent) sendJson(res, e.status || 500, { error: e.status ? e.message : 'server error' });
      if (!e.status) console.error('api 오류:', e.message);
      return;
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, path.normalize(rel));
  if (!file.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      // 수치표와 코드를 바꾸면 바로 반영되도록 캐시하지 않습니다 (파일이 작음).
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      // 구글 로그인 버튼이 동작하려면 필요한 머리글입니다.
      'referrer-policy': 'no-referrer-when-downgrade',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('찾을 수 없어요');
  }
});

// 저장소에 못 붙어도 게임 화면은 지금처럼 뜨게 합니다 (로그인만 끔).
(LOGIN ? store.open() : Promise.resolve()).catch((e) => {
  LOGIN = false;
  console.error('저장소에 연결하지 못해 로그인을 끕니다. DATABASE_URL 값을 확인하세요:', e.message);
}).then(() => {
  server.listen(PORT, () => {
    console.log(`별빛 대장간: http://localhost:${PORT}`);
    console.log(LOGIN ? `로그인: 켬${DEV_LOGIN ? ' (테스트 로그인 포함)' : ''} · 저장 위치: ${store.mode()}` : '로그인: 끔 · 저장은 브라우저에만');
  });
  if (LOGIN) {
    const sweep = () => store.sweepSessions().catch((e) => console.error('세션 정리 실패:', e.message));
    sweep();
    setInterval(sweep, 86400000).unref();
  }
});

async function stop() {
  setTimeout(() => process.exit(0), 8000).unref();
  server.close();
  await store.close();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
