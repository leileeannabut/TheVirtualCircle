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
    // Tells Android that the community app belongs to this site, so it opens full screen. The fingerprint is public, not the key.
    if (pathname === '/.well-known/assetlinks.json') return Response.json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.thevirtualcircle.community', sha256_cert_fingerprints: ['F1:C6:59:59:01:8E:DC:96:A2:44:CE:C9:B2:CD:48:BB:82:BD:B3:A7:F9:2C:FF:DE:2C:66:9F:BA:C9:3A:1A:63'] } }]);
    return env.ASSETS.fetch(request); // pages, styles, scripts and images
  },
};
