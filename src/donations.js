// Donations by direct transfer: the member sends money to the owner's GCash or GoTyme account, then reports the reference number.
// Nothing counts (Glow Wall, totals, ledger) until the owner sees the money arrive and confirms it in Admin → Members.
import { fail, now, clean, cfgNum, rate, round2, audit, b64ToBytes } from './lib.js';
import { need, FINANCE } from './routes.js';
import { checkout, processPayment } from './payments.js';
import { stripContacts } from './membership.js';
import { notify } from './social.js';

const METHODS = { gcash: 'GCash', gotyme: 'GoTyme' };
const OWNER = ['founder', 'admin_it']; // who may change where the money goes
const CHECKERS = [...new Set([...OWNER, 'gm', ...FINANCE])];
const MAX = 100000;
const pesos = (v) => round2(Number(v));
// Members pay by scanning the QR, so they only ever get the last digits of the number. An account without a QR is not offered.
const mask = (n) => '•••• ' + String(n).slice(-4);
const qrs = async (c) => Object.fromEntries((await c.db.all('SELECT method, updated_at FROM donation_qr')).map((r) => [r.method, r.updated_at]));
async function accounts(c) {
  const qr = await qrs(c);
  return Object.keys(METHODS).filter((k) => c.cfg[k + '_number'] && qr[k]).map((k) => ({ id: k, label: METHODS[k], name: c.cfg[k + '_name'] || '', number: mask(c.cfg[k + '_number']), qr: `/api/support/qr?method=${k}&v=${qr[k]}` }));
}
// Automatic confirmation: PayMongo takes the payment (GCash, or a QR Ph code that GoTyme and other banks scan) and its signed webhook records it.
// On once both PayMongo secrets are in Cloudflare. With a test key only the owner sees it, so nobody can make pretend donations.
export function autoMode(c) {
  const key = c.env.PAYMONGO_SECRET_KEY || '';
  return !key || !c.env.PAYMONGO_WEBHOOK_SECRET ? 'off' : key.startsWith('sk_live_') ? 'live' : 'test';
}
const autoFor = (c, u) => { const m = autoMode(c); return m === 'live' || (m === 'test' && OWNER.includes(u.role)); };
function gift(c, u) { // the checks shared by both ways of giving
  const amount = pesos(c.body.amount), min = cfgNum(c, 'supporter_min_php');
  if (!(amount >= min)) fail(`The smallest donation is ₱${min}.`);
  if (amount > MAX) fail('For donations above ₱100,000 please contact the team.');
  const message = u.status === 'active' ? stripContacts(clean(c.body.message, 140)) : ''; // only active members leave a public note
  return { amount, save: () => c.db.insert('support_intents', { ts: now(), user_id: u.id, amount, anonymous: !!c.body.anonymous, message }) };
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
    return { auto: autoFor(c, u), test: autoMode(c) === 'test', accounts: await accounts(c), mine: await c.db.all('SELECT id, ts, amount, method, reference, status FROM donation_reports WHERE user_id = ? ORDER BY ts DESC LIMIT 5', u.id) };
  },
  async 'GET support/qr'(c) {
    need(c);
    const r = await c.db.first('SELECT mime, data FROM donation_qr WHERE method = ?', clean(c.query.method, 20));
    if (!r) fail('Not found', 404);
    return new Response(b64ToBytes(r.data), { headers: { 'content-type': r.mime, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
  },
  async 'POST support/checkout'(c) {
    const u = need(c); await rate(c, 'support:' + u.id, 10, 3600);
    if (!autoFor(c, u)) fail('This way of donating is not open yet.');
    const g = gift(c, u), intent = await g.save();
    return checkout(c, { ref_type: 'support', ref_id: intent.id, amount: g.amount, description: 'Donation to The Virtual Circle', methods: ['gcash', 'qrph'], back: '/pro.html?gift=' + intent.id });
  },
  async 'GET support/gift'(c) { // has PayMongo confirmed this donation yet?
    const u = need(c);
    const r = await c.db.first("SELECT gross FROM transactions_ledger WHERE type = 'payment' AND ref_type = 'support' AND ref_id = ? AND payer_id = ? AND status = 'settled'", clean(c.query.id, 60), u.id);
    return { received: !!r, amount: r ? r.gross : 0 };
  },
  async 'POST support/report'(c) {
    const u = need(c); await rate(c, 'support:' + u.id, 10, 3600);
    const method = clean(c.body.method, 20), g = gift(c, u);
    if (!(await accounts(c)).some((a) => a.id === method)) fail('Please choose GCash or GoTyme.');
    const reference = clean(c.body.reference, 60).replace(/[\s-]/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6,40}$/.test(reference)) fail('Please copy the reference number from your receipt. It has only letters and numbers.');
    const intent = await g.save();
    try { await c.db.insert('donation_reports', { ts: now(), user_id: u.id, intent_id: intent.id, amount: g.amount, method, reference, status: 'pending' }); }
    catch (e) { if (/UNIQUE/i.test(String(e.message))) fail('That reference number was already sent in.', 409); throw e; }
    return { ok: true };
  },

  async 'GET admin/donations'(c) {
    const u = need(c, CHECKERS);
    return {
      auto: autoMode(c), can_edit: OWNER.includes(u.role), qr: await qrs(c), accounts: Object.fromEntries(Object.keys(METHODS).flatMap((k) => [[k + '_name', c.cfg[k + '_name'] || ''], [k + '_number', c.cfg[k + '_number'] || '']])),
      pending: await c.db.all("SELECT d.id, d.ts, d.amount, d.method, d.reference, IFNULL(u.name, 'Deleted member') name FROM donation_reports d LEFT JOIN users u ON u.id = d.user_id WHERE d.status = 'pending' ORDER BY d.ts LIMIT 100"),
    };
  },
  async 'POST admin/donations/accounts'(c) {
    need(c, OWNER);
    const save = [], log = []; // check everything before saving anything
    for (const [k, label] of Object.entries(METHODS)) {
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
    await c.db.batch(save);
    for (const [k, what] of log) await audit(c, 'donation_account', k, what);
    return { ok: true, live: (await c.db.all('SELECT method FROM donation_qr')).map((r) => r.method) };
  },
  async 'POST admin/donations/review'(c) {
    need(c, CHECKERS);
    const d = await c.db.first('SELECT * FROM donation_reports WHERE id = ?', clean(c.body.id, 60));
    if (!d) fail('Not found', 404);
    if (d.status !== 'pending') fail('This donation was already checked.', 409);
    const received = c.body.received === true, amount = received ? pesos(c.body.amount ?? d.amount) : d.amount;
    if (received && !(amount > 0 && amount <= MAX)) fail('Please enter the amount you received.');
    // Claim it first, so two people checking at once can't give two different answers.
    const claim = await c.db.run("UPDATE donation_reports SET status = ?, amount = ?, handled_by = ?, handled_at = ? WHERE id = ? AND status = 'pending'", received ? 'confirmed' : 'rejected', amount, c.user.id, now(), d.id);
    if (!claim.meta.changes) fail('This donation was already checked.', 409);
    if (received) {
      try { await processPayment(c, { provider: d.method, event_id: 'direct_' + d.id, amount, currency: 'PHP', ref_type: 'support', ref_id: d.intent_id, user_id: d.user_id }); }
      catch (e) { await c.db.run("UPDATE donation_reports SET status = 'pending', amount = ? WHERE id = ?", d.amount, d.id); throw e; }
    }
    await notify(c, d.user_id, 'support', received ? `Your ₱${amount.toLocaleString('en-US')} donation arrived. Thank you for keeping the Circle glowing ✨` : `We could not find your ${METHODS[d.method]} donation (reference ${d.reference}). Please check the number and send it in again.`, '/pro.html');
    await audit(c, received ? 'donation_confirmed' : 'donation_rejected', d.id, `₱${amount} ${d.method}`);
    return { ok: true };
  },
};
