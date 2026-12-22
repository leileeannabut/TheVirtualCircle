// First-run setup: a status checklist for the site owner, and a one-time "claim Founder" step protected by a secret
// SETUP_CODE that only the owner can set (Cloudflare → Pages project → Settings → Variables and secrets).
// Once used, the claim is closed for good (even if the Founder role later changes hands) and the checklist is only
// shown to staff.
import { fail } from './lib.js';
import { STAFF } from './routes.js';
import { storageMode } from './storage.js';

const MIN_CODE = 16;
const setupCode = (c) => String(c.env.SETUP_CODE || '').trim(); // forgive a stray space or newline pasted into Cloudflare
const closed = async (c) => !!c.cfg.setup_claimed_at || !!(await c.db.first("SELECT 1 FROM users WHERE role = 'founder' LIMIT 1"));

export const SETUP_ROUTES = {
  async 'GET setup/status'(c) {
    const founder = await closed(c);
    const out = { api: true, database: true, founder_exists: founder, signed_in: !!c.user, schema_version: Number(c.cfg.schema_version) || 0 };
    if (founder && !(c.user && STAFF.includes(c.user.role))) return out; // after setup, details are for the team only
    return { ...out, min_code: MIN_CODE, checks: {
      pepper: !!c.env.PEPPER,
      setup_code: setupCode(c).length >= MIN_CODE,
      sms: !!c.env.SEMAPHORE_KEY,
      google_oauth: !!(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
      file_storage: storageMode(c) !== 'none',
      gemini: !!c.env.GEMINI_API_KEY,
      paymongo: !!c.env.PAYMONGO_SECRET_KEY,
      xendit: !!c.env.XENDIT_SECRET_KEY,
      site_url: !!c.cfg.site_url,
      dev_mode_off: c.env.DEV_MODE !== 'true',
    } };
  },
  async 'POST setup/claim'() {
    fail('Setup is no longer used. Sign in at /admin-login.html with the master login.', 410);
  },
};
