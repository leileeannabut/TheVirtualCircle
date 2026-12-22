// Checks "Sign in with The Virtual Circle" (src/portal-login.js) against an in-memory database.
//   node --no-warnings dev/portal-login.mjs [path to the LMS repository]
// With the LMS path, the Portal's own code makes and checks the tickets; without it, a small stand-in does.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ✔ ' : '  ✘ ') + what); if (!cond) failed++; };
const d1 = (sql) => { const make = (q) => { let a = []; const o = { bind: (...v) => { a = v.map((x) => x ?? null); return o; }, first: async () => sql.prepare(q).get(...a) || null,
  all: async () => ({ results: sql.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...a).changes) } }) }; return o; };
  return { prepare: make, batch: async (l) => { const r = []; for (const s of l) r.push(await s.run()); return r; } }; };

const people = { maria: { id: '7', first: 'Maria', last: 'Santos', type: 'Trainee' }, bea: { id: '9', first: 'Bea', last: 'Cruz', type: 'Trainee' }, coach: { id: '3', first: 'Coach', last: 'Ana', type: 'Admin' } };
let portal;
if (process.argv[2]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-'));
  fs.cpSync(path.join(process.argv[2], 'functions'), path.join(tmp, 'functions'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  const load = (p) => import(pathToFileURL(path.join(tmp, 'functions', p)).href);
  const [u, launch, verify] = [await load('_utils.js'), await load('api/launch.js'), await load('api/verify-ticket.js')];
  const sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync(path.join(process.argv[2], 'schema.sql'), 'utf8'));
  for (const [name, p] of Object.entries(people)) {
    sql.prepare("INSERT INTO users (id, username, first_name, last_name, status, user_type, batch_id) VALUES (?,?,?,?,'Approved',?,'B1')").run(p.id, name, p.first, p.last, p.type);
    sql.prepare("INSERT INTO heartbeats (username, user_type, batch_id, last_seen) VALUES (?,?,'B1',datetime('now'))").run(name, p.type);
  }
  const db = d1(sql), env = { DB: db, TRAINING_DB: db, SESSION_SECRET: 'test', PORTAL_SSO_SECRET: 'sso', COURSE_DOMAIN: 'x.workers.dev' };
  portal = { ticket: async (name, url) => { const t = await u.createSessionToken({ username: name, userType: people[name].type, fullName: name, batchId: 'B1' }, env.SESSION_SECRET);
    return (await launch.onRequestGet({ request: new Request(url, { headers: { cookie: 'tvc_session=' + t } }), env })).headers.get('location') || ''; }, fetch: (request) => verify.onRequestPost({ request, env }) };
} else {
  portal = { ticket: async (name, url) => { const q = new URL(url).searchParams; return `https://thevirtualcircle.pages.dev/api/portal/callback?ticket=${name}.${Math.random().toString(36).slice(2)}.${q.get('tool')}&state=${q.get('state')}`; },
    fetch: async (request) => { const { ticket, site } = await request.json(); const [name, , tool] = String(ticket).split('.'), p = people[name], good = p && tool === site;
      return new Response(JSON.stringify(good ? { ok: true, uid: p.id, name: `${p.first} ${p.last}`, admin: p.type === 'Admin' } : { ok: false, code: 'audience' }), { status: good ? 200 : 401 }); } };
}

const { default: worker } = await import('../public/_worker.js');
const SITE = 'https://thevirtualcircle.pages.dev', sql = new DatabaseSync(':memory:');
const env = { DB: d1(sql), PORTAL: { fetch: (r) => portal.fetch(r) }, PEPPER: 'test', ASSETS: { fetch: async () => new Response('page') } };
function browser() {
  const jar = {};
  const send = async (url, body, origin = SITE) => {
    const res = await worker.fetch(new Request(url.startsWith('http') ? url : SITE + '/api/' + url, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(body ? { 'content-type': 'application/json', origin } : {}) } }), env, { waitUntil() {} });
    for (const c of res.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); if (v) jar[k] = v; else delete jar[k]; }
    const raw = await res.text(); let data = {}; try { data = JSON.parse(raw); } catch { /* a page */ }
    return { status: res.status, to: res.headers.get('location') || '', data };
  };
  return { jar, send, portal: async (name) => { const s = await send('portal/start'); const back = await portal.ticket(name, s.to); return { back, ...(await send(back)) }; } };
}
let mobile = 9171000000;
const join = (b, email) => b.send('auth/register', { email, name: email.split('@')[0], mobile: '0' + mobile++, password: 'correct-horse-battery', consent: true, adult: true, tier: 'newbie' });
const role = (email, r) => sql.prepare('UPDATE users SET role = ?, status = ? WHERE email = ?').run(r, 'active', email);

