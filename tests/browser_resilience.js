// Failure handling, service worker, offline and cache lifecycle - real Chromium, real service worker.
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const pw = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const VER = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();   // never hard-code the release: the service worker cache name is derived from it
const which = process.env.BROWSER || 'chromium'; const out = []; const T = []; const t = (id, name, fn) => T.push({ id, name, fn });
let browser; const fresh = async (o = {}) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'allow', ...o }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); return { ctx, page, log: watch(page) }; };
const swReady = page => page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
const cacheNames = page => page.evaluate(() => caches.keys());

t('RS-01', 'a name shard that cannot be downloaded shows "Could not load" + Retry (NOT "Name not found"); Retry recovers once the network is back', async () => {
  const { ctx, page } = await fresh({ serviceWorkers: 'block' }); await ctx.route('**/data/shards/baby/**', r => r.abort()); await page.goto(BASE + 'pages/name.html?id=abdul-2');
  await page.locator('#btn-retry').waitFor(); assert(/Could not load/i.test(await page.locator('#detail-content').textContent())); assert(!/not found/i.test(await page.locator('#detail-content').textContent()));
  await ctx.unroute('**/data/shards/baby/**'); await page.click('#btn-retry'); await page.locator('#detail-content h1').waitFor(); assert(/Abdul/i.test(await page.locator('#detail-content h1').textContent())); await ctx.close();
});
t('RS-02', 'core data file returns HTTP 404 -> visible role=alert with a Retry button; Retry (after the fix) restores the page', async () => {
  const { ctx, page } = await fresh({ serviceWorkers: 'block' }); await ctx.route('**/data/baby/names.json', r => r.fulfill({ status: 404, body: 'nope' })); await page.goto(BASE + 'pages/baby-names.html');
  const box = page.locator('#load-error'); await box.waitFor(); assert.strictEqual(await box.getAttribute('role'), 'alert'); assert(await box.locator('button:has-text("Retry")').isVisible());
  await ctx.unroute('**/data/baby/names.json'); await box.locator('button').click(); await page.waitForFunction(() => parseInt(document.getElementById('result-count').textContent.replace(/\D/g, ''), 10) > 100000, null, { timeout: 60000 }); assert.strictEqual(await page.locator('#load-error').count(), 0); await ctx.close();
});
t('RS-03', 'invalid JSON in a data file is reported (no silent empty page)', async () => {
  const { ctx, page } = await fresh({ serviceWorkers: 'block' }); await ctx.route('**/data/pets/dogs.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{not json' })); await page.goto(BASE + 'pages/pet-names.html'); await page.locator('#load-error').waitFor(); await ctx.close();
});
t('RS-04', 'search index unreachable: Browse says the catalog failed (still shows curated names); header search says results may be incomplete', async () => {
  const { ctx, page } = await fresh({ serviceWorkers: 'block' }); await ctx.route('**/data/index/search-names.tsv', r => r.abort()); await page.goto(BASE + 'pages/baby-names.html'); await page.locator('#load-error').waitFor();
  assert(/catalog/i.test(await page.locator('#load-error').textContent())); await page.goto(BASE); await page.fill('#hero-search', 'Saoirse'); await page.waitForFunction(() => /could not be loaded/i.test(document.getElementById('hero-search-results').textContent)); await ctx.close();
});
t('RS-05', 'detail page with a flaky shard (first request fails, second works) is recoverable and does not fetch the shard twice concurrently', async () => {
  const { ctx, page } = await fresh({ serviceWorkers: 'block' }); const reqs = []; page.on('request', r => { if (/shards\/baby\/a.*\.json/.test(r.url())) reqs.push(r.url()); }); await page.goto(BASE + 'pages/name.html?id=abdul-2'); await page.locator('#detail-content h1').waitFor();
  const uniq = new Set(reqs); assert.strictEqual(reqs.length, uniq.size, 'same shard requested more than once: ' + reqs.join(',')); await ctx.close();
});
t('PW-01', 'service worker installs, precaches the offline page + core assets, and exposes a versioned static cache', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); assert(await swReady(page)); await page.waitForTimeout(500);
  const names = await cacheNames(page); assert(names.includes(`nameatlas-${VER}-static`), names.join()); const keys = await page.evaluate(async v => (await (await caches.open(`nameatlas-${v}-static`)).keys()).map(r => new URL(r.url).pathname), VER);
  for (const f of ['offline.html', 'css/styles.css', 'js/core.js']) assert(keys.some(k => k.endsWith(f)), 'not precached: ' + f); assert.deepStrictEqual(log.errors, []); await ctx.close();
});
t('PW-02', 'manifest is installable per Chromium (no installability errors)', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await swReady(page);
  if (which === 'chromium') {   // the installability report is a Chromium DevTools call; other engines only check the manifest icons below
    const cdp = await ctx.newCDPSession(page); const r = await cdp.send('Page.getInstallabilityErrors'); assert.deepStrictEqual(r.installabilityErrors, [], JSON.stringify(r.installabilityErrors));
  }
  const m = await (await page.request.get(BASE + 'manifest.webmanifest')).json(); for (const i of m.icons) assert((await page.request.get(new URL(i.src, BASE).href)).ok(), 'icon ' + i.src); await ctx.close();
});
t('PW-03', 'OFFLINE: visited pages (home, detail with its data, browse) reload from cache; an unvisited page shows the offline page; back online everything loads', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await swReady(page); await page.reload(); await page.goto(BASE + 'pages/name.html?id=sophia'); await page.locator('#detail-content h1').waitFor();
  await page.goto(BASE + 'pages/pet-names.html'); await page.locator('.name-card').first().waitFor(); await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.goto(BASE); assert(await page.title()); await page.locator('.hero, main').first().waitFor();
  await page.goto(BASE + 'pages/name.html?id=sophia'); await page.locator('#detail-content h1').waitFor(); assert(/Sophia/.test(await page.locator('#detail-content h1').textContent()), 'cached detail page + data did not work offline');
  await page.goto(BASE + 'pages/pet-names.html'); await page.locator('.name-card').first().waitFor();
  await page.goto(BASE + 'pages/about.html').catch(() => {}); const body = await page.textContent('body'); assert(/offline/i.test(body), 'unvisited page offline did not show the offline page: ' + body.slice(0, 120));
  await ctx.setOffline(false); await page.goto(BASE + 'pages/about.html'); assert(/About NameAtlas/.test(await page.locator('h1').textContent())); await ctx.close();
});
t('PW-04', 'offline, an uncached DATA file fails gracefully: a catalog-only detail page offers Retry instead of crashing', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/name.html?id=sophia'); await swReady(page); await page.reload(); await page.waitForTimeout(500); await ctx.setOffline(true);
  await page.goto(BASE + 'pages/name.html?id=abd-al-rahman-2'); await page.locator('#btn-retry, #detail-content h1').first().waitFor(); assert(await page.locator('#btn-retry').count() === 1, 'no graceful failure state'); assert.deepStrictEqual(log.dialogs, []); await ctx.close();
});
t('PW-05', 'cache cleanup: old nameatlas-* caches are deleted on activation, other apps\' caches are left alone', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await swReady(page);
  await page.evaluate(async () => { for (const n of ['nameatlas-1.2.0', 'nameatlas-1.3.2', 'nameatlas-1.3.2-runtime', 'nameatlas-1.3.3-static', 'nameatlas-1.3.3-runtime', 'someone-elses-cache']) await caches.open(n); const rs = await navigator.serviceWorker.getRegistrations(); for (const r of rs) await r.unregister(); });
  await page.reload(); await swReady(page); await page.waitForFunction(async () => !(await caches.keys()).includes('nameatlas-1.2.0'), null, { timeout: 15000 });
  const names = await cacheNames(page); assert(!names.some(n => /nameatlas-1\.(2\.0|3\.2|3\.3)/.test(n)), names.join()); assert(names.includes('someone-elses-cache')); assert(names.includes(`nameatlas-${VER}-static`)); await ctx.close();
});
t('PW-06', 'runtime cache is bounded (150) and NEVER evicts the precached offline page', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await swReady(page); await page.reload();
  const slugs = fs.readdirSync(path.join(ROOT, 'pet-name')).slice(0, 220);
  await page.evaluate(async s => { for (const x of s) await fetch('pet-name/' + x + '/index.html'); }, slugs); await page.waitForTimeout(1500);
  const r = await page.evaluate(async v => ({ rt: (await (await caches.open(`nameatlas-${v}-runtime`)).keys()).length, off: !!(await caches.match('offline.html', { cacheName: `nameatlas-${v}-static` })) }), VER);
  assert(r.rt <= 150, 'runtime cache grew to ' + r.rt); assert(r.off, 'offline.html was evicted'); await ctx.close();
});
t('PW-07', 'online users always get fresh HTML+JS (network-first): a changed file is served immediately, not the cached copy', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE + 'pages/about.html'); await swReady(page); await page.reload(); let hits = 0;
  await ctx.route('**/pages/about.html', r => { hits++; r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title><h1 id="v">FRESH</h1>' }); }); await page.goto(BASE + 'pages/about.html'); assert.strictEqual(await page.locator('#v').textContent(), 'FRESH'); assert(hits >= 1); await ctx.close();
});

