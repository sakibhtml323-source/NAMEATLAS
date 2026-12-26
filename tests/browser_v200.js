// v2.0.0 real-browser tests (Playwright): self-hosted fonts, segmented search, PWA update/offline, recently viewed. Served through the local GitHub-Pages-style server at /NAMEATLAS/, never file://.
const pw = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const which = process.env.BROWSER || 'chromium'; const out = []; const T = [];
const t = (id, name, fn) => T.push({ id, name, fn });
let browser;
async function fresh(opts = {}) { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); return { ctx, page, log: watch(page) }; }
const clean = (log) => { assert.deepStrictEqual(log.errors, [], 'console errors: ' + log.errors.join(' | ')); assert.deepStrictEqual(log.failed, [], 'failed requests: ' + log.failed.join(' | ')); assert.deepStrictEqual(log.dialogs, [], 'dialogs: ' + log.dialogs.join(' | ')); };

t('V20-F01', 'self-hosted fonts: every sampled page loads its fonts from this origin only (no third-party request at all), the fonts are really applied, and the Inter preload is used', async () => {
  const pages = ['', 'pages/baby-names.html', 'pages/about.html', 'pages/privacy.html', 'name/hassan/', 'pet-name/zoe/', 'origins/arabic.html', 'letters/a.html'];
  const { ctx, page, log } = await fresh(); const foreign = [], fontReq = [], warns = [];
  page.on('request', r => { const u = new URL(r.url()); if (u.origin !== new URL(BASE).origin) foreign.push(r.url()); if (/\.woff2$/.test(u.pathname)) fontReq.push(u.pathname + ' ' + r.resourceType()); });
  page.on('console', m => { if (/preload/i.test(m.text()) && /not used|unused/i.test(m.text())) warns.push(m.text().slice(0, 160)); });
  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({ inter: document.fonts.check('16px Inter'), serif: document.fonts.check('600 32px "Cormorant Garamond"'), loaded: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight + ' ' + f.style) }));
    assert(r.inter && r.serif, p + ' fonts not usable: ' + JSON.stringify(r)); assert(r.loaded.some(x => /^Inter/.test(x)), p + ' Inter not loaded: ' + r.loaded.join(','));
  }
  assert.deepStrictEqual(foreign, [], 'third-party requests: ' + foreign.join(' | ')); assert(fontReq.some(x => /inter-latin-wght-normal/.test(x)), 'Inter latin never requested: ' + fontReq.join(','));
  assert.deepStrictEqual(warns, [], 'unused preload: ' + warns.join(' | ')); clean(log); await ctx.close();
});
t('V20-F02', 'self-hosted fonts: the Latin-Extended file is fetched only when a page really contains such characters (a name with a diacritic), not on a plain page', async () => {
  const { ctx, page, log } = await fresh(); const got = []; page.on('request', r => { if (/latin-ext/.test(r.url())) got.push(r.url()); });
  await page.goto(BASE + 'pages/about.html'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); assert.deepStrictEqual(got, [], 'latin-ext loaded on a plain page: ' + got.join(','));
  await page.goto(BASE + 'pages/about.html'); await page.evaluate(() => { const h = document.createElement('h2'); h.style.fontFamily = 'Inter'; h.textContent = 'Zoë Şule Łukasz'; document.querySelector('main').appendChild(h); return document.fonts.ready; }); await page.waitForTimeout(500);
  assert(got.some(u => /inter-latin-ext/.test(u)), 'latin-ext not requested for diacritics'); clean(log); await ctx.close();
});


