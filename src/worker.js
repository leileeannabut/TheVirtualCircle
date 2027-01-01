// The whole server in one entry point (Cloudflare Pages "advanced mode"). dev/build-worker.mjs bundles this file and
// everything it imports into public/_worker.js, so the public/ folder on its own is a complete, working site:
// it deploys the same way whether you drag the folder into Cloudflare or connect GitHub.
import { handleApi } from './api.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return handleApi(request, env, ctx);
    if (/^\/_worker\.js/i.test(pathname)) return new Response('Not found', { status: 404 }); // never serve the server code itself
    // Google Search Console ownership file. Answered here because Pages would redirect the .html address. Keep it, or Google drops the site.
    if (pathname === '/googlef0589b557b4e6279.html') return new Response('google-site-verification: googlef0589b557b4e6279.html', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return env.ASSETS.fetch(request); // pages, styles, scripts and images
  },
};
