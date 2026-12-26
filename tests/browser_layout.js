// Responsive layout (10 widths) and automated accessibility (axe-core, WCAG 2.2 AA tags). Measurements are real; nothing is estimated.
const pw = require('playwright'), fs = require('fs'), path = require('path');
const { ROOT, BASE, startServer, stopServer, watch } = require('./browser_lib');
const AXE = process.env.AXE_PATH || require('path').join(__dirname, '..', 'node_modules', 'axe-core', 'axe.min.js');
const WIDTHS = [320, 360, 375, 390, 414, 480, 768, 1024, 1280, 1440, 1920];
// longest real name in the catalog (stress test for wrapping)
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shards/baby/manifest.json'))); let longest = { name: '', id: '' };
for (const i of Object.values(man.letters)) for (const f of (i.parts || [i.file])) for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, f)))) if (r.name.length > longest.name.length && /^[a-z]/.test(r.id)) longest = r;
const FAV = JSON.stringify([{ id: 'sophia', type: 'baby', name: 'Sophia' }, { id: 'liam', type: 'baby', name: 'Liam' }, { id: longest.id, type: 'baby', name: longest.name.slice(0, 80) }]);
const PAGES = [
  ['home', '', '.hero'], ['browse', 'pages/baby-names.html', '#names-grid .name-card'], ['finder', 'pages/finder.html', '#names-grid .name-card'], ['detail', 'pages/name.html?id=sophia', '#detail-content h1'],
  ['detail-longest-name', 'pages/name.html?id=' + encodeURIComponent(longest.id), '#detail-content h1'], ['compare', 'pages/compare.html', '.compare-table'], ['favorites', 'pages/favorites.html', '#fav-grid .name-card'],
  ['pets', 'pages/pet-names.html', '.name-card'], ['generator', 'pages/generator.html', '#btn-generate'], ['statistics', 'pages/statistics.html', '.stat-num'], ['trends', 'pages/trends.html', 'main h1'],
  ['pairing', 'pages/pairing.html', '#base-name'], ['collections', 'pages/collections.html', 'main h1'], ['origin', 'origins/greek.html', 'main h1'], ['static-name', 'name/aarav/', 'main h1'], ['citation', 'pages/ai-and-citation.html', 'main h1'], ['static-pet', 'pet-name/apollo/', 'main h1'], ['letter-list', 'letters/a.html', 'main h1'], ['meaning-list', 'meanings/nature.html', 'main h1'], ['404', 'nope/x', 'h1'],
];
const res = [], details = { layout: [], axe: [] }; const rec = (id, name, ok, err = '') => { res.push({ suite: 'layout', id, name, status: ok ? 'PASS' : 'FAIL', error: ok ? '' : String(err).slice(0, 600) }); console.log((ok ? 'PASS ' : 'FAIL ') + id + ' ' + name + (ok ? '' : '\n        -> ' + String(err).slice(0, 400))); };
async function prep(page, p) {
  const [, url, ready] = p; await page.goto(BASE + url); await page.locator(ready).first().waitFor({ timeout: 60000 });
  if (p[0] === 'generator') { await page.click('#btn-generate'); await page.locator('#gen-results .name-card').first().waitFor(); }
  if (p[0] === 'compare') await page.locator('.compare-table').waitFor(); await page.waitForTimeout(250);
}
const measure = () => {
  const W = innerWidth, off = []; let small = []; const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const desc = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  for (const e of document.body.querySelectorAll('*')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.right > W + 1 && !e.closest('.table-scroll,[style*="overflow-x"],.compare-wrap,pre')) { const sc = e.closest('div'); if (!(sc && getComputedStyle(sc).overflowX === 'auto' && sc.scrollWidth > sc.clientWidth && e !== sc)) off.push(desc(e)); } }
  for (const e of document.querySelectorAll('button, input:not([type=hidden]), select, textarea, [role=button], a')) {
    if (!vis(e)) continue; const s = getComputedStyle(e); if (e.tagName === 'A' && (s.display === 'inline' || e.closest('p, li > span'))) continue; if (e.classList.contains('skip-link')) continue;
    const r = e.getBoundingClientRect(); if (r.width < 24 || r.height < 24) small.push(desc(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + (e.textContent || '').trim().slice(0, 18) + '" in ' + desc(e.parentElement)); }
  const clipped = []; for (const e of document.querySelectorAll('h1,h2,h3,.name-card-name,.name-card-meaning,button,.btn,td,th,label')) { if (!vis(e)) continue; const s = getComputedStyle(e); if ((s.overflow === 'hidden' || s.overflowX === 'hidden') && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2) clipped.push(desc(e)); }
  return { scrollW: document.documentElement.scrollWidth, innerW: W, overflowPx: Math.max(0, document.documentElement.scrollWidth - W), offenders: [...new Set(off)].slice(0, 4), small: [...new Set(small)].slice(0, 6), smallCount: small.length, clipped: [...new Set(clipped)].slice(0, 4) };
};
(async () => {
  await startServer(); const browser = await pw.chromium.launch(); const shots = [];
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1, hasTouch: w < 800 }); await ctx.addInitScript(f => { localStorage.setItem('nameatlas_favorites', f); localStorage.setItem('nameatlas_compare', f); }, FAV);
    const page = await ctx.newPage(); page.setDefaultTimeout(60000); const log = watch(page);
    for (const p of PAGES) { log.expect404 = p[0] === '404'; try { await prep(page, p); const m = await page.evaluate(measure); details.layout.push({ width: w, page: p[0], ...m });
      if ([360, 768, 1440].includes(w) && ['home', 'browse', 'detail', 'compare'].includes(p[0])) { const f = `reports/screenshots/${p[0]}-${w}.jpg`; fs.mkdirSync(path.join(ROOT, 'reports/screenshots'), { recursive: true }); await page.screenshot({ path: path.join(ROOT, f), type: 'jpeg', quality: 55 }); shots.push(f); } } catch (e) { details.layout.push({ width: w, page: p[0], error: String(e.message).slice(0, 150) }); } }
    await ctx.close();
  }
  const bad = details.layout.filter(r => r.error), over = details.layout.filter(r => r.overflowPx > 0), tiny = details.layout.filter(r => r.smallCount > 0), clip = details.layout.filter(r => r.clipped && r.clipped.length), offs = details.layout.filter(r => r.offenders && r.offenders.length);
  rec('LAY-1', `${details.layout.length} page/width combinations loaded (${PAGES.length} pages x ${WIDTHS.length} widths)`, !bad.length, JSON.stringify(bad.slice(0, 3)));
  rec('LAY-2', 'no horizontal page overflow at any width on any page (320-1920px)', !over.length, JSON.stringify(over.slice(0, 4).map(r => [r.page, r.width, r.overflowPx, r.offenders])));
  rec('LAY-3', 'no element extends past the viewport edge outside a scroll container', !offs.length, JSON.stringify(offs.slice(0, 4).map(r => [r.page, r.width, r.offenders])));
  rec('LAY-4', 'no clipped text (overflow:hidden without ellipsis) on headings, names, buttons, table cells', !clip.length, JSON.stringify(clip.slice(0, 4).map(r => [r.page, r.width, r.clipped])));
  rec('LAY-5', 'WCAG 2.2 AA 2.5.8: every visible non-inline interactive control is at least 24x24 CSS px', !tiny.length, JSON.stringify(tiny.slice(0, 5).map(r => [r.page, r.width, r.small])));
  // axe
  if (!fs.existsSync(AXE)) rec('A11Y-AXE', 'axe-core automated scan', false, 'BLOCKED: axe-core not installed at ' + AXE);
  else for (const w of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } }); await ctx.addInitScript(f => { localStorage.setItem('nameatlas_favorites', f); localStorage.setItem('nameatlas_compare', f); }, FAV); await ctx.addInitScript({ path: AXE }); const page = await ctx.newPage(); page.setDefaultTimeout(60000); watch(page); const viol = {};  // init script: the page CSP (correctly) blocks injected inline scripts
    for (const p of PAGES) { if (p[0] === '404') continue; try { await prep(page, p); const r = await page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
      for (const v of r.violations) { const k = v.id; viol[k] = viol[k] || { impact: v.impact, help: v.help, pages: [], nodes: 0, sample: '' }; viol[k].pages.push(p[0]); viol[k].nodes += v.nodes.length; if (!viol[k].sample) viol[k].sample = v.nodes[0].html.slice(0, 140) + ' | ' + (v.nodes[0].failureSummary || '').replace(/\s+/g, ' ').slice(0, 160); } } catch (e) { viol['_error_' + p[0]] = { impact: 'error', help: String(e.message).slice(0, 100), pages: [p[0]], nodes: 0 }; } }
    details.axe.push({ width: w, violations: viol }); await ctx.close();
    const keys = Object.keys(viol); rec('A11Y-AXE-' + w, `axe-core (wcag2a/2aa/21a/21aa/22aa) at ${w}px over ${PAGES.length - 1} pages: no violations`, !keys.length, keys.map(k => `${k}[${viol[k].impact}] x${viol[k].nodes} on ${[...new Set(viol[k].pages)].join(',')}: ${viol[k].sample}`).join('  ||  '));
  }
  await browser.close(); stopServer(); details.longest_name = longest.name; details.screenshots = shots;
  require('./browser_lib').writeReport(path.join(ROOT, 'tests/out/layout-details.json'), JSON.stringify(details, null, 1)); require('./browser_lib').writeReport(path.join(ROOT, 'tests/out/browser-layout-chromium.json'), JSON.stringify(res, null, 1));
  const f = res.filter(r => r.status === 'FAIL').length; console.log(`\nlayout: ${res.length - f} PASS, ${f} FAIL of ${res.length}`); process.exit(f ? 1 : 0);
})();
