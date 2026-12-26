// Real measurements (Chromium + CDP) of the heaviest page. Run per project root:  NA_ROOT=... NA_LABEL=... node tests/perf.js
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
// CPU throttling is an EMULATION of a slower device (CDP Emulation.setCPUThrottlingRate), not a measurement on real hardware.
const pw = require('playwright'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { ROOT, BASE, startServer, stopServer } = require('./browser_lib');
const label = process.env.NA_LABEL || 'current'; const root = process.env.NA_ROOT || ROOT; const RUNS = 3;
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
async function run(browser, rate) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate }); const files = new Map();
  cdp.on('Network.responseReceived', e => files.set(e.requestId, e.response.url)); const sizes = {}; cdp.on('Network.loadingFinished', e => { sizes[e.requestId] = e.encodedDataLength; });
  const t0 = Date.now(); await page.goto(BASE + 'pages/baby-names.html', { waitUntil: 'domcontentloaded' }); const dcl = Date.now() - t0;
  await page.locator('#names-grid .name-card').first().waitFor({ timeout: 120000 }); const firstCard = Date.now() - t0;
  await page.waitForFunction(() => parseInt(document.getElementById('result-count').textContent.replace(/\D/g, ''), 10) > 100000, null, { timeout: 180000 }); const ready = Date.now() - t0;
  await cdp.send('HeapProfiler.collectGarbage'); const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const bytes = Object.entries(sizes).reduce((a, [id, n]) => a + n, 0); const reqs = Object.keys(sizes).length;
  const t = await page.evaluate(async () => {
    const time = fn => { const a = performance.now(); fn(); return performance.now() - a; };
    const f = []; for (let i = 0; i < 5; i++) f.push(time(() => NameAtlas.filterBabyNames({ gender: i % 2 ? 'girl' : 'boy', startsWith: 'A' })));
    const g = []; for (let i = 0; i < 5; i++) g.push(time(() => NameAtlas.filterBabyNames({ query: ['mar', 'an', 'el', 'jo', 'sa'][i] })));
    const s = []; for (const q of ['mar', 'an', 'sophi', 'renee', 'jo']) { const a = performance.now(); await NameAtlas.searchLarge(q); s.push(performance.now() - a); }
    return { filter_first: f[0], filter_median: f.slice().sort((x, y) => x - y)[2], query_filter_median: g.slice().sort((x, y) => x - y)[2], search_first: s[0], search_median: s.slice().sort((x, y) => x - y)[2] };
  });
  await ctx.close(); return { dcl, firstCard, ready, heapMB: heap / 1048576, transferKB: bytes / 1024, requests: reqs, ...t };
}
(async () => {
  await startServer(); const browser = await pw.chromium.launch({ args: ['--enable-precise-memory-info'] }); const out = { label, root, rates: {} };
  for (const rate of [1, 4]) { const runs = []; for (let i = 0; i < RUNS; i++) runs.push(await run(browser, rate)); const keys = Object.keys(runs[0]); out.rates['cpu_x' + rate] = Object.fromEntries(keys.map(k => [k, +med(runs.map(r => r[k])).toFixed(1)])); out.rates['cpu_x' + rate + '_runs'] = runs.length; console.log(label, 'cpu x' + rate, JSON.stringify(out.rates['cpu_x' + rate])); }
  // what a gzip-compressing host (GitHub Pages) would transfer for the data this page downloads: gzip of the real files
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(root, f)), { level: 6 }).length / 1024; out.gzip_estimate_KB = { search_index: +gz('data/index/search-names.tsv').toFixed(0), curated_names: +gz('data/baby/names.json').toFixed(0), core_js: +gz('js/core.js').toFixed(0), styles_css: +gz('css/styles.css').toFixed(0) };
  await browser.close(); stopServer(); fs.writeFileSync(path.join(ROOT, `tests/out/perf-${label}.json`), JSON.stringify(out, null, 1));
})();
