// 별빛 대장간 — 계정 저장소 (열쇠 → 값).
// - DATABASE_URL 이 있으면 PostgreSQL 표 starforge_store 에 한 줄씩 저장합니다 (호스팅용).
//   표 이름이 달라서 다른 게임(냥냥 선반의 nyang_store 등)과 같은 데이터베이스를 써도 섞이지 않습니다.
// - 없으면 data/db.json 파일에 저장합니다 (내 PC 에서 실행할 때).
// 열쇠: 'u:<계정>' = 계정과 진행 기록, 's:<세션 해시>' = 로그인 유지.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'db.json');
const DB_URL = String(process.env.DATABASE_URL || '').trim().replace(/^["']+|["']+$/g, '');

let pool = null;
let mem = {};
let timer = null;

/** 세션 토큰은 해시로만 저장합니다. 저장소가 새어도 그 값으로는 로그인할 수 없습니다. */
export function sessionKey(token) {
  return 's:' + crypto.createHash('sha256').update(String(token)).digest('hex');
}

/** PostgreSQL 을 쓰는지. */
export const usesDatabase = () => !!DB_URL;
export const mode = () => (DB_URL ? 'PostgreSQL (starforge_store)' : 'data/db.json 파일');

/** 저장소를 엽니다. */
export async function open() {
  if (DB_URL) {
    const { default: pg } = await import('pg');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DB_URL);
    let url = DB_URL;
    try { const u = new URL(DB_URL); u.searchParams.delete('sslmode'); url = u.toString(); } catch { /* 그대로 */ }
    pool = new pg.Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: true }, max: 3 });
    await pool.query('CREATE TABLE IF NOT EXISTS starforge_store (id text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
    return;
  }
  try {
    if (fs.existsSync(FILE)) mem = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
  } catch (e) {
    console.error('저장 파일을 읽지 못했습니다. 빈 상태로 시작합니다:', e.message);
  }
}

function writeFileSoon() {
  if (timer) return;
  timer = setTimeout(flushFile, 300);
}
function flushFile() {
  timer = null;
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(mem));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('저장 실패:', e.message);
  }
}

/** 값 읽기 (없으면 null). */
export async function get(key) {
  if (pool) {
    const r = await pool.query('SELECT data FROM starforge_store WHERE id = $1', [key]);
    return r.rows.length ? r.rows[0].data : null;
  }
  return mem[key] ?? null;
}

/** 값 쓰기. */
export async function put(key, value) {
  if (pool) {
    await pool.query('INSERT INTO starforge_store (id, data, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()', [key, JSON.stringify(value)]);
    return;
  }
  mem[key] = value;
  writeFileSoon();
}

/** 값 지우기. */
export async function drop(key) {
  if (pool) {
    await pool.query('DELETE FROM starforge_store WHERE id = $1', [key]);
    return;
  }
  delete mem[key];
  writeFileSoon();
}

/** 끝난 세션을 지웁니다 (하루에 한 번 정도). */
export async function sweepSessions(now = Date.now()) {
  if (pool) {
    await pool.query("DELETE FROM starforge_store WHERE id LIKE 's:%' AND (data->>'exp')::bigint < $1", [now]);
    return;
  }
  for (const k of Object.keys(mem)) if (k.startsWith('s:') && mem[k].exp < now) delete mem[k];
  writeFileSoon();
}

/** 끄기 전에 마저 씁니다. */
export async function close() {
  if (timer) { clearTimeout(timer); flushFile(); }
  if (pool) await pool.end().catch(() => {});
}
