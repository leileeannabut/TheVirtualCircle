// Donations by direct transfer: the member sends money to the owner's GCash, GoTyme or Wise account, then reports the reference number.
// Nothing counts (Glow Wall, totals, ledger) until the owner sees the money arrive and confirms it in Admin → Members.
import { fail, now, clean, cfgNum, rate, round2, audit, b64ToBytes } from './lib.js';
import { need, FINANCE } from './routes.js';
import { processPayment } from './payments.js';
import { stripContacts } from './membership.js';
import { notify } from './social.js';
import { pushAddress, pushKey, pushTo } from './push.js';

const LOCAL = { gcash: 'GCash', gotyme: 'GoTyme' }, METHODS = { ...LOCAL, wise: 'Wise' };
const CURRENCIES = ['PHP', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'NZD', 'SGD', 'AED', 'INR']; // Wise only; the others are always pesos
const OWNER = ['founder', 'admin_it']; // who may change where the money goes
const CHECKERS = [...new Set([...OWNER, 'gm', ...FINANCE])];
const MAX = 100000;
const pesos = (v) => round2(Number(v));
// Members pay by scanning the QR, so they only ever get the last digits of the number. An account without a QR is not offered.
const mask = (n) => '•••• ' + String(n).slice(-4);
const qrs = async (c) => Object.fromEntries((await c.db.all('SELECT method, updated_at FROM donation_qr')).map((r) => [r.method, r.updated_at]));
async function accounts(c) {
  const qr = await qrs(c);
  const list = Object.keys(LOCAL).filter((k) => c.cfg[k + '_number'] && qr[k]).map((k) => ({ id: k, label: METHODS[k], name: c.cfg[k + '_name'] || '', number: mask(c.cfg[k + '_number']), qr: `/api/support/qr?method=${k}&v=${qr[k]}` }));
  if (c.cfg.wise_link || qr.wise) list.push({ id: 'wise', label: 'Wise', name: c.cfg.wise_name || '', number: '', link: c.cfg.wise_link || '', qr: qr.wise ? `/api/support/qr?method=wise&v=${qr.wise}` : '' });
  return list;
}
function wiseLink(v) { // a Wisetag (@name) or the link from the Wise app
  const s = clean(v, 200); if (!s) return '';
  if (/^@[A-Za-z0-9._-]{2,60}$/.test(s)) return 'https://wise.com/pay/me/' + s.slice(1);
  try { const u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); if (/^(www\.)?wise\.com$/.test(u.hostname) && !u.username && u.pathname.startsWith('/pay/')) return 'https://wise.com' + u.pathname + u.search; } catch { /* not a link */ }
  return fail('Please paste your Wise payment link (it starts with wise.com/pay/) or your Wisetag, like @yourname.');
}
const QR_MAX = 900000; // characters of base64, about 650 KB; the admin page shrinks the picture before sending
function picture(v, label) { // PNG or JPEG only, checked by its first bytes
  const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(v));
  if (!m || m[1].length > QR_MAX) fail(`Please choose a PNG or JPG picture of your ${label} QR code.`);
  let b; try { b = b64ToBytes(m[1]); } catch { fail(`That ${label} picture could not be read.`); }
  const mime = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : '';
  if (!mime) fail(`Please choose a PNG or JPG picture of your ${label} QR code.`);
  return { mime, data: m[1] };
}

