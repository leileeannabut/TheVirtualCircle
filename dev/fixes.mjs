// Checks bookings, module sales, payouts, roles and texts against an in-memory database.
//   node --no-warnings dev/fixes.mjs
import { DatabaseSync } from 'node:sqlite';
const { default: worker } = await import('../public/_worker.js');
let failed = 0; const ok = (c, w, x) => { console.log((c ? '  ok    ' : '  FAIL  ') + w + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!c) failed++; };
const sql = new DatabaseSync(':memory:');
// D1 accepts ?1 style and plain ? alike; node:sqlite needs numbered values by name.
const make = (q) => { let a = []; const run = (m) => { const st = sql.prepare(q); return st[m](...a); };
  const o = { bind: (...v) => { a = v.map((x) => x ?? null); return o; }, first: async () => run('get') || null, all: async () => ({ results: run('all') }), run: async () => ({ meta: { changes: Number(run('run').changes) } }) }; return o; };
const env = { DB: { prepare: make, batch: async (l) => { const r = []; for (const s of l) r.push(await s.run()); return r; } }, PEPPER: 'x', DEV_MODE: 'true', MASTER_PASSWORD: 'a-long-test-password', PAYMONGO_WEBHOOK_SECRET: 'wh', ASSETS: { fetch: async () => new Response('page') } };
const SITE = 'https://thevirtualcircle.pages.dev';
let ip = 0;
const person = () => { const jar = {}; ip++; const me = '10.0.0.' + ip; return async (path, body) => {
  const res = await worker.fetch(new Request(SITE + '/api/' + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { 'cf-connecting-ip': me,
    cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(body ? { 'content-type': 'application/json', origin: SITE } : {}) } }), env, { waitUntil() {} });
  for (const c of res.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/); jar[k] = v; }
  const t = await res.text(); let d = {}; try { d = JSON.parse(t); } catch { d = { raw: t.slice(0, 200) }; } return { status: res.status, ...d }; }; };
let mob = 9171000000; const id = (e) => sql.prepare('SELECT id FROM users WHERE email = ?').get(e).id;
const join = async (email, extra = {}) => { const s = person(); const r = await s('auth/register', { email, name: email.split('@')[0] + ' Test', mobile: '0' + mob++, password: 'correct-horse-battery', consent: true, adult: true, tier: 'newbie', region: 'Visayas', hub: 'Cebu', ...extra }); if (r.status !== 200) console.log('join', r); return s; };

const boss = person(); let r = await boss('auth/admin-login', { email: 'MASTERLEI', password: 'a-long-test-password' }); ok(r.status === 200, 'the master login still works', r);
const ana = await join('ana@example.com'), ben = await join('ben@example.com'), gia = await join('gia@example.com'), doc = await join('doc@example.com');
const u = sql.prepare("SELECT * FROM users WHERE email = 'ana@example.com'").get();
ok(u.region === 'Visayas' && u.hub === 'Cebu' && u.badges === '[]' && u.status === 'active', 'sign-up keeps the region and hub, and lets members in right away', u);
const founder = sql.prepare("SELECT id FROM users WHERE role = 'founder'").get().id;

r = await boss('admin/users/role', { id: id('gia@example.com'), role: 'gm' }); ok(r.status === 200, 'the Founder gives a role');
r = await gia('admin/users/role', { id: founder, role: 'va' }); ok(r.status === 403, 'a manager cannot change the Founder\'s role', r);
sql.prepare("INSERT INTO escalation_logs (id, ts, user_id, rule, severity, points, action, detail, status) VALUES ('e1', 1, ?, 'x', 'high', 1, 'logged', '', 'open')").run(founder);
r = await gia('admin/escalations/resolve', { id: 'e1', action: 'ban' }); ok(r.status === 403 && sql.prepare('SELECT status FROM users WHERE id = ?').get(founder).status === 'active', 'nor ban the Founder', r);

sql.exec(`UPDATE users SET va_rank = 2, pro_until = 9e12 WHERE email IN ('ana@example.com','ben@example.com')`);
sql.prepare("INSERT INTO mentors (id, user_id, hourly_rate, bio, active) VALUES ('t1', ?, 500, '', 1)").run(id('ana@example.com'));
sql.exec("INSERT INTO modules (id, mentor_id, title, price, mentor_split_pct, description, active, sales) VALUES ('m1','t1','Inbox basics',1000,80,'',1,0)");
r = await ben('mentor/buy', { module_id: 'm1' }); ok(r.paid === true, 'a member buys a module', r);
const notes = sql.prepare("SELECT user_id, text FROM notifications WHERE type = 'module'").all();
ok(notes.length === 2 && notes.some((n) => n.user_id === id('ana@example.com') && /Send them/.test(n.text)), 'the mentor and the buyer are told', notes);
r = await ben('mentor/buy', { module_id: 'm1' }); ok(r.status === 409, 'the same module cannot be paid for twice', r);
r = await ana('mentor/buy', { module_id: 'm1' }); ok(r.status === 409, 'nor can mentors buy their own');