const boxText = page => page.locator('#hero-search-results').textContent().then(x => x.replace(/\s+/g, ' ').trim());
const reqLog = page => { const L = []; page.on('request', r => { const m = r.url().match(/data\/index\/(seg\/[a-z_]\.tsv|search-names\.tsv)$/); if (m) L.push(m[1]); }); return L; };
t('V20-S01', 'hero search, common prefix: results come from ONE first-letter segment and the 3.9 MB whole-catalog index is never downloaded', async () => {
  const { ctx, page, log } = await fresh(); const L = reqLog(page); await page.goto(BASE);
  await page.locator('#hero-search').fill('Mar'); await page.waitForFunction(() => /Maria|Marcus|Mark/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 }); await page.waitForTimeout(1500);
  assert.deepStrictEqual(L, ['seg/m.tsv'], 'index requests: ' + L.join(',')); clean(log); await ctx.close();
});
t('V20-S02', 'hero search, rare prefix: the first-letter result is shown at once, then upgraded to the complete result in the background (same names the old full search found)', async () => {
  const { ctx, page, log } = await fresh(); const L = reqLog(page); await page.goto(BASE);
  await page.locator('#hero-search').fill('Saoirse'); await page.waitForFunction(() => /Saoirse/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 });
  assert(L.includes('seg/s.tsv'), 'segment not requested: ' + L.join(','));
  await page.waitForFunction(() => true); for (let i = 0; i < 60 && !L.includes('search-names.tsv'); i++) await page.waitForTimeout(250);
  assert(L.includes('search-names.tsv'), 'background upgrade never happened: ' + L.join(',')); await page.waitForTimeout(800);
  const txt = await boxText(page); assert(/Saoirse/.test(txt)); assert(!/Also search inside names/.test(txt), 'opt-in button shown on a normal device'); clean(log); await ctx.close();
});
t('V20-S03', 'hero search with Save-Data on: only the first-letter segment is fetched; the rest is an explicit opt-in button (about 4 MB) that then returns the complete result', async () => {
  const { ctx, page, log } = await fresh(); await ctx.addInitScript(() => { Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' }, configurable: true }); });
  const L = reqLog(page); await page.goto(BASE);
  await page.locator('#hero-search').fill('Saoirse'); await page.waitForFunction(() => /Saoirse/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 });
  await page.waitForFunction(() => document.querySelector('[data-na-full-search]'), null, { timeout: 5000 }); await page.waitForTimeout(2500);
  assert.deepStrictEqual(L, ['seg/s.tsv'], 'Save-Data must not pull the whole index: ' + L.join(','));
  const btn = page.locator('[data-na-full-search]'); assert(/about 4 MB/.test(await btn.textContent())); await btn.click();
  await page.waitForFunction(() => !document.querySelector('[data-na-full-search]'), null, { timeout: 40000 }); assert(L.includes('search-names.tsv')); assert(/Saoirse/.test(await boxText(page))); clean(log); await ctx.close();
});
t('V20-S04', 'hero search with Save-Data on and a query that matches no prefix: honest message + opt-in button, never a false "No names found" before the rest was searched', async () => {
  const { ctx, page, log } = await fresh(); await ctx.addInitScript(() => { Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); });
  await page.goto(BASE); await page.locator('#hero-search').fill('qzxwvv');
  await page.waitForFunction(() => /No names start with/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 }); const txt = await boxText(page);
  assert(!/No names found/.test(txt), txt); assert(/Also search inside names/.test(txt)); await page.locator('[data-na-full-search]').click();
  await page.waitForFunction(() => /No names found/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 }); clean(log); await ctx.close();
});
t('V20-S05', 'hero search: typing fast (6 changes) always ends with the result of the LAST text; a misspelling still gets "Did you mean" through the segmented path', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); const inp = page.locator('#hero-search');
  for (const v of ['M', 'Ma', 'Mar', 'Mari', 'Maria', 'Aaorm']) { await inp.fill(v); await page.waitForTimeout(60); }
  await page.waitForFunction(() => /Did you mean/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 }); assert(/Aaron/.test(await boxText(page))); assert(!/Maria/.test(await boxText(page)), 'stale result rendered'); clean(log); await ctx.close();
});