export const DONATION_ROUTES = {
  async 'GET support/accounts'(c) {
    const u = need(c);
    return { currencies: CURRENCIES, accounts: await accounts(c), mine: await c.db.all('SELECT id, ts, amount, currency, method, reference, status FROM donation_reports WHERE user_id = ? ORDER BY ts DESC LIMIT 5', u.id) };
  },
  async 'GET support/qr'(c) {
    need(c);
    const r = await c.db.first('SELECT mime, data FROM donation_qr WHERE method = ?', clean(c.query.method, 20));
    if (!r) fail('Not found', 404);
    return new Response(b64ToBytes(r.data), { headers: { 'content-type': r.mime, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
  },
  async 'POST support/report'(c) {
    const u = need(c); await rate(c, 'support:' + u.id, 10, 3600);
    const method = clean(c.body.method, 20), amount = pesos(c.body.amount), min = cfgNum(c, 'supporter_min_php');
    if (!(await accounts(c)).some((a) => a.id === method)) fail('Please choose how you sent it.');
    const currency = method === 'wise' ? clean(c.body.currency, 3) || 'PHP' : 'PHP';
    if (!CURRENCIES.includes(currency)) fail('Please choose the currency you sent.');
    if (currency === 'PHP' ? !(amount >= min) : !(amount >= 1)) fail(`The smallest donation is ${currency === 'PHP' ? '₱' + min : '1 ' + currency}.`);
    if (amount > MAX) fail('For donations above ₱100,000 please contact the team.');
    const reference = clean(c.body.reference, 60).replace(/[\s#-]/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6,40}$/.test(reference)) fail('Please copy the reference number from your receipt. It has only letters and numbers.');
    const message = u.status === 'active' ? stripContacts(clean(c.body.message, 140)) : ''; // same rule as before: only active members leave a public note
    const intent = await c.db.insert('support_intents', { ts: now(), user_id: u.id, amount, anonymous: !!c.body.anonymous, message });
    try { await c.db.insert('donation_reports', { ts: now(), user_id: u.id, intent_id: intent.id, amount, currency, method, reference, status: 'pending' }); }
    catch (e) { if (/UNIQUE/i.test(String(e.message))) fail('That reference number was already sent in.', 409); throw e; }
    const team = await c.db.all(`SELECT id FROM users WHERE status = 'active' AND id <> ? AND role IN (${CHECKERS.map(() => '?').join(',')})`, u.id, ...CHECKERS);
    for (const t of team) await notify(c, t.id, 'donation', `${u.name} says they sent ${currency} ${amount.toLocaleString('en-US')} by ${METHODS[method]}. Reference ${reference}. Please check that it arrived.`, '/admin.html');
    const devices = await c.db.all(`SELECT p.endpoint FROM push_subs p JOIN users x ON x.id = p.user_id WHERE x.status = 'active' AND x.role IN (${CHECKERS.map(() => '?').join(',')}) LIMIT 20`, ...CHECKERS);
    await c.later(pushTo(c, devices));
    return { ok: true };
  },

  // ───────── Alerts on the owner's devices ─────────
  async 'GET admin/alerts/key'(c) { need(c, CHECKERS); return { key: await pushKey(c) }; },
  async 'POST admin/alerts/on'(c) {
    const u = need(c, CHECKERS), endpoint = pushAddress(c, c.body.endpoint);
    if (!endpoint) fail('This browser cannot receive alerts. Please try Chrome, Edge, Firefox or Safari.');
    await c.db.run('INSERT INTO push_subs (endpoint, user_id, ts) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id', endpoint, u.id, now());
    return { ok: true, sent: await pushTo(c, [{ endpoint }]) }; // a first alert straight away, so they can see it works
  },
  async 'POST admin/alerts/off'(c) { const u = need(c); await c.db.run('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', clean(c.body.endpoint, 1000), u.id); return { ok: true }; },

  async 'GET admin/donations'(c) {
    const u = need(c, CHECKERS);
    return {
      can_edit: OWNER.includes(u.role), qr: await qrs(c), accounts: { ...Object.fromEntries(Object.keys(LOCAL).flatMap((k) => [[k + '_name', c.cfg[k + '_name'] || ''], [k + '_number', c.cfg[k + '_number'] || '']])), wise_name: c.cfg.wise_name || '', wise_link: c.cfg.wise_link || '' },
      pending: await c.db.all("SELECT d.id, d.ts, d.amount, d.currency, d.method, d.reference, IFNULL(u.name, 'Deleted member') name FROM donation_reports d LEFT JOIN users u ON u.id = d.user_id WHERE d.status = 'pending' ORDER BY d.ts LIMIT 100"),
    };
  },
  async 'POST admin/donations/accounts'(c) {
    need(c, OWNER);
    const save = [], log = []; // check everything before saving anything
    for (const [k, label] of Object.entries(LOCAL)) {
      const name = clean(c.body[k + '_name'], 80), number = clean(c.body[k + '_number'], 40).replace(/[\s-]/g, '');
      if (number && !/^\+?\d{8,20}$/.test(number)) fail(`The ${label} number should have only digits.`);
      if (k === 'gcash' && number && !/^(09\d{9}|\+?639\d{9})$/.test(number)) fail('The GCash number should look like 09171234567.');
      if (number && !name) fail(`Please add the account name for ${label}, so donors can check it is you.`);
      const qr = c.body[k + '_qr'] ? picture(c.body[k + '_qr'], label) : null;
      if (qr && !number) fail(`Please add the ${label} number that goes with this QR code.`);
      // A new number with the old QR would send money to the old account.
      const changed = !!c.cfg[k + '_number'] && number !== c.cfg[k + '_number'];
      if (changed || !number) save.push(c.db.stmt('DELETE FROM donation_qr WHERE method = ?', k));
      if (qr) save.push(c.db.stmt('INSERT INTO donation_qr (method, mime, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(method) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at', k, qr.mime, qr.data, now()));
      for (const [key, value] of [[k + '_name', name], [k + '_number', number]]) save.push(c.db.stmt('UPDATE config SET value = ? WHERE key = ?', value, key));
      log.push([k, (number ? 'ending ' + number.slice(-4) : 'none') + (qr ? ', new QR' : '')]);
    }
    const wise = { wise_name: clean(c.body.wise_name, 80), wise_link: wiseLink(c.body.wise_link) }, wqr = c.body.wise_qr ? picture(c.body.wise_qr, 'Wise') : null;
    if ((wise.wise_link || wqr) && !wise.wise_name) fail('Please add the account name for Wise, so donors can check it is you.');
    // Clearing the name takes Wise off the page; a new link drops the old QR, which may belong to another account.
    if (!wise.wise_name || (c.cfg.wise_link && wise.wise_link !== c.cfg.wise_link)) save.push(c.db.stmt("DELETE FROM donation_qr WHERE method = 'wise'"));
    if (wqr) save.push(c.db.stmt("INSERT INTO donation_qr (method, mime, data, updated_at) VALUES ('wise', ?, ?, ?) ON CONFLICT(method) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at", wqr.mime, wqr.data, now()));
    for (const [key, value] of Object.entries(wise)) save.push(c.db.stmt('UPDATE config SET value = ? WHERE key = ?', value, key));
    log.push(['wise', (wise.wise_link || 'no link') + (wqr ? ', new QR' : '')]);
    await c.db.batch(save);
    for (const [k, what] of log) await audit(c, 'donation_account', k, what);
    return { ok: true, live: (await c.db.all('SELECT method FROM donation_qr')).map((r) => r.method) };
  },
  async 'POST admin/donations/review'(c) {
    need(c, CHECKERS);
    const d = await c.db.first('SELECT * FROM donation_reports WHERE id = ?', clean(c.body.id, 60));
    if (!d) fail('Not found', 404);
    if (d.status !== 'pending') fail('This donation was already checked.', 409);
    const received = c.body.received === true, foreign = d.currency !== 'PHP', amount = received ? pesos(c.body.amount ?? (foreign ? 0 : d.amount)) : d.amount; // always recorded in pesos
    if (received && !(amount > 0 && amount <= MAX)) fail('Please enter the amount you received, in pesos.');
    // Claim it first, so two people checking at once can't give two different answers.
    const claim = await c.db.run("UPDATE donation_reports SET status = ?, amount = ?, handled_by = ?, handled_at = ? WHERE id = ? AND status = 'pending'", received ? 'confirmed' : 'rejected', foreign ? d.amount : amount, c.user.id, now(), d.id);
    if (!claim.meta.changes) fail('This donation was already checked.', 409);
    if (received) {
      try { await processPayment(c, { provider: d.method, event_id: 'direct_' + d.id, amount, currency: 'PHP', ref_type: 'support', ref_id: d.intent_id, user_id: d.user_id }); }
      catch (e) { await c.db.run("UPDATE donation_reports SET status = 'pending', amount = ? WHERE id = ?", d.amount, d.id); throw e; }
    }
    await notify(c, d.user_id, 'support', received ? `Your ₱${amount.toLocaleString('en-US')} donation arrived. Thank you for keeping the Circle glowing ✨` : `We could not find your ${METHODS[d.method]} donation (reference ${d.reference}). Please check the number and send it in again.`, '/pro.html');
    await audit(c, received ? 'donation_confirmed' : 'donation_rejected', d.id, `${received ? '₱' : d.currency + ' '}${amount} ${d.method}${foreign && received ? ` (sent ${d.currency} ${d.amount})` : ''}`);
    return { ok: true };
  },
};
