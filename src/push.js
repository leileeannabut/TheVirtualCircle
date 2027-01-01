// Pop-up alerts on the owner's own phone or computer (standard Web Push, built into browsers; no outside account or key needed).
// The message carries no details: public/sw.js shows a fixed text, and the details stay behind sign-in.
import { enc, now } from './lib.js';

const b64u = (b) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
// Only the browser makers' own push servers, so a saved address can't point this site at anything else.
const HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export function pushAddress(c, v) {
  try { const u = new URL(String(v)); if (String(v).length < 1000 && ((u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname)) || (c.env.DEV_MODE === 'true' && u.hostname === 'localhost'))) return u.href; } catch { /* not an address */ }
  return '';
}
async function keys(c) { // made once, on first use, and kept in this site's own database
  if (!c.cfg.push_keys) {
    const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    const made = JSON.stringify({ pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) });
    await c.db.run("UPDATE config SET value = ? WHERE key = 'push_keys' AND value = ''", made);
    c.cfg.push_keys = (await c.db.first("SELECT value FROM config WHERE key = 'push_keys'")).value;
  }
  return JSON.parse(c.cfg.push_keys);
}
export const pushKey = async (c) => (await keys(c)).pub;

export async function pushTo(c, rows) {
  if (!rows.length) return 0;
  const k = await keys(c), key = await crypto.subtle.importKey('jwk', k.jwk, EC, false, ['sign']);
  const sent = await Promise.all(rows.map(async (r) => {
    try {
      const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64u(JSON.stringify({ aud: new URL(r.endpoint).origin, exp: Math.floor(now() / 1000) + 12 * 3600, sub: c.origin }));
      const sig = b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head)));
      const res = await fetch(r.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { authorization: `vapid t=${head}.${sig}, k=${k.pub}`, ttl: '86400', urgency: 'high', 'content-length': '0' } });
      if (res.status === 404 || res.status === 410) await c.db.run('DELETE FROM push_subs WHERE endpoint = ?', r.endpoint); // alerts were turned off on that device
      if (!res.ok) console.error('push', res.status);
      return res.ok;
    } catch (e) { console.error('push', e); return false; }
  }));
  return sent.filter(Boolean).length;
}