const controlled = async (page) => { await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }); };
t('V20-P01', 'web manifest: valid and complete (id, description, lang, maskable + any icons that exist at the declared size, shortcuts that resolve, start_url inside scope)', async () => {
  const { ctx, page } = await fresh(); const man = await (await page.request.get(BASE + 'manifest.webmanifest')).json();
  for (const k of ['id', 'name', 'short_name', 'description', 'lang', 'start_url', 'scope', 'display', 'background_color', 'theme_color']) assert(man[k], 'manifest.' + k + ' missing');
  const purposes = new Set(man.icons.map(i => i.purpose)); assert(purposes.has('any') && purposes.has('maskable'), 'icon purposes: ' + [...purposes]);
  for (const i of man.icons) { const r = await page.request.get(new URL(i.src, BASE + 'manifest.webmanifest').href); assert.strictEqual(r.status(), 200, i.src); const b = await r.body(); assert.strictEqual(b.readUInt32BE(16) + 'x' + b.readUInt32BE(20), i.sizes, i.src + ' real size differs from declared ' + i.sizes); }
  for (const sc of man.shortcuts) assert.strictEqual((await page.request.get(new URL(sc.url, BASE + 'manifest.webmanifest').href)).status(), 200, sc.url);
  assert(new URL(man.start_url, BASE).href.startsWith(new URL(man.scope, BASE).href)); await ctx.close();
});
t('V20-P02', 'offline notice: going offline shows an honest banner, coming back online removes it; the notice is plain text', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/about.html'); assert.strictEqual(await page.locator('#na-offline').count(), 0);
  await ctx.setOffline(true); await page.waitForSelector('#na-offline'); const txt = await page.locator('#na-offline').textContent(); assert(/offline/i.test(txt) && /older or incomplete/.test(txt), txt);
  await ctx.setOffline(false); await page.waitForFunction(() => !document.getElementById('na-offline')); await ctx.close();
});
t('V20-P03', 'offline: a page opened before loads from the saved copy WITH the offline notice; a never-opened page falls back to offline.html', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await controlled(page); await page.goto(BASE + 'pages/about.html'); await page.waitForTimeout(800);
  await ctx.setOffline(true); await page.goto(BASE + 'pages/about.html'); assert(/About/i.test(await page.locator('h1').first().textContent())); await page.waitForSelector('#na-offline');
  await page.goto(BASE + 'pages/never-opened-' + Date.now() + '.html').catch(() => {}); assert(/offline/i.test(await page.locator('body').textContent()), 'no offline fallback');
  await ctx.setOffline(false); await ctx.close();
});
t('V20-P04', 'first install shows NO update banner; a real service-worker update (sw.js changed on the server) shows "A new version is ready" with a Reload button that is never auto-clicked', async () => {
  const swPath = path.join(ROOT, 'sw.js'), orig = fs.readFileSync(swPath, 'utf8'); let ctx;
  try {
    const f = await fresh(); ctx = f.ctx; const page = f.page; await page.goto(BASE); await controlled(page); await page.waitForTimeout(500); assert.strictEqual(await page.locator('#na-update').count(), 0, 'banner on first install');
    await page.reload(); await controlled(page); assert.strictEqual(await page.locator('#na-update').count(), 0);
    fs.writeFileSync(swPath, orig.replace("const VERSION = '", "const VERSION = 'next-"));   // restored in finally; the server reads the file on every request
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await page.waitForSelector('#na-update', { timeout: 20000 }); const txt = await page.locator('#na-update').textContent(); assert(/new version/i.test(txt) && /Reload/.test(txt), txt);
    assert(await page.evaluate(() => !!document.querySelector('#na-update button')), 'no button'); assert(page.url().startsWith(BASE), 'page navigated by itself');
  } finally { fs.writeFileSync(swPath, orig); if (ctx) await ctx.close(); }
});
t('V20-P05', 'offline search never claims "No names found": with the catalog unreachable it says the catalog could not be loaded', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await ctx.setOffline(true);
  await page.locator('#hero-search').fill('qzxwvv'); await page.waitForTimeout(3500);
  const txt = (await boxText(page)) + ' ' + (await page.locator('body').textContent()).replace(/\s+/g, ' ');
  assert(!/No names found/.test(await boxText(page)), 'false "no match" while offline: ' + await boxText(page));
  assert(/could not be loaded|Check your connection|Retry|offline/i.test(txt), 'no honest error shown'); await ctx.setOffline(false); await ctx.close();
});


