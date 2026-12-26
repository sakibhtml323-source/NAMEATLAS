// Post-deploy smoke test (code review S-07): the same checks against ANY base URL - the real GitHub Pages site, the staged folder served locally, a preview.
//   node tests/smoke_live.js https://sakibhtml323-source.github.io/NAMEATLAS/        exit 1 on any failure
// Needs Playwright (npm i -g playwright; npx playwright install chromium). Security headers are only REPORTED (GitHub Pages cannot set custom ones).
const pw = require('playwright'), assert = require('assert');
let BASE = process.argv[2]; if (!BASE) { console.error('usage: node tests/smoke_live.js <base url ending in />'); process.exit(2); } if (!BASE.endsWith('/')) BASE += '/';
const results = []; const ok = (name, fn) => results.push([name, fn]);
const must = { '': /text\/html/, 'pages/baby-names.html': /text\/html/, 'name/hassan/': /text\/html/, 'pet-name/luna/': /text\/html/, 'pet-name/luna-dog/': /text\/html/, 'pet-seo/dog-names.html': /text\/html/, 'offline.html': /text\/html/,
  'sitemap.xml': /xml/, 'robots.txt': /text\/plain/, 'manifest.webmanifest': /json|manifest/, 'sw.js': /javascript/, 'js/core.js': /javascript/, 'css/styles.css': /css/, 'data/index/seg/m.tsv': /./, 'data/pets/pages.json': /json/, 'data/baby/names.json': /json/,
  'fonts/inter-latin-wght-normal.woff2': /./, 'icons/icon-192.png': /image\/png/, 'llms.txt': /./ };
ok('every key URL answers 200 with a sensible type, a missing URL answers 404', async ({ ctx }) => {
  for (const [u, type] of Object.entries(must)) { const r = await ctx.request.get(BASE + u); assert.strictEqual(r.status(), 200, u + ' -> ' + r.status()); assert(type.test(r.headers()['content-type'] || ''), u + ' content-type ' + r.headers()['content-type']); }
  assert.strictEqual((await ctx.request.get(BASE + 'no-such-page-' + Date.now() + '/')).status(), 404);
});
ok('sitemap lists only URLs under the base path, and a sample of them answers 200', async ({ ctx }) => {
  const idx = await (await ctx.request.get(BASE + 'sitemap.xml')).text(); const subs = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]); assert(subs.length >= 1);
  const base = new URL(BASE); let urls = [];
  for (const s of subs) { const x = await (await ctx.request.get(base.origin + new URL(s).pathname)).text(); urls = urls.concat([...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])); }
  assert(urls.length > 800, 'only ' + urls.length + ' URLs'); const off = urls.filter(u => !new URL(u).pathname.startsWith(base.pathname)); assert.deepStrictEqual(off, [], 'URLs outside the base path: ' + off.slice(0, 3));
  for (const u of urls.filter((_, i) => i % 97 === 0)) assert.strictEqual((await ctx.request.get(base.origin + new URL(u).pathname)).status(), 200, u);
});
ok('home page: no console error, no failed request, NO request to another host, fonts really loaded, search finds names, pet link leads to the right animal', async ({ ctx }) => {
  const page = await ctx.newPage(), errs = [], foreign = [], origin = new URL(BASE).origin;
  page.on('console', m => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', e => errs.push(String(e))); page.on('requestfailed', r => errs.push('failed ' + r.url())); page.on('request', r => { if (new URL(r.url()).origin !== origin) foreign.push(r.url()); });
  await page.goto(BASE); await page.evaluate(() => document.fonts.ready); assert(await page.evaluate(() => document.fonts.check('16px Inter')), 'Inter not loaded');
  await page.locator('#hero-search').fill('Mar'); await page.waitForFunction(() => /Maria|Marcus|Mark/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 60000 });
  await page.locator('#hero-search').fill('Luna'); const hit = page.locator('#hero-search-results a.search-result-item', { hasText: /dog, cat|cat, dog/ }).first(); await hit.waitFor({ timeout: 60000 }); await hit.click(); await page.waitForURL(/\/pet-name\/luna\/$/);
  const link = page.locator('p[data-animals] a'); await link.click(); await page.waitForURL(/\/pet-name\/luna-[a-z-]+\/$/);
  assert.deepStrictEqual(foreign, [], 'third-party requests: ' + foreign.join(', ')); assert.deepStrictEqual(errs, [], errs.join(' | '));
});
ok('service worker registers and a visited page opens offline', async ({ browser }) => {
  const ctx = await browser.newContext(); const page = await ctx.newPage(); await page.goto(BASE + 'pages/about.html'); await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(async () => { await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 }); });
  await page.waitForTimeout(1500); await ctx.setOffline(true); await page.goto(BASE + 'pages/about.html'); assert(/About/i.test(await page.locator('h1').first().textContent())); await ctx.setOffline(false); await ctx.close();
});
(async () => {
  const browser = await pw.chromium.launch(); const ctx = await browser.newContext({ serviceWorkers: 'allow' }); let failed = 0;
  const h = (await ctx.request.get(BASE)).headers(); const want = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'content-encoding', 'cache-control'];
  console.log('INFO response headers on the home page (informational): ' + want.map(k => k + ': ' + (h[k] ? 'present' : 'absent')).join(', '));
  for (const [name, fn] of results) { try { await fn({ ctx, browser }); console.log('PASS  ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n      -> ' + String(e.message || e).split('\n')[0].slice(0, 400)); } }
  await browser.close(); console.log(`\nsmoke ${BASE}: ${results.length - failed} PASS, ${failed} FAIL of ${results.length}`); process.exit(failed ? 1 : 0);
})();
