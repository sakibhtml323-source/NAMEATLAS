// v1.4.0 real-browser tests (Playwright). Served through the local GitHub-Pages-style server at /NAMEATLAS/, never file://.
const pw = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const which = process.env.BROWSER || 'chromium'; const out = []; const T = [];
const t = (id, name, fn) => T.push({ id, name, fn });
let browser;
async function fresh(opts = {}) { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); return { ctx, page, log: watch(page) }; }
const clean = (log) => { assert.deepStrictEqual(log.errors, [], 'console errors: ' + log.errors.join(' | ')); assert.deepStrictEqual(log.failed, [], 'failed requests: ' + log.failed.join(' | ')); assert.deepStrictEqual(log.dialogs, [], 'dialogs: ' + log.dialogs.join(' | ')); };
const boxText = page => page.locator('#hero-search-results').textContent().then(s => s.replace(/\s+/g, ' ').trim());

t('V14-B01', 'hero search: a misspelled name shows "Did you mean" and the suggestion opens the static name page', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE);
  await page.locator('#hero-search').fill('Aaorm');
  await page.waitForFunction(() => /Did you mean/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 });
  const link = page.locator('#hero-search-results a.search-result-item:has-text("Aaron")').first(); assert(await link.count(), 'Aaron not suggested: ' + await boxText(page));
  await link.click(); await page.waitForURL(/\/name\/aaron\/$/); assert(/Aaron/.test(await page.locator('main h1').first().textContent())); clean(log); await ctx.close();
});
t('V14-B02', 'hero search: a hopeless query shows honest "No names found" plus browse links; ArrowDown + Enter follows a link', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE);
  await page.locator('#hero-search').fill('qzxwvv'); await page.waitForFunction(() => /No names found/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 });
  const txt = await boxText(page); assert(/Browse all baby names/.test(txt) && /Browse names by origin/.test(txt), txt);
  await page.locator('#hero-search').press('ArrowDown'); assert.strictEqual(await page.locator('#hero-search').getAttribute('aria-expanded'), 'true');
  await page.locator('#hero-search').press('Enter'); await page.waitForURL(/pages\/baby-names\.html$/); clean(log); await ctx.close();
});
t('V14-B03', 'recent searches: shown on focus of an empty box, rendered as text (a hostile stored value cannot run), clearable, only on this device', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE);
  await page.locator('#hero-search').fill('Sophia'); await page.waitForFunction(() => /Sophia/.test(document.getElementById('hero-search-results').textContent), null, { timeout: 40000 });
  await page.locator('#hero-search-results a.search-result-item:has-text("Sophia")').first().click(); await page.waitForURL(/name/);
  await page.goto(BASE); await page.locator('#hero-search').focus(); await page.waitForFunction(() => /Recent searches/.test(document.getElementById('hero-search-results').textContent)); assert(/Sophia/.test(await boxText(page)));
  const evil = '<img src=x onerror=window.__pwned=1>';
  await page.evaluate(v => localStorage.setItem('nameatlas_recent', JSON.stringify([v, 'Mia'])), evil); await page.reload(); await page.locator('#hero-search').focus();
  await page.waitForFunction(() => /Recent searches/.test(document.getElementById('hero-search-results').textContent)); await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => window.__pwned), undefined, 'stored value executed'); assert(await page.locator('#hero-search-results img').count() === 0, 'stored value became an element'); assert((await boxText(page)).includes('<img src=x'), 'stored text not shown as text');
  await page.locator('[data-na-clear-recent]').click(); assert.strictEqual(await page.evaluate(() => localStorage.getItem('nameatlas_recent')), null); clean(log); await ctx.close();
});
t('V14-B04', 'WebSite SearchAction target (pages/baby-names.html?q=...) really searches; the unfiltered browse page keeps its static, crawlable title', async () => {
  const { ctx, page, log } = await fresh(); const sa = JSON.parse(await page.goto(BASE).then(() => page.evaluate(() => JSON.stringify([...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(s => { const d = JSON.parse(s.textContent); return d['@graph'] || [d]; }).find(n => n['@type'] === 'WebSite')))));
  const tpl = sa.potentialAction.target.urlTemplate; assert(tpl.includes('{search_term_string}'), tpl);
  await page.goto(tpl.replace('https://example.com/NAMEATLAS/', BASE).replace(/^https?:\/\/[^/]+\/NAMEATLAS\//, BASE).replace('{search_term_string}', 'aaron'));
  await page.waitForFunction(() => /aaron/i.test((document.getElementById('names-grid') || {}).textContent || ''), null, { timeout: 40000 });
  await page.goto(BASE + 'pages/baby-names.html'); await page.waitForSelector('#names-grid .name-card'); const title = await page.title(); assert(/^Baby Names — Browse by Gender/.test(title), 'title rewritten to: ' + title); clean(log); await ctx.close();
});
t('V14-B05', 'static name page: visible Q&A matches the FAQPage JSON-LD; Popularity History button opens the history page for that name', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'name/aaron/');
  const faq = await page.evaluate(() => { const d = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).find(x => x['@type'] === 'FAQPage'); return d.mainEntity.map(q => [q.name, q.acceptedAnswer.text]); });
  const body = await page.locator('main').innerText(); assert(faq.length >= 4); for (const [q, a] of faq) { assert(body.includes(q), 'question not visible: ' + q); assert(body.includes(a), 'answer not visible: ' + a); }
  await page.locator('a:has-text("Popularity History")').click(); await page.waitForURL(/name-history\.html\?name=Aaron/); await page.waitForFunction(() => /Aaron/.test(document.body.textContent)); clean(log); await ctx.close();
});
t('V14-B06', 'landing page: quick answer visible, ItemList counts equal the cards, every card opens a static name page (no dynamic redirect)', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'origins/hebrew.html');
  assert(/Quick answer:\s+NameAtlas (lists|has) \d+ curated baby names/.test(await page.locator('[data-na="quick"]').textContent()));
  const shown = await page.locator('.name-card-name').count(); const total = parseInt((await page.locator('.results-count strong').textContent()), 10); const coll = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).find(x => x['@type'] === 'CollectionPage')); assert.strictEqual(coll.mainEntity.numberOfItems, total);
  if (shown < total) { const more = page.locator('[data-na="more"] a'); assert(await more.count(), 'page shows ' + shown + ' of ' + total + ' names but has no "see all" link'); assert(new RegExp('Showing the first ' + shown + ' of ' + total + ' curated names').test(await page.locator('[data-na="more"]').textContent())); }
  const href = await page.locator('.name-card-name').first().getAttribute('href'); assert(/^\.\.\/name\/[^/]+\/$/.test(href), href);
  await page.locator('.name-card-name').first().click(); await page.waitForURL(/\/NAMEATLAS\/name\/[^/]+\/$/); assert(await page.locator('main h1').count()); clean(log); await ctx.close();
});
t('V14-B06b', 'landing page that shows only part of its list: the "See all" link opens the filtered browse page, which lists at least the stated number of names', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'origins/hebrew.html'); const total = parseInt(await page.locator('.results-count strong').textContent(), 10);
  await page.locator('[data-na="more"] a').click(); await page.waitForURL(/pages\/baby-names\.html\?origin=Hebrew/); await page.waitForFunction(t => parseInt((document.getElementById('result-count') || {}).textContent.replace(/[^\d]/g, ''), 10) >= t, total, { timeout: 40000 });
  clean(log); await ctx.close();
});
t('V14-B07', 'home FAQ is visible, answers show the real counts, and nothing overflows horizontally at 320px and 390px', async () => {
  for (const w of [320, 390]) {
    const { ctx, page, log } = await fresh({ viewport: { width: w, height: 800 } }); await page.goto(BASE); await page.waitForLoadState('networkidle');
    const faq = page.locator('[data-na="faq"]'); await faq.scrollIntoViewIfNeeded(); assert(await faq.locator('h3').count() >= 5); assert(/181,032 given-name spellings/.test(await faq.innerText()));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'horizontal overflow at ' + w); clean(log); await ctx.close();
  }
});
t('V14-B08', 'machine-readable files are served with the right type and parse: llms.txt, llms-full.txt, robots.txt, sitemap index + sitemaps; citation page loads', async () => {
  const { ctx, page, log } = await fresh();
  for (const [f, re] of [['llms.txt', /^# NameAtlas/], ['llms-full.txt', /^# NameAtlas/], ['robots.txt', /User-agent: GPTBot/]]) {
    const r = await page.request.get(BASE + f); assert.strictEqual(r.status(), 200, f); assert(/text\/plain/.test(r.headers()['content-type'] || ''), f + ' type ' + r.headers()['content-type']); assert(re.test(await r.text()), f + ' content');
  }
  const idx = await (await page.request.get(BASE + 'sitemap.xml')).text(); const locs = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]); assert.strictEqual(locs.length, 3);
  const ok = await page.evaluate(async xmls => xmls.every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')), [idx, ...await Promise.all(locs.map(async u => (await page.request.get(BASE + u.replace(/^https?:\/\/[^/]+\/NAMEATLAS\//, ''))).text()))]); assert(ok, 'sitemap XML not well-formed');
  await page.goto(BASE + 'pages/ai-and-citation.html'); assert(/Data & Citation Guide/.test(await page.locator('main h1').textContent())); clean(log); await ctx.close();
});
t('V14-B09', 'every JSON-LD block on a sample of 40 indexable pages parses in the browser', async () => {
  const { ctx, page, log } = await fresh(); const pages = ['', 'pages/about.html', 'pages/statistics.html', 'pages/methodology.html', 'pages/ai-and-citation.html', 'origins/index.html', 'meanings/faith.html', 'letters/a.html', 'seo/boy-names.html', 'pet-seo/dog-names.html', 'pet-name/apollo/', ...fs.readdirSync(path.join(ROOT, 'name')).filter((_, i) => i % 20 === 0).slice(0, 29).map(s => 'name/' + s + '/')];
  for (const p of pages) { await page.goto(BASE + p); const bad = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].filter(s => { try { JSON.parse(s.textContent); return false; } catch (e) { return true; } }).length); assert.strictEqual(bad, 0, p); }
  clean(log); await ctx.close();
});

