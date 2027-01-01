// Circle Ops → Members: who joined, who is active, who still needs an ID check, and who has donated.
// Contact details are shown, so this is limited to the same people who may review IDs (KYC_STAFF).
import { clean, now, round2, audit } from './lib.js';
import { need, KYC_STAFF } from './routes.js';

const DAY = 864e5, MANILA = 8 * 3600e3, PAGE = 50, EXPORT_MAX = 5000;
// Real people only: no AI hosts, and not the master login's own technical account.
const REAL = "u.account_type <> 'host' AND u.email NOT LIKE 'master-%@circle.invalid'";
const SORTS = { newest: 'u.created_at DESC', seen: 'IFNULL(u.last_seen, 0) DESC', donated: 'u.support_total DESC, u.created_at DESC', name: 'u.name COLLATE NOCASE' };
const SHOW = {
  va: "u.account_type = 'va'", client: "u.account_type = 'client'", unverified: "u.status = 'active' AND u.va_rank < 1", verified: 'u.va_rank >= 1',
  donors: 'u.support_total > 0', quiet: 'IFNULL(u.last_seen, u.created_at) < ?', blocked: "u.status IN ('suspended', 'banned')",
};
const pick = (o, k, d) => (Object.prototype.hasOwnProperty.call(o, k) ? k : d);

function filter(c) {
  const q = clean(c.query.q, 60), show = pick(SHOW, c.query.show, ''), args = [q, q];
  let where = `${REAL} AND (? = '' OR instr(lower(u.name || ' ' || u.email || ' ' || u.mobile), lower(?)) > 0)`;
  if (show) { where += ` AND (${SHOW[show]})`; if (show === 'quiet') args.push(now() - 30 * DAY); }
  return { where, args, order: SORTS[pick(SORTS, c.query.sort, 'newest')] };
}
const COLS = `u.id, u.name, u.email, u.mobile, u.account_type, u.role, u.status, u.hub, u.va_rank, u.support_total, u.supporter_until, u.created_at, u.last_seen, u.risk_points`;
const row = (u) => ({ id: u.id, name: u.name, email: u.email, mobile: u.mobile, type: u.account_type, role: u.role, status: u.status, hub: u.hub || '', verified: (u.va_rank || 0) >= 1,
  donated: round2(u.support_total || 0), glow: (u.supporter_until || 0) > now(), joined: u.created_at, seen: u.last_seen || 0, risk: u.risk_points || 0 });

// Spreadsheet apps run cells that start with = + - @ as formulas, so those get a leading apostrophe.
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
const iso = (ts) => (ts ? new Date(ts + MANILA).toISOString().slice(0, 16).replace('T', ' ') : '');

export const MEMBER_ROUTES = {
  async 'GET admin/members/summary'(c) {
    need(c, KYC_STAFF);
    const t = now(), today = Math.floor((t + MANILA) / DAY), first = today - 29; // Manila days
    const d = new Date(t + MANILA), month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - MANILA;
    const s = await c.db.first(`SELECT COUNT(*) total, SUM(u.account_type = 'va') vas, SUM(u.account_type = 'client') clients, SUM(u.created_at >= ?) today, SUM(u.created_at >= ?) week,
      SUM(u.created_at >= ?) month, SUM(IFNULL(u.last_seen, 0) >= ?) active_week, SUM(u.va_rank >= 1) verified, SUM(u.status IN ('suspended', 'banned')) blocked
      FROM users u WHERE ${REAL}`, today * DAY - MANILA, t - 7 * DAY, t - 30 * DAY, t - 7 * DAY);
    const waiting = await c.db.first("SELECT COUNT(*) n FROM kyc WHERE status = 'pending'");
    const give = await c.db.first('SELECT IFNULL(SUM(amount), 0) total, COUNT(DISTINCT user_id) people, IFNULL(SUM(CASE WHEN ts >= ? THEN amount END), 0) month FROM supporters', month);
    const joins = Object.fromEntries((await c.db.all(`SELECT CAST((u.created_at + ${MANILA}) / ${DAY} AS INTEGER) d, COUNT(*) n FROM users u WHERE ${REAL} AND u.created_at >= ? GROUP BY d`, first * DAY - MANILA)).map((r) => [r.d, r.n]));
    return {
      total: s.total || 0, vas: s.vas || 0, clients: s.clients || 0, today: s.today || 0, week: s.week || 0, month: s.month || 0, active_week: s.active_week || 0, verified: s.verified || 0, blocked: s.blocked || 0,
      id_waiting: waiting.n, donations: { total: round2(give.total), month: round2(give.month), people: give.people },
      joins: Array.from({ length: 30 }, (_, i) => ({ day: new Date((first + i) * DAY).toISOString().slice(0, 10), n: joins[first + i] || 0 })),
      hubs: await c.db.all(`SELECT IFNULL(ch.name, 'No hub chosen') name, COUNT(*) n FROM users u LEFT JOIN channels ch ON ch.id = u.hub WHERE ${REAL} GROUP BY ch.id ORDER BY n DESC LIMIT 12`),
    };
  },
  async 'GET admin/members'(c) {
    need(c, KYC_STAFF);
    const f = filter(c), page = Math.max(1, Math.min(10000, Math.floor(Number(c.query.page)) || 1));
    const { n } = await c.db.first(`SELECT COUNT(*) n FROM users u WHERE ${f.where}`, ...f.args);
    const rows = await c.db.all(`SELECT ${COLS} FROM users u WHERE ${f.where} ORDER BY ${f.order}, u.id LIMIT ${PAGE} OFFSET ?`, ...f.args, (page - 1) * PAGE);
    return { total: n, page, pages: Math.max(1, Math.ceil(n / PAGE)), members: rows.map(row) };
  },
  async 'GET admin/members/export'(c) { // the filtered list as a spreadsheet file
    need(c, ['founder', 'gm', 'admin_it']);
    const f = filter(c);
    const rows = (await c.db.all(`SELECT ${COLS} FROM users u WHERE ${f.where} ORDER BY ${f.order}, u.id LIMIT ${EXPORT_MAX}`, ...f.args)).map(row);
    await audit(c, 'members_export', '', `${rows.length} members`);
    const head = ['Name', 'Email', 'Mobile', 'Type', 'Role', 'Status', 'ID verified', 'Hub', 'Donated (PHP)', 'Joined (Manila)', 'Last seen (Manila)'];
    const csv = [head, ...rows.map((m) => [m.name, m.email, m.mobile, m.type, m.role, m.status, m.verified ? 'yes' : 'no', m.hub, m.donated, iso(m.joined), iso(m.seen)])].map((r) => r.map(cell).join(',')).join('\r\n');
    return new Response('\ufeff' + csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="circle-members-${new Date(now() + MANILA).toISOString().slice(0, 10)}.csv"` } });
  },
};
