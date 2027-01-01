// Donations by direct transfer: the member sends money to the owner's GCash or GoTyme account, then reports the reference number.
// Nothing counts (Glow Wall, totals, ledger) until the owner sees the money arrive and confirms it in Admin → Members.
import { fail, now, clean, cfgNum, rate, round2, audit } from './lib.js';
import { need, FINANCE } from './routes.js';
import { processPayment } from './payments.js';
import { stripContacts } from './membership.js';
import { notify } from './social.js';

const METHODS = { gcash: 'GCash', gotyme: 'GoTyme' };
const OWNER = ['founder', 'admin_it']; // who may change where the money goes
const CHECKERS = [...new Set([...OWNER, 'gm', ...FINANCE])];
const MAX = 100000;
const pesos = (v) => round2(Number(v));
const accounts = (c) => Object.keys(METHODS).filter((k) => c.cfg[k + '_number']).map((k) => ({ id: k, label: METHODS[k], name: c.cfg[k + '_name'] || '', number: c.cfg[k + '_number'] }));

export const DONATION_ROUTES = {
  async 'GET support/accounts'(c) {
    const u = need(c);
    return { accounts: accounts(c), mine: await c.db.all('SELECT id, ts, amount, method, reference, status FROM donation_reports WHERE user_id = ? ORDER BY ts DESC LIMIT 5', u.id) };
  },
  async 'POST support/report'(c) {
    const u = need(c); await rate(c, 'support:' + u.id, 10, 3600);
    const method = clean(c.body.method, 20), amount = pesos(c.body.amount), min = cfgNum(c, 'supporter_min_php');
    if (!accounts(c).some((a) => a.id === method)) fail('Please choose GCash or GoTyme.');
    if (!(amount >= min)) fail(`The smallest donation is ₱${min}.`);
    if (amount > MAX) fail('For donations above ₱100,000 please contact the team.');
    const reference = clean(c.body.reference, 60).replace(/[\s-]/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6,40}$/.test(reference)) fail('Please copy the reference number from your receipt. It has only letters and numbers.');
    const message = u.status === 'active' ? stripContacts(clean(c.body.message, 140)) : ''; // same rule as before: only active members leave a public note
    const intent = await c.db.insert('support_intents', { ts: now(), user_id: u.id, amount, anonymous: !!c.body.anonymous, message });
    try { await c.db.insert('donation_reports', { ts: now(), user_id: u.id, intent_id: intent.id, amount, method, reference, status: 'pending' }); }
    catch (e) { if (/UNIQUE/i.test(String(e.message))) fail('That reference number was already sent in.', 409); throw e; }
    return { ok: true };
  },

  async 'GET admin/donations'(c) {
    const u = need(c, CHECKERS);
    return {
      can_edit: OWNER.includes(u.role), accounts: Object.fromEntries(Object.keys(METHODS).flatMap((k) => [[k + '_name', c.cfg[k + '_name'] || ''], [k + '_number', c.cfg[k + '_number'] || '']])),
      pending: await c.db.all("SELECT d.id, d.ts, d.amount, d.method, d.reference, IFNULL(u.name, 'Deleted member') name FROM donation_reports d LEFT JOIN users u ON u.id = d.user_id WHERE d.status = 'pending' ORDER BY d.ts LIMIT 100"),
    };
  },
  async 'POST admin/donations/accounts'(c) {
    need(c, OWNER);
    for (const [k, label] of Object.entries(METHODS)) {
      const name = clean(c.body[k + '_name'], 80), number = clean(c.body[k + '_number'], 40).replace(/[\s-]/g, '');
      if (number && !/^\+?\d{8,20}$/.test(number)) fail(`The ${label} number should have only digits.`);
      if (k === 'gcash' && number && !/^(09\d{9}|\+?639\d{9})$/.test(number)) fail('The GCash number should look like 09171234567.');
      if (number && !name) fail(`Please add the account name for ${label}, so donors can check it is you.`);
      for (const [key, value] of [[k + '_name', name], [k + '_number', number]]) await c.db.run('UPDATE config SET value = ? WHERE key = ?', value, key);
      await audit(c, 'donation_account', k, number ? 'ending ' + number.slice(-4) : 'removed');
    }
    return { ok: true };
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