const hook = async (raw) => { const t = Math.floor(Date.now() / 1000); const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('wh'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${t}.${raw}`)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const res = await worker.fetch(new Request(SITE + '/api/webhooks/paymongo', { method: 'POST', body: raw, headers: { 'paymongo-signature': `t=${t},te=${sig}` } }), env, { waitUntil() {} }); return res.status; };
const paid = (evt, type, ref, user, cents) => JSON.stringify({ data: { id: evt, attributes: { type: 'checkout_session.payment.paid', data: { id: 'cs_' + evt, attributes: { metadata: { ref_type: type, ref_id: ref, user_id: user }, payments: [{ attributes: { amount: cents } }] } } } } });
let st = await hook('not json'); ok(st === 400, 'a payment notice that is not JSON gets 400', st);
st = await hook(paid('ev1', 'module', 'm1', id('ben@example.com'), 100000)); ok(st === 200 && sql.prepare("SELECT status FROM transactions_ledger WHERE event_id = 'ev1' AND type = 'payment'").get().status === 'needs_review'
  && sql.prepare("SELECT COUNT(*) n FROM transactions_ledger WHERE event_id = 'ev1' AND type = 'commission'").get().n === 0, 'a second payment from an old checkout page is set aside for a refund, with no split');

const earn = () => sql.prepare("SELECT 1").get() && ana('mentor/me');
r = await earn(); const before = r.earnings || r; 
r = await boss('admin/payouts/run', {}); ok(r.status === 200 && r.payouts.length === 1, 'payouts run', r);
const po = sql.prepare('SELECT * FROM payouts').get(); ok(po.status === 'pending_manual', 'with no payout service the money waits to be sent by hand', po.status);
const find = (o, k) => { for (const [a, b] of Object.entries(o || {})) { if (a === k && typeof b === 'number') return b; if (b && typeof b === 'object') { const f = find(b, k); if (f !== undefined) return f; } } };
r = await earn(); ok(find(r, 'paid') === 0 && find(r, 'unpaid') === 800, 'it does not count as paid out yet', r);
r = await ben('admin/payouts/sent', { id: po.id, reference: 'GC-1' }); ok(r.status === 403, 'members cannot mark it sent');
r = await boss('admin/payouts/sent', { id: po.id, reference: 'GC-12345' }); ok(r.status === 200, 'Finance marks it sent', r);
r = await boss('admin/payouts/sent', { id: po.id, reference: 'GC-12345' }); ok(r.status === 409, 'only once');
r = await earn(); ok(find(r, 'paid') === 800 && find(r, 'unpaid') === 0, 'now it is paid out', r);

r = await doc('wellness/apply', { name: 'Doc', prc_license: '0123456', specialty: 'Sleep', rate: -5, bio: 'x', availability: 'x' }); ok(r.status === 400, 'a practitioner cannot set a negative rate', r);
sql.prepare("INSERT INTO practitioners (id, user_id, name, prc_license, specialty, rate, verified) VALUES ('p1', ?, 'Doc', '0123456', 'Sleep', 1500, 1)").run(id('doc@example.com'));
const when = new Date(Date.now() + 5 * 864e5).toISOString();
r = await ben('wellness/book', { practitioner_id: 'p1', scheduled_at: when, concern: 'x' }); ok(r.paid === true, 'a consultation is booked', r);
r = await gia('wellness/book', { practitioner_id: 'p1', scheduled_at: when, concern: 'x' }); ok(r.status === 409, 'nobody else can book the same time', r);
sql.prepare("INSERT INTO consultations (id, ts, practitioner_id, user_id, scheduled_at, status, amount, room) VALUES ('c2', 1, 'p1', ?, ?, 'pending_payment', 1500, 'r')").run(id('gia@example.com'), Date.parse(when));
await hook(paid('ev2', 'consult', 'c2', id('gia@example.com'), 150000)); ok(sql.prepare("SELECT paid FROM consultations WHERE id = 'c2'").get().paid === 0 && sql.prepare("SELECT status FROM transactions_ledger WHERE event_id = 'ev2' AND type = 'payment'").get().status === 'needs_review', 'a late payment for a taken time is set aside for a refund');

r = await ana('feed/post', { text: 'First line\n\nSecond line', kind: 'win' }); const t = sql.prepare('SELECT text FROM posts ORDER BY ts DESC').get();
ok(t && t.text.includes('\n'), 'posts keep their line breaks', [r, t]);
console.log(failed ? `\n${failed} failed` : '\nAll passed'); process.exit(failed ? 1 : 0);
