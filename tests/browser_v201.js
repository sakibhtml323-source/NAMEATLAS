// v2.0.1 real-browser tests for the code-review fixes: pet record links/pages, stub repair, alias ids, accented baby ids, fuzzy swap search, offline home, axe on the repaired pages.
const pw = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const which = process.env.BROWSER || 'chromium'; const out = []; const T = [];
const t = (id, name, fn) => T.push({ id, name, fn });
let browser;
async function fresh(opts = {}) { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts }); const page = await ctx.newPage(); page.setDefaultTimeout(30000); return { ctx, page, log: watch(page) }; }
const clean = (log) => { assert.deepStrictEqual(log.errors, [], 'console errors: ' + log.errors.join(' | ')); assert.deepStrictEqual(log.failed, [], 'failed requests: ' + log.failed.join(' | ')); assert.deepStrictEqual(log.dialogs, [], 'dialogs: ' + log.dialogs.join(' | ')); };
const detail = (page, label) => page.locator('.detail-item', { has: page.locator('label', { hasText: new RegExp('^' + label + '$') }) }).locator('span').first().textContent();
const constId = page => page.evaluate(() => (document.documentElement.innerHTML.match(/const id="([^"]*)",type="(pet|baby)"/) || [])[1]);
const favIds = page => page.evaluate(() => NameAtlas.getFavorites().map(f => f.type + ':' + f.id));

t('V201-L01', 'review B-02: a search hit for a name listed for two animals (Luna) opens the name page, which lists BOTH animals with a working link to the other animal\'s own page that shows that animal', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE); await page.locator('#hero-search').fill('Luna');
  const hit = page.locator('#hero-search-results a.search-result-item', { hasText: /dog, cat|cat, dog/ }).first(); await hit.waitFor({ timeout: 40000 });
  assert(/\/pet-name\/luna\/$/.test(await hit.getAttribute('href')), await hit.getAttribute('href')); await hit.click(); await page.waitForURL(/\/pet-name\/luna\/$/);
  const listed = page.locator('p[data-animals]'); const txt = await listed.textContent(); assert(/cat/.test(txt) && /dog/.test(txt), txt);
  const own = await detail(page, 'Animal'), link = listed.locator('a'); assert.strictEqual(await link.count(), 1, 'exactly one other animal is linked'); const other = (await link.textContent()).trim();
  assert.notStrictEqual(own.toLowerCase(), other.toLowerCase(), 'this page and the link must be different animals'); await link.click(); await page.waitForURL(/\/pet-name\/luna-[a-z-]+\/$/);
  assert.strictEqual((await detail(page, 'Animal')).toLowerCase(), other.toLowerCase()); clean(log); await ctx.close();
});
t('V201-L02', 'review B-02: on the pet list, every Luna card (dog and cat) leads to the page that shows THAT animal; 8 more multi-animal names checked through petUrl', async () => {
  const { ctx, page, log } = await fresh();
  for (const animal of ['dog', 'cat']) {
    await page.goto(BASE + 'pages/pet-names.html?animal=' + animal); await page.locator('#f-query').fill('Luna'); await page.locator('#btn-apply').click(); const card = page.locator('#names-grid article.name-card', { hasText: 'Luna' }).first(); await card.waitFor();
    const href = await card.locator('a.name-card-name').getAttribute('href'); await page.goto(new URL(href, page.url()).href);
    assert.strictEqual((await detail(page, 'Animal')).toLowerCase(), animal, animal + ' card -> ' + href);
  }
  await page.goto(BASE); await page.evaluate(() => NameAtlas.loadAllData());
  const bad = await page.evaluate(async () => { const out = []; for (const r of NameAtlas.getAllPetNames().filter(r => /^(apollo|ash|bella|blue|coco|buddy|champ|blaze)/.test(r.id))) { const u = NameAtlas.petUrl(r); const h = await (await fetch(u)).text(); const m = h.match(/const id="([^"]*)",type="pet"/); const an = (h.match(/<label>Animal<\/label><span>([^<]*)/) || [])[1]; if (!m || m[1] !== r.id || (an || '').toLowerCase().replace(' ', '-') !== r.animal) out.push(r.id + ' -> ' + u + ' shows ' + (m && m[1]) + '/' + an); } return out; });
  assert.deepStrictEqual(bad, [], bad.join(' | ')); clean(log); await ctx.close();
});
t('V201-L03', 'review B-01/B-03: a page that used to be a stub (Apache) now has working action buttons and saves its OWN id, which the favourites page resolves back to Apache', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pet-name/apache/'); assert.strictEqual(await constId(page), 'apache-horse', 'must be the id of ITS record (the stub used to save "apollo")'); assert(/Apache/.test(await page.locator('h1').first().textContent()));
  await page.locator('#btn-fav').click(); assert.deepStrictEqual(await favIds(page), ['pet:apache-horse']); await page.locator('#btn-cmp').click(); assert(await page.evaluate(() => NameAtlas.getCompareList().some(c => c.id === 'apache-horse')));
  await page.goto(BASE + 'pages/favorites.html'); await page.waitForSelector('article.name-card'); assert(/Apache/.test(await page.locator('article.name-card').first().textContent())); clean(log); await ctx.close();
});
t('V201-L04', 'old alias URL (bailey-dog) used to save the non-existent id "bailey-dog"; it now saves the real record id "bailey" and the favourites page shows Bailey', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE + 'pet-name/bailey-dog/'); assert.strictEqual(await constId(page), 'bailey'); await page.locator('#btn-fav').click(); assert.deepStrictEqual(await favIds(page), ['pet:bailey']);
  await page.goto(BASE + 'pages/favorites.html'); await page.waitForSelector('article.name-card'); assert(/Bailey/.test(await page.locator('article.name-card').first().textContent())); clean(log); await ctx.close();
});
t('V201-B01', 'review B-04 (checked, not a bug): on /name/renée/ the saved id is exactly "renée" and the favourites page resolves it; the same for the other three accented pages', async () => {
  const { ctx, page, log } = await fresh();
  for (const slug of ['ren%C3%A9e', 'cl%C3%A9mence', 'oc%C3%A9ane', 'sol%C3%A8ne']) { await page.goto(BASE + 'name/' + slug + '/'); const id = decodeURIComponent(slug); await page.locator('#btn-fav').click(); /* the RUNTIME value saved by the page, not the spelling of the source text */ assert(((await favIds(page)).includes('baby:' + id)), id); }
  await page.goto(BASE + 'pages/favorites.html'); await page.waitForFunction(() => document.querySelectorAll('article.name-card').length === 4); const txt = await page.locator('main').textContent(); for (const n of ['Renée', 'Clémence', 'Océane', 'Solène']) assert(txt.includes(n), n); clean(log); await ctx.close();
});
t('V201-S01', 'review S-01: typing Jonh or Sophai in the header search (two neighbouring letters swapped) offers John / Sophia', async () => {
  const { ctx, page, log } = await fresh(); await page.goto(BASE);
  /* since v2.0.1 ONE swapped pair (Aaorn) is found directly; two mistakes (Aaorm) still go through "Did you mean" (V14-B01) */
  for (const [q, want] of [['Jonh', 'John'], ['Sophai', 'Sophia'], ['Aaorn', 'Aaron']]) { await page.locator('#hero-search').fill(q); await page.waitForFunction(w => [...document.querySelectorAll('#hero-search-results a.search-result-item')].some(a => a.textContent.includes(w)), want, { timeout: 40000 }); }
  clean(log); await ctx.close();
});
t('V201-O01', 'review N-05: after the service worker installed from ANOTHER page, going offline and opening the home page still works (with the offline notice)', async () => {
  const { ctx, page } = await fresh(); await page.goto(BASE + 'pages/about.html'); await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(async () => { await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller); });
  await page.waitForTimeout(1500); await ctx.setOffline(true); await page.goto(BASE); assert(/Global/.test(await page.locator('h1').first().textContent()), 'home page not served offline'); await page.waitForSelector('#na-offline'); await ctx.setOffline(false); await ctx.close();
});
const AXE = process.env.AXE_PATH || require('path').join(__dirname, '..', 'node_modules', 'axe-core', 'axe.min.js');
t('V201-A01', 'axe-core (WCAG 2.x A/AA + 2.2 AA) on the repaired and new pet pages (multi-animal page with the new links, ex-stub, alias, generated variant), phone and desktop', async () => {
  assert(fs.existsSync(AXE), 'axe-core not found at ' + AXE);
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const { ctx, page } = await fresh({ viewport: { width: w, height: h }, bypassCSP: true });
    for (const p of ['pet-name/luna/', 'pet-name/apache/', 'pet-name/bailey-dog/', 'pet-name/champ-horse/']) {
      await page.goto(BASE + p); await page.addScriptTag({ path: AXE }); const r = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
      const v = r.violations.map(x => x.id + '[' + x.impact + '] ' + (x.nodes[0] && x.nodes[0].target.join(' '))); assert.deepStrictEqual(v, [], p + ' @' + w + ': ' + v.join(' | '));
    }
    await ctx.close();
  }
});

