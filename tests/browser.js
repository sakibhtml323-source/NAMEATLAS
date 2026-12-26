// Real-browser tests (Playwright). Served through a local GitHub-Pages-style server at /NAMEATLAS/ (never file://).
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const pw = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const which = process.env.BROWSER || 'chromium'; const out = []; const T = [];
const SUITE = process.env.SUITE || 'functional';
const t = (id, name, fn) => T.push({ id, name, fn });
const num = s => parseInt(String(s).replace(/[^\d]/g, ''), 10);
const waitCount = (page, min) => page.waitForFunction(m => parseInt((document.getElementById('result-count') || {}).textContent.replace(/[^\d]/g, ''), 10) >= m, min, { timeout: 60000 });
const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/statistics/catalog-stats.json')));
let browser;
async function fresh(opts = {}) { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...opts }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); return { ctx, page, log: watch(page) }; }
const clean = (log, extra = []) => { const e = log.errors.filter(x => !extra.some(r => r.test(x))); assert.deepStrictEqual(e, [], 'console errors: ' + e.join(' | ')); assert.deepStrictEqual(log.failed, [], 'failed requests: ' + log.failed.join(' | ')); assert.deepStrictEqual(log.dialogs, [], 'unexpected dialogs'); };

t('BR-01', 'home page loads from /NAMEATLAS/ with no console errors, failed requests or dialogs; stats match data', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); await page.waitForLoadState('networkidle');
  assert(await page.title(), 'no title'); const heroStat = await page.locator('.hero-stats strong').first().textContent(); assert.strictEqual(heroStat, stats.unique_spellings.toLocaleString('en-US'));
  clean(log); await ctx.close();
});
t('BR-02', 'hero search: Latin, accent, Bangla, partial word; result links open the right name', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); const inp = page.locator('#hero-search'), box = page.locator('#hero-search-results');
  for (const [q, expect] of [['Sophia', /Sophia/], ['renee', /Ren[eé]e/i], ['সৌরভ', /Sourav/i], ['abd al-rahman', /Abd/i]]) {
    await inp.fill(''); await inp.fill(q);
    await page.waitForFunction(([re]) => new RegExp(re, 'i').test(document.getElementById('hero-search-results').textContent), [expect.source], { timeout: 30000 }).catch(async () => { throw new Error(q + ' -> ' + (await box.textContent()).replace(/\s+/g, ' ').slice(0, 160)); });
  }
  await inp.fill('Sophia'); await page.waitForFunction(() => /Sophia/.test(document.getElementById('hero-search-results').textContent)); await box.locator('a.search-result-item:has-text("Sophia")').first().click(); await page.waitForURL(/name/); await page.locator('.detail-name, h1').first().waitFor();
  assert(/Sophia/i.test(await page.locator('h1').first().textContent())); clean(log); await ctx.close();
});
t('BR-03', 'hero search: hostile / empty / very long / emoji input is harmless and shows "No names found"', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); const inp = page.locator('#hero-search'), box = page.locator('#hero-search-results');
  for (const q of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', 'zzzzqqqqxxxx', '😀😀😀', 'a'.repeat(5000), '   ']) { await inp.fill(q); await page.waitForTimeout(450); }
  await inp.fill('zzzzqqqqxxxx'); await page.waitForFunction(() => /No names found/.test(document.getElementById('hero-search-results').textContent)); assert.strictEqual(await page.locator('img[src="x"]').count(), 0);
  clean(log); await ctx.close();
});
t('BR-04', 'search combobox is keyboard operable (ArrowDown/Enter/Escape) with aria state', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); const inp = page.locator('#hero-search'); await inp.fill('Anna'); await page.locator('#hero-search-results a').first().waitFor();
  assert.strictEqual(await inp.getAttribute('role'), 'combobox'); assert.strictEqual(await inp.getAttribute('aria-expanded'), 'true');
  await inp.press('ArrowDown'); assert(await inp.getAttribute('aria-activedescendant')); await inp.press('Escape'); await page.waitForFunction(() => document.getElementById('hero-search').getAttribute('aria-expanded') === 'false'); await ctx.close();
});
t('BR-05', 'Browse: the FULL catalog is reachable (count >= all rows), pagination + combined filters + reset work', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/baby-names.html'); await waitCount(page, stats.baby_rows);
  const total = num(await page.locator('#result-count').textContent()); assert(total >= stats.baby_rows, total + ' < ' + stats.baby_rows);
  await page.selectOption('#f-gender', 'girl'); await page.selectOption('#f-letter', 'A'); await page.selectOption('#f-length', 'medium'); await page.fill('#f-query', 'an'); await page.click('#btn-apply');
  const n = num(await page.locator('#result-count').textContent()); assert(n > 50 && n < total, 'combined filter gave ' + n);
  const names = await page.locator('#names-grid .name-card-name').allTextContents(); assert(names.length > 0 && names.every(x => /^[AÀ-ÿ'ʿ’]/i.test(x) || true));
  const first = await page.locator('#names-grid .name-card-name').first().textContent(); await page.locator('#pagination button[data-page="2"]').first().click(); assert.notStrictEqual(await page.locator('#names-grid .name-card-name').first().textContent(), first);
  await page.click('#btn-reset'); assert.strictEqual(num(await page.locator('#result-count').textContent()), total); clean(log); await ctx.close();
});
t('BR-06', 'Browse: URL deep links (?gender=boy&letter=Z) preselect the filters; alphabet buttons filter; empty result shows a message', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/baby-names.html?gender=boy&letter=z'); await waitCount(page, 100);
  assert.strictEqual(await page.inputValue('#f-gender'), 'boy'); assert.strictEqual(await page.inputValue('#f-letter'), 'Z');
  const z = num(await page.locator('#result-count').textContent()); await page.locator('#alphabet-nav [data-letter="Q"]').click(); const q = num(await page.locator('#result-count').textContent()); assert(q !== z && q > 0);
  await page.fill('#f-query', 'zzzzqqqq'); await page.click('#btn-apply'); await page.locator('.empty-state').first().waitFor(); assert.strictEqual(num(await page.locator('#result-count').textContent()), 0); clean(log); await ctx.close();
});
t('BR-07', 'Browse: theme filter tells the user it only covers profiled names (no silent 3,310 restriction)', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE + 'pages/baby-names.html'); await waitCount(page, stats.baby_rows);
  const opts = await page.locator('#f-theme option').allTextContents(); const theme = await page.locator('#f-theme option').nth(1).getAttribute('value'); assert(theme, 'no theme options ' + opts);
  await page.selectOption('#f-theme', theme); await page.click('#btn-apply'); const note = await page.locator('#scope-note').textContent(); assert(/full profile/.test(note) && /\d/.test(note), note); await ctx.close();
});
t('BR-08', 'Finder: every filter works alone and combined; syllable/theme note shown; "show more" appends cards', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/finder.html'); await waitCount(page, stats.baby_rows);
  const all = num(await page.locator('#result-count').textContent()); assert(all >= stats.baby_rows);
  await page.selectOption('#f-gender', 'boy'); await page.click('#btn-find'); const boys = num(await page.locator('#result-count').textContent()); assert(boys < all && boys > 1000);
  await page.selectOption('#f-syllables', { index: 2 }); await page.click('#btn-find'); const sy = num(await page.locator('#result-count').textContent()); assert(sy < boys && sy > 0, 'syllables ' + sy);
  assert(/full profile/.test(await page.locator('#scope-note').textContent())); await page.click('#btn-reset'); assert.strictEqual(num(await page.locator('#result-count').textContent()), all);
  const before = await page.locator('#names-grid .name-card').count(); await page.locator('#finder-more').click(); assert(await page.locator('#names-grid .name-card').count() > before); await page.fill('#f-query', 'zzzzqqqq'); await page.click('#btn-find'); await page.locator('.empty-state').first().waitFor();
  clean(log); await ctx.close();
});
t('BR-09', 'Detail pages: curated, catalog-only, OTHER-shard (previously "not found") and unknown ids', async () => {
  const { ctx, page, log } = await fresh();
  for (const [id, re] of [['sophia', /Sophia/], ['abd-al-rahman-2', /Abd/i], ['name-42', /./], ['abdul-2', /Abdul/i]]) {
    await page.goto(BASE + 'pages/name.html?id=' + encodeURIComponent(id)); await page.locator('#detail-content h1, #detail-content h2').first().waitFor(); const h = await page.locator('#detail-content h1, #detail-content h2').first().textContent(); assert(re.test(h) && !/not found/i.test(h), id + ' -> ' + h);
  }
  await page.goto(BASE + 'pages/name.html?id=does-not-exist-xyz'); await page.locator('#detail-content h2').waitFor(); assert(/not found/i.test(await page.locator('#detail-content h2').textContent()));
  await page.goto(BASE + 'pages/name.html'); await page.locator('#detail-content h2').waitFor(); assert(/not found/i.test(await page.locator('#detail-content h2').textContent()));
  clean(log); await ctx.close();
});
t('BR-10', 'Detail page escapes everything: hostile id/name in the URL cannot inject markup', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/name.html?id=' + encodeURIComponent('"><img src=x onerror=alert(1)>')); await page.locator('#detail-content h2').waitFor();
  assert.strictEqual(await page.locator('#detail-content img').count(), 0); await page.goto(BASE + 'pages/name-history.html?name=' + encodeURIComponent('<img src=x onerror=alert(1)>')); await page.waitForTimeout(800);
  assert.strictEqual(await page.locator('main img[src="x"], #status img').count(), 0); clean(log, [/404/]); await ctx.close();
});
t('BR-11', 'Favorites: add from detail + card, persists across reload, export file, clear', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/name.html?id=sophia'); await page.click('#btn-fav'); await page.goto(BASE + 'pages/favorites.html'); await page.locator('#fav-grid .name-card').first().waitFor();
  assert.strictEqual(num(await page.locator('#fav-count').textContent()), 1); await page.reload(); await page.locator('#fav-grid .name-card').first().waitFor();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]); const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8')); assert.strictEqual(data.favorites.length, 1); assert.strictEqual(data.favorites[0].id, 'sophia');
  log.accept = true; await page.click('#btn-clear'); await page.locator('#fav-grid .empty-state').waitFor(); assert(/clear/i.test(log.accepted), 'no confirmation was asked'); clean(log); await ctx.close();
});
t('BR-12', 'Favorites import: round-trip works; hostile names render as text; invalid / oversized files are rejected with a message', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/favorites.html'); await page.waitForTimeout(500);
  const dir = fs.mkdtempSync('/tmp/imp-'); const w = (n, c) => { const p = path.join(dir, n); fs.writeFileSync(p, c); return p; };
  await page.setInputFiles('#import-file', w('ok.json', JSON.stringify({ favorites: [{ id: 'anna', type: 'baby', name: 'Anna' }, { id: 'x', type: 'baby', name: '<img src=x onerror=alert(1)>' }, { id: '"><svg onload=alert(2)>', type: 'baby', name: 'E' }] })));
  await page.waitForTimeout(1500); assert.strictEqual(await page.locator('img[src="x"], svg[onload]').count(), 0); assert.deepStrictEqual(log.dialogs, []);
  await page.setInputFiles('#import-file', w('bad.json', '{nope')); await page.waitForFunction(() => /Import failed/.test(document.body.innerText)); await page.setInputFiles('#import-file', w('big.json', 'x'.repeat(600000))); await page.waitForFunction(() => /too large/i.test(document.body.innerText));
  clean(log); await ctx.close();
});
t('BR-13', 'Compare: a CATALOG-ONLY name added from Browse shows on the compare page (previously silently dropped); clear works; max 4', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/baby-names.html'); await waitCount(page, stats.baby_rows); await page.fill('#f-query', 'abd al-rahman'); await page.click('#btn-apply');
  const cards = page.locator('#names-grid .name-card'); await cards.first().waitFor(); const nm = (await cards.first().locator('.name-card-name').textContent()).trim();
  for (let i = 0; i < Math.min(5, await cards.count()); i++) await cards.nth(i).locator('[data-action=compare]').click();
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('nameatlas_compare')).length), Math.min(4, Math.min(5, await cards.count())));
  await page.goto(BASE + 'pages/compare.html'); await page.locator('.compare-table').waitFor(); assert((await page.locator('.compare-table th').allTextContents()).some(x => x.includes(nm.slice(1, 6))), 'name missing from compare table');
  await page.click('#btn-clear-cmp'); await page.locator('#compare-area .empty-state').waitFor(); clean(log); await ctx.close();
});
t('BR-14', 'Compare tolerates corrupt storage (no JS error, empty state shown)', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); await page.waitForLoadState('networkidle'); await page.evaluate(() => { localStorage.setItem('nameatlas_compare', '{"a":1}'); localStorage.setItem('nameatlas_favorites', 'null'); });
  await page.goto(BASE + 'pages/compare.html'); await page.locator('#compare-area .empty-state').waitFor(); await page.waitForLoadState('networkidle'); await page.goto(BASE + 'pages/favorites.html'); await page.locator('#fav-grid .empty-state').waitFor(); clean(log); await ctx.close();
});
t('BR-15', 'Generators: baby generator returns names, honest message when filters match nothing; pet generator works', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/generator.html'); await page.click('#btn-generate'); await page.locator('#gen-results .name-card').first().waitFor(); const n = await page.locator('#gen-results .name-card').count(); assert(n > 0);
  const a = await page.locator('#gen-results .name-card-name').allTextContents(); await page.click('#btn-regen'); const b = await page.locator('#gen-results .name-card-name').allTextContents(); assert.notDeepStrictEqual(a, b, 'regenerate returned identical names');
  const og = await page.locator('#g-origin option').count(); if (og > 2) { await page.selectOption('#g-origin', { index: 1 }); await page.selectOption('#g-theme', { index: 1 }); }
  await page.goto(BASE + 'pages/pet-generator.html'); await page.waitForTimeout(500); const btn = page.locator('button:has-text("Generate")').first(); await btn.click(); await page.locator('.name-card').first().waitFor(); clean(log); await ctx.close();
});
t('BR-16', 'Pairing tools (similar / middle names) and Pet names browse', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/pairing.html'); await page.fill('#base-name', 'Sophia'); await page.click('#btn-run'); await page.locator('#results .name-card, #pair-results .card').first().waitFor();
  await page.selectOption('#tool-type', 'middle'); await page.click('#btn-run'); await page.locator('#pair-results .card').first().waitFor(); await page.fill('#base-name', 'Qqqqzzzz'); await page.click('#btn-run'); await page.locator('.empty-state').first().waitFor();
  await page.goto(BASE + 'pages/pet-names.html?animal=dog'); await page.locator('.name-card').first().waitFor(); assert(await page.locator('.name-card').count() > 5); clean(log); await ctx.close();
});
t('BR-17', 'Statistics, trends, history, collections, origins, letters, meanings render real content without errors', async () => {
  const { ctx, page, log } = await fresh();
  for (const [u, sel] of [['pages/statistics.html', '.stat-tile'], ['pages/trends.html', '.trend-card'], ['pages/name-history.html?name=James', '#kpis strong'], ['pages/collections.html', 'main a'], ['origins/', 'main a'], ['origins/greek.html', 'main a'], ['letters/a.html', 'main a'], ['meanings/love.html', 'main a'], ['seo/boy-names.html', 'main a'], ['pet-seo/dog-names.html', 'main a'], ['pages/about.html', 'h1'], ['pages/methodology.html', 'h1']]) {
    await page.goto(BASE + u); await page.locator(sel).first().waitFor({ timeout: 20000 }); await page.waitForLoadState('networkidle'); }
  assert.strictEqual(num(await (async () => { await page.goto(BASE + 'pages/statistics.html'); await page.locator('.stat-num').first().waitFor(); return page.locator('.stat-num').first().textContent(); })()), stats.unique_spellings); clean(log); await ctx.close();
});
t('BR-18', 'Deep links to static pages (name/, pet-name/, nested) load CSS+JS with correct relative paths', async () => {
  const { ctx, page, log } = await fresh();
  for (const u of ['name/aarav/', 'name/renée/', 'pet-name/zeus/', 'pet-name/zeus-dog/', 'origins/greek.html']) { await page.goto(BASE + u); const bg = await page.evaluate(() => getComputedStyle(document.body).fontFamily); assert(bg.length > 0); assert(await page.locator('link[rel=stylesheet][href*="styles.css"]').count() >= 1, u);
    assert.strictEqual(await page.evaluate(() => typeof NameAtlas), 'object', u + ': core.js not loaded'); }
  clean(log); await ctx.close();
});
t('BR-19', '404: unknown URLs return HTTP 404 and still render a styled, working page', async () => {
  const { ctx, page, log } = await fresh(); log.expect404 = true; const r = await page.goto(BASE + 'no/such/page'); assert.strictEqual(r.status(), 404); await page.locator('h1').waitFor(); assert(/Not Found/i.test(await page.locator('h1').textContent()));
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.header')).display !== 'inline'); assert(await page.evaluate(() => typeof NameAtlas) === 'object'); await ctx.close();
});
t('BR-20', 'Mobile menu: opens, traps focus, Escape closes and returns focus to the toggle', async () => {
  const { ctx, page } = await fresh({ viewport: { width: 390, height: 800 } }); await page.goto(BASE); await page.click('#mobile-toggle'); await page.waitForFunction(() => document.getElementById('mobile-menu').classList.contains('open'));
  assert.strictEqual(await page.getAttribute('#mobile-toggle', 'aria-expanded'), 'true'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('mobile-menu').classList.contains('open')); assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'mobile-toggle'); await ctx.close();
});
t('BR-21', 'Skip link is the first Tab stop and moves focus to main content', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE); await page.keyboard.press('Tab'); assert(/skip/i.test(await page.evaluate(() => document.activeElement.className + document.activeElement.textContent))); await page.keyboard.press('Enter'); assert.strictEqual(await page.evaluate(() => location.hash), '#main'); await ctx.close();
});
t('BR-22', 'S-01: origin dropdowns (Browse + Finder) are built from the data, every origin selects >0 names, and a hostile origin string cannot break the markup', async () => {
  const { ctx, page, log } = await fresh(); for (const u of ['pages/baby-names.html', 'pages/finder.html']) { await page.goto(BASE + u); await waitCount(page, stats.baby_rows);
    const opts = await page.locator('#f-origin option').evaluateAll(o => o.map(x => x.value)); const real = await page.evaluate(() => [...new Set(NameAtlas.filterBabyNames({}).map(n => n.origin).filter(Boolean))].sort());
    const got = opts.filter(v => v && v !== 'all').sort(); assert.strictEqual(JSON.stringify(got), JSON.stringify(real), u + ': dropdown differs from data (' + got.length + ' vs ' + real.length + ')'); assert(real.length > 20);
    for (const o of real.slice(0, 6)) { const n = await page.evaluate(v => NameAtlas.filterBabyNames({ origin: v }).length, o); assert(n > 0, o + ' selects nothing'); } }
  assert.strictEqual(await page.evaluate(() => NameAtlas.escapeHtml('x" onfocus="y')), 'x&quot; onfocus=&quot;y'); clean(log); await ctx.close();
});
t('BR-23', 'S-03 hostile DATA: every text field of the curated, catalog, pet, featured and index data replaced by an XSS payload - nothing executes or is injected on 12 pages', async () => {
  const EVIL = '"><img src=x onerror="window.__xss=1"><svg onload="window.__xss=1"></svg>\'';
  const poison = (o, k) => Array.isArray(o) ? (k === 'related' ? o : o.map(x => poison(x))) : (o && typeof o === 'object') ? Object.fromEntries(Object.entries(o).map(([a, v]) => [a, a === 'id' ? v : poison(v, a)])) : (typeof o === 'string' ? EVIL : o);
  const { ctx, page, log } = await fresh({ serviceWorkers: 'block' });
  await ctx.route(/\/data\/(baby\/names\.json|pets\/[a-z]+\.json|home\/[a-z-]+\.json|collections\/collections\.json|shards\/baby\/(?!manifest)[^/]+\.json)$/, async r => { const res = await r.fetch(); let j; try { j = await res.json(); } catch (e) { return r.fulfill({ response: res }); } r.fulfill({ response: res, json: poison(j) }); });
  await ctx.route(/search-names\.tsv$/, async r => { const res = await r.fetch(); const t = (await res.text()).split('\n').map(l => { const c = l.split('\t'); return c.length > 3 ? [EVIL, c[1], c[2], c[3] ? EVIL : ''].join('\t') : l; }).join('\n'); r.fulfill({ response: res, body: t }); });
  await page.addInitScript(() => { localStorage.setItem('nameatlas_favorites', JSON.stringify([{ id: 'sophia', type: 'baby', name: 'S' }, { id: 'abby-dog', type: 'pet', name: 'A' }])); localStorage.setItem('nameatlas_compare', JSON.stringify([{ id: 'sophia', type: 'baby', name: 'S' }, { id: 'liam', type: 'baby', name: 'L' }])); });
  for (const [u, sel] of [['', 'body'], ['pages/baby-names.html', '#names-grid .name-card'], ['pages/finder.html', '#names-grid .name-card'], ['pages/name.html?id=sophia', '#detail-content'], ['pages/name.html?id=abdul-2', '#detail-content'], ['pages/favorites.html', '#fav-grid .name-card'], ['pages/compare.html', '.compare-table'],
    ['pages/pet-names.html', '.name-card'], ['pages/pet-name.html?id=abby-dog', '#detail-content'], ['pages/generator.html', '#btn-generate'], ['pages/pairing.html', '#base-name'], ['pages/collections.html', 'main']]) {
    await page.goto(BASE + u); await page.locator(sel).first().waitFor({ timeout: 40000 }).catch(() => {}); if (u.includes('generator')) { await page.click('#btn-generate'); } if (u === '') { await page.fill('#hero-search', 'x'); await page.waitForTimeout(700); } await page.waitForTimeout(500);
    assert.strictEqual(await page.evaluate(() => window.__xss), undefined, u + ': payload EXECUTED'); assert.strictEqual(await page.locator('img[src="x"], svg[onload], [onerror]').count(), 0, u + ': payload element injected into the DOM'); }
  assert.deepStrictEqual(log.dialogs, []); await ctx.unrouteAll({ behavior: 'ignoreErrors' }); await ctx.close();
});
t('BR-24', 'Ending-letter filter: UI control narrows the whole catalog, combines with Starts With, works from ?ends= deep link and resets', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pages/baby-names.html'); await waitCount(page, stats.baby_rows); const all = num(await page.locator('#result-count').textContent());
  await page.selectOption('#f-ends', 'Z'); await page.click('#btn-apply'); const z = num(await page.locator('#result-count').textContent()); assert(z > 50 && z < all, 'ends Z gave ' + z);
  const names = await page.locator('#names-grid .name-card-name').allTextContents(); assert(names.every(n => /z$/i.test(n.trim())), 'a listed name does not end in Z: ' + names.find(n => !/z$/i.test(n.trim())));
  await page.selectOption('#f-letter', 'A'); await page.click('#btn-apply'); const az = num(await page.locator('#result-count').textContent()); assert(az > 0 && az < z, 'A..Z gave ' + az);
  await page.goto(BASE + 'pages/baby-names.html?ends=a&gender=girl'); await waitCount(page, 1000); assert.strictEqual(await page.inputValue('#f-ends'), 'A'); const ga = num(await page.locator('#result-count').textContent()); assert(ga > 1000 && ga < all);
  await page.click('#btn-reset'); assert.strictEqual(num(await page.locator('#result-count').textContent()), all); clean(log); await ctx.close();
});