const m = browser(); let r = await m.portal('maria');
ok(r.to === '/connect.html' && !m.jar.vc_session, 'the first time, a Portal login does not open any account');
r = await m.send('portal/pending'); ok(r.data.pending.name === 'Maria Santos' && !r.data.user, 'the page can greet the person the Portal recognised');
ok((await m.send('portal/connect', {})).status === 401, 'connecting needs a signed-in account');
r = await join(m, 'maria@example.com'); ok(r.status === 200, 'a new member can create an account as before');
ok((await m.send('portal/connect', {}, 'https://evil.example')).status === 403, 'another site cannot press Connect for someone');
ok((await m.send('portal/connect', {})).status === 200 && !m.jar.vc_portal_wait, 'signed in once, the login connects');
const m2 = browser(); const again = await m2.portal('maria');
ok(again.to === '/feed.html' && (await m2.send('me')).data.user.name === 'maria', 'after that, the Portal login opens the account');

const thief = browser(); ok((await thief.send(again.back)).to.includes('expired') && !thief.jar.vc_session, "someone else's ticket link does nothing in another browser");
thief.jar.vc_portal_state = new URL(again.back).searchParams.get('state'); ok((await thief.send(again.back)).to.includes('expired') && !thief.jar.vc_session, 'a ticket already used is refused, even with its state');
const w = browser(), s = await w.send('portal/start'), other = await portal.ticket('maria', s.to.replace('tool=circle', 'tool=bridgedesk'));
r = await w.send(`portal/callback?ticket=${new URL(other).searchParams.get('ticket')}&state=${new URL(s.to).searchParams.get('state')}`);
ok(r.to.includes('problem=') && !w.jar.vc_session, 'a ticket made for another site is refused');
const b = browser(); await b.portal('bea'); await b.send('auth/login', { email: 'maria@example.com', password: 'correct-horse-battery' });
ok((await b.send('portal/connect', {})).status === 409, 'an account already connected cannot be taken over by a second login');

const t = browser(); await join(t, 'gm@example.com'); role('gm@example.com', 'gm'); await t.portal('bea');
ok((await t.send('portal/connect', {})).status === 403, 'a team account cannot be connected to a trainee login');
await t.portal('coach'); ok((await t.send('portal/connect', {})).data.next === '/admin.html', 'a team account connects to an administrator login');
const t2 = browser(); ok((await t2.portal('coach')).to === '/admin.html' && t2.jar.vc_session, 'after that, the administrator login opens Circle Ops');
role('maria@example.com', 'ea'); const p = browser(); ok((await p.portal('maria')).to.includes('team') && !p.jar.vc_session, 'a member later given a team role needs an administrator login');
sql.exec("UPDATE users SET role = 'va', status = 'banned' WHERE email = 'maria@example.com'"); const x = browser(); ok((await x.portal('maria')).to.includes('closed') && !x.jar.vc_session, 'a closed account stays closed');
env.PORTAL = { fetch: async () => { throw new Error('down'); } }; ok((await browser().portal('coach')).to.includes('unavailable'), 'if the Portal is down, the page says so');
ok((await browser().send('auth/login', { email: 'gm@example.com', password: 'nope' })).status === 401, 'the old sign-in still checks passwords');

console.log(failed ? `\n${failed} check(s) failed` : '\nAll Portal sign-in checks passed.');
process.exit(failed ? 1 : 0);