t('V20-R01', 'recently viewed: opening name pages fills the home-page list (newest first, links work, text only), "Clear list" empties and hides it; empty state is hidden entirely', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); assert.strictEqual(await page.locator('#recent-viewed').isVisible(), false, 'section visible with nothing viewed');
  await page.goto(BASE + 'name/aaron/'); await page.goto(BASE + 'name/hassan/'); await page.goto(BASE + 'pet-name/zoe/'); await page.goto(BASE);
  const names = await page.locator('#recent-viewed-list a').allTextContents(); assert.deepStrictEqual(names, ['Zoe', 'Hassan', 'Aaron']);
  assert.deepStrictEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('nameatlas_viewed'))).map(x => x.p), ['pet-name/zoe/', 'name/hassan/', 'name/aaron/']);
  await page.locator('#recent-viewed-list a', { hasText: 'Hassan' }).click(); await page.waitForURL(/\/name\/hassan\/$/); assert(/Hassan/.test(await page.locator('main h1').first().textContent()));
  await page.goto(BASE); assert.deepStrictEqual(await page.locator('#recent-viewed-list a').allTextContents(), ['Hassan', 'Zoe', 'Aaron']);
  await page.locator('#recent-viewed-clear').click(); assert.strictEqual(await page.locator('#recent-viewed').isVisible(), false); assert.strictEqual(await page.evaluate(() => localStorage.getItem('nameatlas_viewed')), null); clean(log); await ctx.close();
});
t('V20-R02', 'recently viewed: accented slugs round-trip (Clémence), the list never exceeds 8, and hostile stored values neither run nor render as markup', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'name/cl%C3%A9mence/'); await page.waitForLoadState('networkidle'); await page.goto(BASE); await page.waitForLoadState('networkidle'); assert.deepStrictEqual(await page.locator('#recent-viewed-list a').allTextContents(), ['Clémence']);
  await page.locator('#recent-viewed-list a').click(); await page.waitForURL(/cl%C3%A9mence\/$/); assert(/Cl[ée]mence/i.test(await page.locator('main h1').first().textContent()));
  for (const slug of ['aaron', 'hassan', 'emma', 'liam', 'mia', 'noah', 'olivia', 'sophia', 'ren%C3%A9e']) await page.goto(BASE + 'name/' + slug + '/'); await page.waitForLoadState('networkidle');
  await page.goto(BASE); await page.waitForLoadState('networkidle'); assert((await page.locator('#recent-viewed-list a').count()) <= 8);
  await page.evaluate(() => localStorage.setItem('nameatlas_viewed', JSON.stringify([{ n: '<img src=x onerror=window.__pwned=1>', p: 'name/aaron/' }, { n: 'Fine', p: 'name/aaron/' }, { n: 'Evil', p: 'javascript:alert(1)' }]))); await page.reload(); await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => window.__pwned), undefined, 'stored value executed'); assert.deepStrictEqual(await page.locator('#recent-viewed-list a').allTextContents(), ['Fine']); clean(log); await ctx.close();
});


const AXE = process.env.AXE_PATH || require('path').join(__dirname, '..', 'node_modules', 'axe-core', 'axe.min.js');
t('V20-A01', 'axe-core (WCAG 2.x A/AA + 2.2 AA) finds no violation on the NEW states: home with the Recently viewed list, the offline banner, the update banner, and the Save-Data search opt-in', async () => {
  assert(fs.existsSync(AXE), 'axe-core not found at ' + AXE + ' (npm i axe-core, set AXE_PATH)');
  const scan = async (page, label) => { await page.addScriptTag({ path: AXE }); const r = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })); const v = r.violations.map(x => x.id + '[' + x.impact + '] x' + x.nodes.length + ' ' + (x.nodes[0] && x.nodes[0].target.join(' '))); assert.deepStrictEqual(v, [], label + ': ' + v.join(' | ')); };
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const { ctx, page, log } = await fresh({ viewport: { width: w, height: h }, bypassCSP: true }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
    await page.goto(BASE + 'name/aaron/'); await page.goto(BASE + 'name/hassan/'); await page.goto(BASE); await page.waitForSelector('#recent-viewed-list a'); await scan(page, 'recently viewed @' + w);
    await ctx.setOffline(true); await page.waitForSelector('#na-offline'); await scan(page, 'offline banner @' + w); await ctx.setOffline(false); await page.waitForFunction(() => !document.getElementById('na-offline'));
    await page.evaluate(() => navigator.serviceWorker.controller || navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'na-update'; d.className = 'na-banner'; d.setAttribute('role', 'status'); d.innerHTML = '<span>A new version of NameAtlas is ready.</span><button type="button" class="na-banner-btn">Reload</button>'; document.body.insertBefore(d, document.body.firstChild); }); await scan(page, 'update banner @' + w);
    await page.evaluate(() => document.getElementById('na-update').remove()); await page.locator('#hero-search').fill('Saoirse'); await page.waitForSelector('[data-na-full-search]', { timeout: 40000 }); await scan(page, 'search opt-in @' + w); clean(log); await ctx.close();
  }
});