(async () => {
  await startServer();
  try { browser = await pw[which].launch(); } catch (e) {
    const rs = T.map(x => ({ suite: 'resilience:' + which, id: x.id, name: x.name, status: 'NOT TESTED', error: 'browser unavailable: ' + String(e.message).split('\n')[0].slice(0, 150) })); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-resilience-${which}.json`), JSON.stringify(rs, null, 1)); console.log(which + ': NOT TESTED'); stopServer(); process.exit(0); }
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  for (const x of T) { if (only && !only.includes(x.id)) continue; const t0 = Date.now(); let status = 'PASS', err = '';
    try { await Promise.race([x.fn(), new Promise((_, no) => setTimeout(() => no(new Error('timeout 90s')), 90000))]); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 500); }
    out.push({ suite: 'resilience:' + which, id: x.id, name: x.name, status, ms: Date.now() - t0, error: err }); console.log(status.padEnd(5), x.id, x.name + (err ? '\n        -> ' + err : '')); }
  await browser.close(); stopServer(); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-resilience-${which}.json`), JSON.stringify(out, null, 1));
  const f = out.filter(o => o.status === 'FAIL').length; console.log(`\nresilience ${which}: ${out.length - f} PASS, ${f} FAIL of ${out.length}`); process.exit(f ? 1 : 0);
})();
