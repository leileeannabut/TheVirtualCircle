// "Sign in with The Virtual Circle": members and the Circle team can open this site with their VA Bootcamp (LMS) login.
// The first time, they sign in here the usual way once and press Connect; after that the Portal login opens the account.
// A matching email is never enough, because the Portal does not confirm addresses. The old sign-ins keep working.
//
// How it goes: portal/start keeps a random state in a cookie and sends the person to the Portal, which sends them back to
// portal/callback with a signed ticket and that same state. So a ticket only works in the browser that asked for it, and
// only once. An account with staff or finance access opens only for a Portal administrator, never for a trainee.
import { fail, now, sha256, randHex, rate, audit, ipBucket, sessionCookie } from './lib.js';
import { STAFF, FINANCE } from './routes.js';

const PORTAL = 'https://thevirtualcirclelms.thevirtualcircle.workers.dev'; // PORTAL_URL (optional) overrides it
const SITE = 'circle'; // the name the Portal's tickets for this site carry
const MIN = 60000;
const isTeam = (u) => STAFF.includes(u.role) || FINANCE.includes(u.role);
const portalUrl = (c) => String(c.env.PORTAL_URL || PORTAL).replace(/\/+$/, '');
const readCookie = (c, name) => (c.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})`)) || [])[1] || '';
const setCookie = (name, value, seconds, httpOnly = true) => `${name}=${value}; Path=/;${httpOnly ? ' HttpOnly;' : ''} Secure; SameSite=Lax; Max-Age=${seconds}`;
// vc_portal_wait holds nothing private: it only tells the pages to show the "Connect" reminder
const forget = () => [setCookie('vc_portal_pending', '', 0), setCookie('vc_portal_wait', '', 0, false)];

function go(location, cookies = []) {
  const headers = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  cookies.forEach((k) => headers.append('set-cookie', k));
  return new Response(null, { status: 302, headers });
}
function answer(data, cookies) {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  cookies.forEach((k) => headers.append('set-cookie', k));
  return new Response(JSON.stringify(data), { headers });
}

// Who is this ticket for? Asked of the Portal, through the PORTAL service binding when the project has one.
async function askPortal(c, ticket) {
  const req = new Request(portalUrl(c) + '/api/verify-ticket', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket, site: SITE }) });
  try {
    const res = await (c.env.PORTAL ? c.env.PORTAL.fetch(req) : fetch(req));
    const who = await res.json();
    if (who.ok === true && who.uid) return { uid: String(who.uid), name: String(who.name || '').slice(0, 120), admin: who.admin === true };
    return { problem: res.status >= 500 ? 'unavailable' : who.code === 'account' ? 'account' : 'expired' };
  } catch (e) { console.error('portal check failed', e.message); return { problem: 'unavailable' }; }
}
const pending = async (c) => { const t = readCookie(c, 'vc_portal_pending'); return t ? c.db.first('SELECT * FROM portal_pending WHERE token_hash = ? AND expires_at > ?', await sha256(t), now()) : null; };

export const PORTAL_ROUTES = {
  async 'GET portal/start'(c) {
    const state = randHex(32);
    return go(`${portalUrl(c)}/api/launch?tool=${SITE}&state=${state}`, [setCookie('vc_portal_state', state, 600)]);
  },
  async 'GET portal/callback'(c) {
    await rate(c, 'portal:' + ipBucket(c.ip), 30, 300);
    const spent = setCookie('vc_portal_state', '', 0), state = readCookie(c, 'vc_portal_state'), ticket = String(c.query.ticket || '');
    if (!state || state !== c.query.state || !ticket || ticket.length > 3000) return go('/connect.html?problem=expired', [spent]);
    const who = await askPortal(c, ticket);
    if (who.problem) return go('/connect.html?problem=' + who.problem, [spent]);
    await c.db.batch([c.db.stmt('DELETE FROM portal_tickets WHERE expires_at < ?', now()), c.db.stmt('DELETE FROM portal_pending WHERE expires_at < ?', now())]);
    const used = await c.db.run('INSERT OR IGNORE INTO portal_tickets (ticket_hash, expires_at) VALUES (?, ?)', await sha256(ticket), now() + 60 * MIN);
    if (!used.meta.changes) return go('/connect.html?problem=expired', [spent]);

    const u = await c.db.first('SELECT u.* FROM portal_links l JOIN users u ON u.id = l.user_id WHERE l.portal_uid = ?', who.uid);
    if (u) {
      if (u.status === 'banned') return go('/connect.html?problem=closed', [spent]);
      if (isTeam(u) && !who.admin) return go('/connect.html?problem=team', [spent]);
      const token = randHex(32);
      await c.db.insert('sessions', { token_hash: await sha256(token), user_id: u.id, expires_at: now() + 14 * 864e5, ip: c.ip, ua: c.ua });
      return go(isTeam(u) ? '/admin.html' : '/feed.html', [spent, sessionCookie(token)]);
    }
    const token = randHex(32);
    await c.db.run('INSERT INTO portal_pending (token_hash, portal_uid, name, is_admin, expires_at) VALUES (?,?,?,?,?)', await sha256(token), who.uid, who.name, who.admin, now() + 60 * MIN);
    return go('/connect.html', [spent, setCookie('vc_portal_pending', token, 3600), setCookie('vc_portal_wait', '1', 3600, false)]);
  },
  async 'GET portal/pending'(c) {
    const p = await pending(c);
    return { pending: p ? { name: p.name, admin: !!p.is_admin } : null, user: c.user ? { name: c.user.name, email: c.user.email } : null };
  },
  async 'POST portal/connect'(c) {
    const p = await pending(c);
    if (!p) fail('That took too long. Please choose "Sign in with The Virtual Circle" again.', 410);
    if (!c.user) fail('Please sign in first.', 401);
    if (isTeam(c.user) && !p.is_admin) fail('A Circle team account can only be connected to a VA Bootcamp administrator login.', 403);
    if (await c.db.first('SELECT 1 FROM portal_links WHERE user_id = ? AND portal_uid <> ?', c.user.id, p.portal_uid)) fail('This account is already connected to another VA Bootcamp login. Please contact the Circle team.', 409);
    await c.db.batch([
      c.db.stmt('INSERT INTO portal_links (portal_uid, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT(portal_uid) DO UPDATE SET user_id = excluded.user_id, created_at = excluded.created_at', p.portal_uid, c.user.id, now()),
      c.db.stmt('DELETE FROM portal_pending WHERE token_hash = ?', p.token_hash),
    ]);
    await audit(c, 'portal_connect', c.user.id, 'VA Bootcamp login connected');
    return answer({ ok: true, next: isTeam(c.user) ? '/admin.html' : '/feed.html' }, forget());
  },
  async 'POST portal/cancel'(c) {
    const p = await pending(c); if (p) await c.db.run('DELETE FROM portal_pending WHERE token_hash = ?', p.token_hash);
    return answer({ ok: true }, forget());
  },
};
