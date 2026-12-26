// Runs the key bug scenarios against ANY project root (NA_ROOT=...). On v1.3.2 these demonstrate the defects; on v1.3.3 they must all pass.
const pw = require('playwright'), fs = require('fs'), path = require('path');
const { startServer, stopServer, BASE } = require('./browser_lib');
const results = [];
const rec = (id, what, ok, note = '') => { results.push({ suite: 'regress', id, name: what, status: ok ? 'PASS' : 'FAIL', error: ok ? '' : note, note }); console.log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + what + (note ? '  [' + note + ']' : '')); };
(async () => {
  await startServer(); const browser = await pw.chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage(); page.setDefaultTimeout(30000);
  // B-01 detail page for a name stored in the OTHER shard
  await page.goto(BASE + 'pages/name.html?id=abd-al-rahman-2'); await page.waitForTimeout(2500); const h = (await page.locator('#detail-content').textContent()).replace(/\s+/g, ' ').slice(0, 60);
  rec('B-01', "detail page for catalog name 'abd-al-rahman-2' resolves", !/not found/i.test(h), h);
  // compare of a catalog-only name
  await page.goto(BASE + 'pages/baby-names.html'); await page.waitForFunction(() => parseInt(document.getElementById('result-count').textContent.replace(/\D/g, ''), 10) > 100000, null, { timeout: 60000 });
  await page.fill('#f-query', 'abd al-rahman'); await page.click('#btn-apply'); const first = page.locator('#names-grid .name-card').first(); await first.waitFor(); const nm = (await first.locator('.name-card-name').textContent()).trim(); await first.locator('[data-action=compare]').click();
  await page.goto(BASE + 'pages/compare.html'); await page.waitForTimeout(1500); const ths = (await page.locator('.compare-table th').allTextContents()).join('|'); rec('B-01', 'catalog-only name appears on the compare page', ths.includes(nm.slice(1, 6)), ths.slice(0, 60) || 'empty/no table');
  // XSS: escapeHtml and quotes
  const q = await page.evaluate(() => NameAtlas.escapeHtml('a"b\'c')); rec('S-03', 'escapeHtml escapes quotes (attribute-safe)', q === 'a&quot;b&#39;c', q);
  // pet data mutation
  await page.goto(BASE + 'pages/pet-names.html'); await page.waitForTimeout(800); const mut = await page.evaluate(() => { const b = NameAtlas.getPetNamesByAnimal('dog').map(n => n.id).join(); for (let i = 0; i < 10; i++) NameAtlas.generatePetNames({ animal: 'dog', count: 5 }); return b !== NameAtlas.getPetNamesByAnimal('dog').map(n => n.id).join(); }); rec('S-10', 'generatePetNames does not reorder shared pet data', !mut, mut ? 'dogNames was reordered in place' : '');
  // generator honesty
  const g = await page.evaluate(async () => { await NameAtlas.loadAllData(); return NameAtlas.generateBabyNames({ gender: 'boy', origin: 'Atlantean' }).length; }); rec('S-10', 'generator returns nothing when no name matches (not unrelated names)', g === 0, g + ' unrelated names returned');
  // concurrent data loading: duplicate requests
  const reqs = []; const p2 = await ctx.newPage(); p2.on('request', r => { if (/data\/baby\/names\.json$/.test(r.url())) reqs.push(1); }); await p2.goto(BASE + 'pages/pairing.html'); await p2.evaluate(() => Promise.all([NameAtlas.loadAllData(), NameAtlas.loadAllData(), NameAtlas.loadAllData()])); await p2.waitForTimeout(500);
  rec('B-03', 'concurrent loadAllData issues one request per file', reqs.length === 1, reqs.length + ' requests for names.json');
  // service worker: precached offline page survives cache pressure
  await page.goto(BASE); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(500);
  const slugs = fs.readdirSync(path.join(process.env.NA_ROOT || path.resolve(__dirname, '..'), 'pet-name')).slice(0, 220); await page.evaluate(async s => { for (const x of s) await fetch('pet-name/' + x + '/index.html'); }, slugs); await page.waitForTimeout(1500);
  const off = await page.evaluate(async () => !!(await caches.match('offline.html'))); rec('N-05', 'offline.html is still cached after 220 other pages were cached', off, off ? '' : 'precached offline page was evicted');
  await browser.close(); stopServer(); fs.writeFileSync(path.join(__dirname, 'out/regress-' + (process.env.NA_LABEL || 'current') + '.json'), JSON.stringify(results, null, 1));
})();