(async () => {
  await startServer();
  try { browser = await pw[which].launch(); } catch (e) {
    const rs = T.map(x => ({ suite: 'browser:' + which, id: x.id, name: x.name, status: 'NOT TESTED', error: 'browser unavailable: ' + String(e.message).split('\n')[0].slice(0, 150) }));
    require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v140-${which}.json`), JSON.stringify(rs, null, 1)); console.log(which + ': NOT TESTED (' + rs[0].error + ')'); stopServer(); process.exit(0);
  }
  for (const x of T) {
    const t0 = Date.now(); let status = 'PASS', err = '';
    try { await Promise.race([x.fn(), new Promise((_, no) => setTimeout(() => no(new Error('test timeout 90s')), 90000))]); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 500); }
    out.push({ suite: 'browser:' + which, id: x.id, name: x.name, status, ms: Date.now() - t0, error: err }); console.log(status.padEnd(5), x.id, x.name + (err ? '\n        -> ' + err : ''));
  }
  await browser.close(); stopServer();
  fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v140-${which}.json`), JSON.stringify(out, null, 1));
  const f = out.filter(o => o.status === 'FAIL').length; console.log(`\n${which} v1.4.0: ${out.length - f} PASS, ${f} FAIL of ${out.length}`); process.exit(f ? 1 : 0);
})();
