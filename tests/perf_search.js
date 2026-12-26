// Search performance probe (measurement, not a pass/fail gate): bytes, time-to-first-result and JS heap for typing a name in the home-page search.
// Usage: node tests/perf_search.js <projectRoot> <port> [label]   (projectRoot may be an older release, to compare)   Output: one JSON line per scenario.
const pw = require('playwright'), { spawn } = require('child_process'), http = require('http'), path = require('path'), zlib = require('zlib'), fs = require('fs');
const root = path.resolve(process.argv[2] || path.resolve(__dirname, '..')), port = +(process.argv[3] || 8790), label = process.argv[4] || path.basename(root);
const BASE = `http://127.0.0.1:${port}/NAMEATLAS/`;
const NET = { slow3g: { offline: false, downloadThroughput: 400 * 1024 / 8, uploadThroughput: 400 * 1024 / 8, latency: 400 }, fast3g: { offline: false, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, latency: 150 }, none: null };
(async () => {
  const srv = spawn('python3', [path.join(__dirname, 'ghpages_server.py'), String(port)], { stdio: 'ignore', env: { ...process.env, NA_ROOT: root } });
  for (let i = 0; i < 50; i++) { try { await new Promise((ok, no) => http.get(BASE, r => { r.resume(); ok(); }).on('error', no)); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const browser = await pw.chromium.launch();
  const gz = f => { try { return zlib.gzipSync(fs.readFileSync(path.join(root, f)), { level: 9 }).length; } catch (e) { return null; } };
  for (const [query, expect] of [['mar', /Maria|Marcus|Mark/], ['sophia', /Sophia/]]) for (const net of ['none', 'fast3g', 'slow3g']) for (const saveData of [false, true]) {
    if (saveData && label.startsWith('v1.4')) continue;
    /* CDP throttling does not reach service-worker requests, so the worker is blocked for the measurement */ const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
     if (saveData) await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Performance.enable');
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(500);
    if (NET[net]) await cdp.send('Network.emulateNetworkConditions', NET[net]);
    const sizes = []; page.on('requestfinished', async r => { try { const z = await r.sizes(); sizes.push({ t: Date.now(), url: r.url(), bytes: z.responseBodySize + z.responseHeadersSize }); } catch (e) {} });
    const t0 = Date.now(); await page.locator('#hero-search').fill(query);
    let t1 = null; try { await page.waitForFunction(re => new RegExp(re).test(document.getElementById('hero-search-results').textContent), expect.source, { timeout: 120000 }); t1 = Date.now() - t0; } catch (e) {}
    const firstBytes = sizes.filter(s => s.t <= t0 + (t1 || 0)).reduce((a, s) => a + s.bytes, 0);
    await page.waitForTimeout(net === 'slow3g' ? 12000 : net === 'fast3g' ? 5000 : 2500);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 });
    await page.waitForTimeout(4000);   // let any download that the throttle was still holding finish and parse before the heap is read
    await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    const total = sizes.reduce((a, s) => a + s.bytes, 0), idx = sizes.filter(s => /data\/index\//.test(s.url)).map(s => s.url.replace(/^.*data\/index\//, ''));
    console.log(JSON.stringify({ label, query, network: net, saveData, firstResultMs: t1, bytesUntilFirstResult: firstBytes, bytesTotalAfterSettle: total, indexFilesFetched: idx, jsHeapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1) }));
    await ctx.close();
  }
  console.log(JSON.stringify({ label, note: 'gzip sizes (what GitHub Pages sends)', 'search-names.tsv': gz('data/index/search-names.tsv'), 'seg/m.tsv': gz('data/index/seg/m.tsv'), 'seg/s.tsv': gz('data/index/seg/s.tsv') }));
  await browser.close(); srv.kill();
})();