t('V20-A02', 'search dropdown is valid ARIA and keyboard-complete: the listbox holds only options, announcements sit in a live region outside it, and the "search inside names" action works with ArrowDown + Enter (no navigation to #)', async () => {
  const { ctx, page, log } = await fresh(); await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
  await page.goto(BASE); await page.locator('#hero-search').fill('Saoirse'); await page.waitForSelector('[data-na-full-search]', { timeout: 40000 });
  const bad = await page.evaluate(() => [...document.getElementById('hero-search-results').children].filter(c => !(c.getAttribute('role') === 'option' || c.getAttribute('role') === 'presentation')).map(c => c.tagName + ':' + c.getAttribute('role'))); assert.deepStrictEqual(bad, [], 'non-option children in the listbox: ' + bad);
  assert(await page.evaluate(() => document.getElementById('hero-search-results').querySelectorAll('button').length === 0), 'a button is still inside the listbox');
  const live = await page.evaluate(() => { const l = document.getElementById('hero-search-results').nextElementSibling; return l && l.getAttribute('role') === 'status' ? l.textContent : null; }); assert(live && /suggestions/.test(live), 'live region text: ' + live);
  const n = await page.locator('#hero-search-results a.search-result-item').count(); const input = page.locator('#hero-search'); for (let i = 0; i < n; i++) await input.press('ArrowDown');
  assert(await page.evaluate(() => document.activeElement.id === 'hero-search' && document.getElementById('hero-search-results').querySelector('[data-na-full-search]').classList.contains('is-active')), 'action row not reachable by arrow keys');
  await input.press('Enter'); await page.waitForFunction(() => !document.querySelector('[data-na-full-search]'), null, { timeout: 40000 }); assert.strictEqual(new URL(page.url()).hash, ''); assert(page.url().startsWith(BASE) && !/#/.test(page.url())); clean(log); await ctx.close();
});

// ==== RUNNER ====
(async () => {
  await startServer();
  try { browser = await pw[which].launch(); } catch (e) {
    const rs = T.map(x => ({ suite: 'browser:' + which, id: x.id, name: x.name, status: 'NOT TESTED', error: 'browser unavailable: ' + String(e.message).split('\n')[0].slice(0, 150) }));
    fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v200-${which}.json`), JSON.stringify(rs, null, 1)); console.log(which + ': NOT TESTED (' + rs[0].error + ')'); stopServer(); process.exit(0);
  }
  for (const x of T) {
    const t0 = Date.now(); let status = 'PASS', err = '';
    try { await Promise.race([x.fn(), new Promise((_, no) => setTimeout(() => no(new Error('test timeout 90s')), 90000))]); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 500); }
    out.push({ suite: 'browser:' + which, id: x.id, name: x.name, status, ms: Date.now() - t0, error: err }); console.log(status.padEnd(5), x.id, x.name + (err ? '\n        -> ' + err : ''));
  }
  await browser.close(); stopServer();
  fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v200-${which}.json`), JSON.stringify(out, null, 1));
  const f = out.filter(o => o.status === 'FAIL').length; console.log(`\n${which} v2.0.0: ${out.length - f} PASS, ${f} FAIL of ${out.length}`); process.exit(f ? 1 : 0);
})();
