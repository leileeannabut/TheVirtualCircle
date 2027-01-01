// The Virtual Circle — shared client helpers and page shell
export const STAFF = ['founder', 'gm', 'ea', 'admin_it', 'moderator'];
export const FINANCE = ['founder', 'gm', 'cpa'];
export const SOURCING = ['recruiter', ...STAFF];
// The Virtual Circle VA Bootcamp (the LMS, a separate site). Change the address here and in index.html.
export const LMS_URL = 'https://thevirtualcirclelms.thevirtualcircle.workers.dev/';

// BridgeDesk remote job board (a separate site). Change the address here and in index.html.
export const BRIDGEDESK_URL = 'https://bridge-desk.thevirtualcircle.workers.dev/#jobs';

// Lattivo Business Solutions, systems for small business owners (a separate site). ?from=circle tells Lattivo where the visitor came from. Change the address here, in index.html and in studio.html.
export const LATTIVO_URL = 'https://lattivo.thevirtualcircle.workers.dev/?from=circle';

export async function api(path, { method, body, form } = {}) {
  const opt = { method: method || (body || form ? 'POST' : 'GET'), credentials: 'same-origin', headers: {} };
  if (form) opt.body = form;
  else if (body) { opt.body = JSON.stringify(body); opt.headers['content-type'] = 'application/json'; }
  let r;
  try { r = await fetch('/api/' + path, opt); }
  catch { const e = new Error('Could not reach The Virtual Circle. Check your connection and try again.'); e.status = 0; e.offline = true; throw e; }
  // The API always answers in JSON. Anything else (a web page, a 404) means the site's API isn't running: say so instead of
  // carrying on as if it worked (which used to send people back to the sign-up form with no message).
  if (!(r.headers.get('content-type') || '').includes('application/json')) {
    const e = new Error("The Circle's server isn't answering right now. If you run this site, open /setup.html for a checklist.");
    e.status = r.status === 200 ? 503 : r.status; e.setup = true; throw e;
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Request failed'); e.status = r.status; e.setup = r.status === 503; throw e; }
  return data;
}
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function say(el, text, kind = 'err') { el.textContent = text; el.className = 'msg ' + kind; }
export function toast(text, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.append(t); setTimeout(() => t.remove(), 4200);
}
export const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 });
export const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
export const when = (ts) => ts ? new Date(Number(ts)).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
export const ago = (ts) => { const s = (Date.now() - Number(ts)) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
export const chip = (text, kind = '') => `<span class="chip ${kind}">${esc(text)}</span>`;
export const ratingChip = (r) => chip(r === 'danger' ? '⛔ High risk' : r === 'caution' ? '⚠️ Caution' : '✅ Looks safe', r === 'danger' ? 'bad' : r === 'caution' ? 'warn' : 'ok');

// Opens the phone's share menu, or copies the link where there isn't one
export async function shareLink({ title, text, url }) {
  try { if (navigator.share) return await navigator.share({ title, text, url }); await navigator.clipboard.writeText(text ? text + ' ' + url : url); toast('Link copied. Paste it anywhere you like.', 'ok'); }
  catch (e) { if (e.name !== 'AbortError') toast('Copy this link: ' + url); }
}

export async function fingerprint() {
  const s = [navigator.userAgent, navigator.language, screen.width + 'x' + screen.height, screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.hardwareConcurrency, navigator.platform].join('|');
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Busy-state wrapper for buttons/forms
export async function busy(btn, fn) {
  if (!btn) return fn(); // e.g. form.requestSubmit() from an Enter key has no submitter
  const old = btn.textContent; btn.disabled = true;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}

// Payment responses: redirect to PayMongo/Xendit, or report an instant (dev/manual) success
export function handlePayment(r, okText = 'Payment received ✨') {
  if (r.checkout_url) { location.href = r.checkout_url; return true; }
  if (r.paid) { toast(okText, 'ok'); return true; }
  return false;
}

export const GROWTH_URL = 'https://thevirtualcircle-freelancegrowthos.thevirtualcircle.workers.dev/';

// Line icons, 24x24
const I = {
  feed: 'M4 5h16v11H9l-5 4z', hubs: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', chat: 'M3 6h18v12H3zM3 7l9 7 9-7', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2 .8 3.500 2.500 3.500 5.500',
  heart: 'M12 20S4 15 4 9a4 4 0 018-1.500A4 4 0 0120 9c0 6-8 11-8 11z', laugh: 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 13a4 4 0 008 0zM9 9v.01M15 9v.01', fire: 'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', cap: 'M2 9l10-5 10 5-10 5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500',
  spark: 'M12 3l2.200 6.800L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200z', teach: 'M4 4h16v11H4zM9 20l3-5 3 5M8 8h8M8 11h5', bag: 'M3 8h18v11H3zM8 8V5h8v3M3 13h18', bridge: 'M3 18V8M21 18V8M3 9c5 7 13 7 18 0M3 15h18M9 13v2M15 13v2', star: 'M12 3l2.700 6 6.300.7-4.700 4.300 1.300 6.500L12 17.200 6.400 20.500 7.700 14 3 9.700 9.300 9z', compass: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15.500 8.500l-2 5-5 2 2-5z',
  tools: 'M14 6a4 4 0 005 5l-9 9-4-4 9-9zM4 4l5 5', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4', moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z', chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16V6', gift: 'M4 10h16v10H4zM4 10V7h16v3M12 7v13M12 7c-4 0-5-4-2-4 2 0 2 4 2 4s0-4 2-4c3 0 2 4-2 4z', flag: 'M5 21V4h13l-3 4 3 4H5', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7', pen: 'M4 20l1-5L16 4l4 4L9 19z', out: 'M10 4H4v16h6M14 8l4 4-4 4M18 12H9', bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4', menu: 'M4 7h16M4 12h16M4 17h16', plus: 'M12 5v14M5 12h14', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', ext: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

// Every feature sits in the side menu for everyone: visitors see a lock on member-only ones and are sent to sign in, then straight back.
const NAV = [
  ['Community', [['/feed.html', 'Feed', 'feed', 1], ['/hubs.html', 'Hubs', 'hubs', 1], ['/messages.html', 'Chat', 'chat', 1], ['/connections.html', 'Connections', 'people', 1], ['/bff.html', 'Circle BFF', 'heart', 1], ['/comedy.html', 'Laughs', 'laugh', 1], ['/rage.html', 'Rage Room', 'fire', 1]]],
  ['Learn', [['/guides/', 'Free Guides', 'cap'], [LMS_URL, 'VA Bootcamp', 'cap'], ['/academy.html', 'Circle Bestie', 'spark', 1], ['/mentor.html', 'Mentors', 'teach', 1]]],
  ['Work', [['/jobs.html', 'Jobs', 'bag', 1], [BRIDGEDESK_URL, 'BridgeDesk', 'bridge'], ['/talent.html', 'Talent', 'star', 1], ['/squads.html', 'Squads', 'compass'], ['/studio.html', 'Studio', 'tools'], [GROWTH_URL, 'Growth OS', 'chart'], [LATTIVO_URL, 'Lattivo', 'spark']]],
  ['Care And Safety', [['/scambuster.html', 'Scam-Buster', 'shield'], ['/wellness.html', 'Wellness', 'moon']]],
  ['Support The Circle', [['/pro.html', 'Donate', 'gift'], ['/ambassador.html', 'Ambassadors', 'flag', 1]]],
];
// Account and staff pages
const MORE = [
  { href: '/app.html', label: 'My Dashboard', icon: 'user' },
  { href: '/cms.html', label: 'Academy Editor', icon: 'pen', minRank: 3 },
  { href: '/admin.html', label: 'Admin', icon: 'shield', roles: [...STAFF, ...FINANCE] },
];
// Pages without the side menu when signed out: the front door, not the community itself
const FRONT = /^\/(index|join|setup|connect|privacy|admin-login|404|guides\/.*)?$/;

let _me;
export async function me() {
  if (_me === undefined) _me = await api('me').catch((e) => ({ user: null, down: !!e.setup, error: e.message }));
  return _me;
}

// Renders the top bar + footer. opts.auth: redirect to sign-in when signed out. opts.roles: restrict (admin sign-in).
export async function shell(opts = {}) {
  const data = await me();
  const u = data.user;
  if (opts.auth && !u) { location.href = opts.roles ? '/admin-login.html' : '/join.html?mode=login&next=' + encodeURIComponent(location.pathname); return new Promise(() => {}); }
  if (opts.roles && u && !opts.roles.includes(u.role)) { location.href = '/feed.html'; return new Promise(() => {}); }
  // Cloudflare Pages serves clean URLs (/feed instead of /feed.html), so compare without the extension
  const bare = (h) => h.split(/[?#]/)[0].replace(/\.html$/, '').replace(/^\/$/, '/index');
  const here = bare(location.pathname);
  const front = FRONT.test(here === '/index' ? '/' : here) && !(u && here !== '/index');
  const link = ([href, label, ic, auth]) => { const ext = /^https/.test(href), locked = auth && !u;
    return `<a href="${locked ? '/join.html?mode=login&next=' + encodeURIComponent(href) : href}"${ext ? ' target="_blank" rel="noopener"' : ''}${here === bare(href) ? ' class="on" aria-current="page"' : ''}${locked ? ` title="${label}: sign in to open"` : ''}>${icon(ic)}${label}${locked ? icon('lock', 'end') : ext ? icon('ext', 'end') : ''}</a>`; };
  const more = u ? MORE.filter((m) => (!m.roles || m.roles.includes(u.role)) && (!m.minRank || u.va_rank >= m.minRank || STAFF.includes(u.role))) : [];
  const top = document.createElement('header'); top.className = 'topbar' + (u ? '' : ' out');
  top.innerHTML = `<div>${front ? '' : `<button class="iconbtn burger" data-menu aria-label="Open the menu" aria-controls="sidemenu">${icon('menu')}</button>`}
    <a class="brand" href="${u ? '/feed.html' : '/'}"><img src="/img/logo-mark.png" alt="" width="44" height="44"><span class="brand-text">The Virtual Circle</span></a>
    ${front && !u ? `<a class="plain" href="/#inside">Inside</a><a class="plain" href="/#hubs">Hubs</a><a class="plain" href="${LMS_URL}" target="_blank" rel="noopener">VA Bootcamp</a><a class="plain" href="/join.html?as=client">For Employers</a>` : ''}
    <div class="me">${u
      ? `<button class="iconbtn" id="bell" aria-label="Notifications" aria-expanded="false">${icon('bell')}<span class="badge-dot hidden" id="bell-n"></span></button>
         <div class="dropdown hidden" id="bell-panel" role="dialog" aria-label="Notifications"></div>
         <button class="face" id="more" aria-label="Your account" aria-expanded="false" aria-haspopup="true">${avatar(u.name, 42, u.supporter)}</button>
         <div class="dropdown menu hidden" id="more-panel"><a href="/profile.html">My Profile</a>${more.map((m) => `<a href="${m.href}">${m.label}</a>`).join('')}<hr class="divider" style="margin:.4rem 0"><button class="linkish" id="logout">Sign Out</button></div>`
      : `<a class="btn line sm" href="/join.html?mode=login">Sign In</a><a class="btn sm" href="/join.html">Join Free</a>`}</div></div>`;
  document.body.prepend(top);
  if (front) document.body.classList.add('front');
  else {
    document.body.classList.add('app');
    top.insertAdjacentHTML('afterend', `<nav class="side" id="sidemenu" aria-label="Main">${NAV.map(([t, l]) => `<h4>${t}</h4>` + l.map(link).join('')).join('')}${u ? '<h4>Your Account</h4>' + more.map((m) => link([m.href, m.label, m.icon])).join('') + `<button data-logout>${icon('out')}Sign Out</button>` : ''}</nav><div class="shade" data-close></div>`);
    if (u) document.body.insertAdjacentHTML('beforeend', `<nav class="dock" aria-label="Quick links">${[['/feed.html', 'Feed', 'feed'], ['/hubs.html', 'Hubs', 'hubs']].map(([h, l, i]) => `<a href="${h}"${here === bare(h) ? ' class="on"' : ''}>${icon(i)}${l}</a>`).join('')}<a class="plus" href="/feed.html#new"><span>${icon('plus')}</span>Post</a><a href="/messages.html"${here === '/messages' ? ' class="on"' : ''}>${icon('chat')}Chat</a><button data-menu>${icon('menu')}Menu</button></nav>`);
    const side = $('#sidemenu'), shut = () => side.classList.remove('open');
    $$('[data-menu]').forEach((b) => (b.onclick = () => { side.classList.add('open'); side.querySelector('a').focus({ preventScroll: true }); }));
    $('[data-close]').onclick = shut; document.addEventListener('keydown', (e) => e.key === 'Escape' && shut());
  }
  if (u && /(?:^|;\s*)vc_portal_wait=1/.test(document.cookie) && !/^\/connect(\.html)?$/.test(location.pathname)) $('main').insertAdjacentHTML('beforebegin', '<div class="wrap"><p class="notice" role="status" style="margin:1rem 0 0">Your VA Bootcamp login isn\'t connected yet. <a href="/connect.html"><strong>Connect it</strong></a> to sign in with it next time.</p></div>');
  if (data.down && !/^\/setup(\.html)?$/.test(location.pathname)) $('main').insertAdjacentHTML('beforebegin', `<div class="wrap"><p class="notice warn" role="alert" style="margin:1rem 0 0">⚠️ ${esc(data.error)} <a href="/setup.html">Open the setup checklist →</a></p></div>`);
  if (u) {
    const toggle = (btn, panel, onOpen) => { btn.onclick = (e) => { e.stopPropagation(); const open = panel.classList.toggle('hidden') === false;
      btn.setAttribute('aria-expanded', open); $$('.dropdown').forEach((d) => d !== panel && d.classList.add('hidden')); if (open && onOpen) onOpen(); }; };
    toggle($('#more'), $('#more-panel'));
    toggle($('#bell'), $('#bell-panel'), openBell);
    document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown')) $$('.dropdown').forEach((d) => d.classList.add('hidden')); });
    const out = async () => { await api('auth/logout', { method: 'POST', body: {} }).catch(() => {}); location.href = '/'; };
    $('#logout').onclick = out; $$('[data-logout]').forEach((b) => (b.onclick = out));
    if (u.status === 'active') { pollBell(); setInterval(pollBell, 60000); }
  }
  const f = document.createElement('footer'); f.className = 'site';
  const out = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  f.innerHTML = `<div class="wrap"><div><b>The Virtual Circle</b>Keep the Virtual Circle Glowing ✨<br>The online home for virtual assistants, in every time zone.</div>
    <div><b>Community</b><a href="/join.html">Join Free</a><a href="/scambuster.html">Check A Job Offer</a><a href="/guides/">Free Guides</a><a href="/pro.html">Donate</a><a href="/get-app.html">Get The App</a></div>
    <div><b>Our Network</b>${out(LMS_URL, 'VA Bootcamp')}${out(BRIDGEDESK_URL, 'BridgeDesk')}${out(GROWTH_URL, 'Growth OS')}${out(LATTIVO_URL, 'Lattivo')}</div>
    <div><b>Help</b><a href="/wellness.html#crisis">Crisis Lines</a><a href="/privacy.html">Privacy</a><a href="/privacy.html#terms">Terms</a><a href="/admin-login.html">Admin Sign-In</a></div></div>`;
  document.body.append(f);
  if (u && u.status !== 'active' && opts.needActive && !STAFF.includes(u.role)) {
    const main = $('main');
    main.innerHTML = `<div class="card glow" style="max-width:640px;margin:3rem auto;text-align:center"><div class="icon" style="margin:0 auto 1rem">🛡️</div>
      <h2>Your account is on hold</h2><p class="muted">The Circle team is looking at your account. We will open it again as soon as we can.</p></div>`;
    return new Promise(() => {});
  }
  return data;
}

async function pollBell() {
  const r = await api('notifications').catch(() => null); if (!r) return;
  const n = $('#bell-n'); n.textContent = r.unread > 9 ? '9+' : r.unread; n.classList.toggle('hidden', !r.unread);
  return r;
}
async function openBell() {
  const r = await pollBell(); const p = $('#bell-panel');
  p.innerHTML = `<div class="row between" style="padding:.4rem .6rem"><b>Notifications</b></div>` + (r && r.notifications.length
    ? r.notifications.map((x) => `<a class="notif ${x.read ? '' : 'unread'}" href="${esc(x.link || '#')}"><span>${esc(x.text)}</span><span class="faint small">${ago(x.ts)}</span></a>`).join('')
    : '<p class="muted small" style="padding:.6rem">Nothing yet. Post, connect, or join Circle BFF to get the circle talking.</p>');
  if (r && r.unread) { await api('notifications/read', { body: {} }).catch(() => {}); $('#bell-n').classList.add('hidden'); }
}

export const rankChip = (name, rank) => /^Circle Host/.test(name || '')
  ? `<span class="chip host" title="Circle Hosts are AI helpers run by The Virtual Circle team. They are not members.">🤖 ${esc(name)}</span>`
  : `<span class="chip ${rank >= 3 ? 'amber' : rank >= 2 ? 'ok' : rank >= 1 ? 'info' : 'warn'}" title="Member rank">${esc(name || 'Member')}</span>`;
// The AI label always comes from the server's account type (author.host / message.host), never from a display name
export const hostChip = () => '<span class="chip host" title="Circle Hosts are AI helpers run by The Virtual Circle team. They are not members.">🤖 Circle Host · AI</span>';
// Decodes a URL fragment without ever throwing on a malformed link
export const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
export const ambassadorChip = (a) => (a && a.ambassador ? '<span class="chip amber" title="Founding Ambassador">🌟 Ambassador</span>' : '');
export const avatar = (name, size = 40, glow = false) => { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const ini = String(name).split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${size * 0.38}px;background:hsl(${h} 45% 28%);border-color:${glow ? '#ffd78a' : `hsl(${h} 55% 45%)`};${glow ? 'box-shadow:0 0 0 2px rgba(242,182,74,.35),0 0 16px 3px rgba(242,182,74,.55)' : ''}" ${glow ? 'title="Glow Keeper ✨"' : 'aria-hidden="true"'}>${esc(ini)}</span>`; };

// Simple tab controller: buttons [data-tab] toggle panels [data-panel]
export function tabs(root = document, onChange) {
  const btns = $$('[data-tab]', root);
  const show = (id) => {
    btns.forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    $$('[data-panel]', root).forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== id));
    onChange && onChange(id);
  };
  btns.forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  const first = btns.find((b) => b.dataset.tab === location.hash.slice(1)) || btns.find((b) => b.classList.contains('on')) || btns[0]; // admin.html#fin opens that tab
  if (first) show(first.dataset.tab);
  return show;
}