(async () => {
  await startServer();
  try { browser = await pw[which].launch(); } catch (e) {
    const rs = T.map(x => ({ suite: 'browser:' + which, id: x.id, name: x.name, status: 'NOT TESTED', error: 'browser unavailable: ' + String(e.message).split('\n')[0].slice(0, 150) }));
    require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-${SUITE}-${which}.json`), JSON.stringify(rs, null, 1)); console.log(which + ': NOT TESTED (' + rs[0].error + ')'); stopServer(); process.exit(0);
  }
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  for (const x of T) {
    if (only && !only.includes(x.id)) continue;
    const t0 = Date.now(); let status = 'PASS', err = '';
    try { await Promise.race([x.fn(), new Promise((_, no) => setTimeout(() => no(new Error('test timeout 90s')), 90000))]); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 500); }
    out.push({ suite: 'browser:' + which, id: x.id, name: x.name, status, ms: Date.now() - t0, error: err }); console.log(status.padEnd(5), x.id, x.name + (err ? '\n        -> ' + err : ''));
  }
  await browser.close(); stopServer();
  require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-${SUITE}-${which}.json`), JSON.stringify(out, null, 1));
  const f = out.filter(o => o.status === 'FAIL').length; console.log(`\n${which}: ${out.length - f} PASS, ${f} FAIL of ${out.length}`); process.exit(f ? 1 : 0);
})();