// ==== RUNNER ====
(async () => {
  await startServer();
  try { browser = await pw[which].launch(); } catch (e) {
    const rs = T.map(x => ({ suite: 'browser:' + which, id: x.id, name: x.name, status: 'NOT TESTED', error: 'browser unavailable: ' + String(e.message).split('\n')[0].slice(0, 150) }));
    fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v201-${which}.json`), JSON.stringify(rs, null, 1)); console.log(which + ': NOT TESTED (' + rs[0].error + ')'); stopServer(); process.exit(0);
  }
  for (const x of T) {
    const t0 = Date.now(); let status = 'PASS', err = '';
    try { await Promise.race([x.fn(), new Promise((_, no) => setTimeout(() => no(new Error('test timeout 90s')), 90000))]); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 600); }
    out.push({ suite: 'browser:' + which, id: x.id, name: x.name, status, ms: Date.now() - t0, error: err }); console.log(status.padEnd(5), x.id, x.name + (err ? '\n        -> ' + err : ''));
  }
  await browser.close(); stopServer();
  fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); require('./browser_lib').writeReport(path.join(ROOT, `tests/out/browser-v201-${which}.json`), JSON.stringify(out, null, 1));
  const f = out.filter(o => o.status === 'FAIL').length; console.log(`\n${which} v2.0.1: ${out.length - f} PASS, ${f} FAIL of ${out.length}`); process.exit(f ? 1 : 0);
})();
