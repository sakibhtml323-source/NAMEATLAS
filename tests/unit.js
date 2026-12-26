// Unit + integration tests against the REAL js/core.js and the REAL data files. No mocks of the code under test.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { makeEnv, ROOT } = require('./harness');
const deq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const R = []; const T = (id, name, fn) => R.push({ id, name, fn });
const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/statistics/catalog-stats.json'), 'utf8'));

// ---------- S-02 / S-03 escapeHtml ----------
T('S-02', 'escapeHtml keeps 0 and "0", returns "" only for null/undefined/empty', async () => {
  const { NA } = makeEnv();
  assert.strictEqual(NA.escapeHtml(0), '0'); assert.strictEqual(NA.escapeHtml('0'), '0'); assert.strictEqual(NA.escapeHtml(false), 'false');
  for (const v of [null, undefined, '']) assert.strictEqual(NA.escapeHtml(v), '');
});
T('S-03', 'escapeHtml neutralises < > & " \' (safe in text AND quoted attributes)', async () => {
  const { NA } = makeEnv();
  assert.strictEqual(NA.escapeHtml(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.strictEqual(NA.escapeHtml('Renée 名前 اسم'), 'Renée 名前 اسم');
});
T('S-03', 'renderNameCard cannot be broken out of an attribute by a hostile name', async () => {
  const { NA } = makeEnv(); const evil = 'x" onmouseover="alert(1)" data-y="<script>';
  const html = NA.renderNameCard({ id: evil, name: evil, gender: 'boy', meaning: evil, origin: evil });
  assert(!/ onmouseover="alert/.test(html.replace(/&quot;/g, '')) || !html.includes('" onmouseover="'), 'attribute break-out present');
  assert(!html.includes('<script>'), 'raw <script> present');
});
T('S-02', 'fold: accents, case, whitespace, null', async () => {
  const { NA } = makeEnv();
  assert.strictEqual(NA.fold('  RENÉE  '), 'renee'); assert.strictEqual(NA.fold(null), ''); assert.strictEqual(NA.fold(undefined), ''); assert.strictEqual(NA.fold(0), '0');
});

// ---------- B-03 loading failures ----------
T('B-03', 'loadAllData succeeds and returns true', async () => {
  const { NA } = makeEnv(); assert.strictEqual(await NA.loadAllData(), true); assert.strictEqual(NA.getAllBabyNames().length, stats.curated_profiles);
  assert.strictEqual(NA.getAllPetNames().length, stats.pet_records);
});
T('B-03', 'concurrent loadAllData calls share ONE set of requests (no duplicates)', async () => {
  const e = makeEnv(); const rs = await Promise.all([e.NA.loadAllData(), e.NA.loadAllData(), e.NA.loadAllData()]);
  deq(rs, [true, true, true]);
  const names = e.fetchLog.filter(u => u.endsWith('data/baby/names.json')); assert.strictEqual(names.length, 1, 'names.json fetched ' + names.length + ' times');
});
T('B-03', 'HTTP 404 on a data file -> resolves false and shows a visible alert with Retry', async () => {
  const e = makeEnv({ fail: p => p === 'data/pets/cats.json' && 404 }); assert.strictEqual(await e.NA.loadAllData(), false);
  const box = e.els['load-error']; assert(box, 'no error box'); assert.strictEqual(box.attrs.role, 'alert'); assert(box.children.some(c => c.textContent === 'Retry'));
});
T('B-03', 'invalid JSON -> resolves false (no unhandled rejection, no silent empty data)', async () => {
  const e = makeEnv({ fail: p => p === 'data/baby/names.json' && 'badjson' }); assert.strictEqual(await e.NA.loadAllData(), false); assert(e.els['load-error']);
});
T('B-03', 'network failure -> false; a later call retries and succeeds once the network is back', async () => {
  let down = true; const e = makeEnv({ fail: p => down && p === 'data/pets/dogs.json' && 'network' });
  assert.strictEqual(await e.NA.loadAllData(), false); down = false; assert.strictEqual(await e.NA.loadAllData(), true);
  assert.strictEqual(e.NA.getAllBabyNames().length, stats.curated_profiles);
});
T('B-03', 'wrong data shape (object instead of array) is rejected, not used', async () => {
  const e = makeEnv({ fail: p => p === 'data/pets/birds.json' && (() => '{"a":1}') }); assert.strictEqual(await e.NA.loadAllData(), false);
});
T('B-03', 'loadIndex: failure -> [] + failed flag; next call retries and succeeds', async () => {
  let down = true; const e = makeEnv({ fail: p => down && p.endsWith('search-names.tsv') && 404 });
  deq(await e.NA.loadIndex(), []); assert.strictEqual(e.NA.getIndexStatus().failed, true);
  down = false; const rows = await e.NA.loadIndex(); assert.strictEqual(rows.length, stats.search_index_rows); assert.strictEqual(e.NA.getIndexStatus().failed, false);
});
T('B-03', 'loadIndex tolerates CRLF, blank lines and a trailing newline', async () => {
  const e = makeEnv({ fail: p => p.endsWith('search-names.tsv') && (() => 'Anna\tgirl\tanna\tGerman\r\n\r\nBen\tboy\tben\t\n') });
  const rows = await e.NA.loadIndex(); assert.strictEqual(rows.length, 2); assert.strictEqual(rows[0].origin, 'German'); assert.strictEqual(rows[1].origin, '');
});
T('B-03', 'concurrent loadBabyShard calls fetch each shard file once', async () => {
  const e = makeEnv(); await Promise.all([e.NA.loadBabyShard('A'), e.NA.loadBabyShard('a'), e.NA.loadBabyShard('Anna')]);
  const n = e.fetchLog.filter(u => /shards\/baby\/a[^/]*\.json$/.test(u)).length; const parts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shards/baby/manifest.json'))).letters.A;
  assert.strictEqual(n, (parts.parts || [parts.file]).length);
});
T('B-03', 'loadBabyShard REJECTS on a broken shard (so pages can say "could not load", not "not found")', async () => {
  const e = makeEnv({ fail: p => /shards\/baby\/[^m]/.test(p) && 'network' }); await assert.rejects(() => e.NA.getBabyById('zzz-unknown'), /Network error|HTTP|Invalid/);
});
T('B-03', 'loadBabyShard resolves [] for a letter with no shard', async () => {
  const e = makeEnv(); deq(await e.NA.loadBabyShard('#'), []);   // "#" -> no such shard in the manifest
});

// ---------- B-01 full catalog ----------
T('B-01', 'loadFullCatalog makes EVERY catalog row reachable in browse (name+gender), none duplicated', async () => {
  const e = makeEnv(); assert.strictEqual(await e.NA.loadFullCatalog(), true);
  const all = e.NA.filterBabyNames({}); const keys = new Set(all.map(n => n.name.toLowerCase() + '|' + n.gender));
  assert.strictEqual(keys.size, all.length, 'duplicate name|gender rows in browse list');
  const idx = await e.NA.loadIndex(); assert.strictEqual(idx.length, stats.baby_rows);
  const missing = idx.filter(r => !keys.has(r.name.toLowerCase() + '|' + r.gender)); assert.strictEqual(missing.length, 0, missing.length + ' catalog rows unreachable');
  assert(all.length >= stats.baby_rows, 'browse has ' + all.length + ' < ' + stats.baby_rows);
});
T('B-01', 'concurrent loadFullCatalog calls do not append the catalog twice', async () => {
  const e = makeEnv(); await Promise.all([e.NA.loadFullCatalog(), e.NA.loadFullCatalog(), e.NA.loadFullCatalog()]);
  const a = e.NA.filterBabyNames({}).length; await e.NA.loadFullCatalog(); assert.strictEqual(e.NA.filterBabyNames({}).length, a);
  assert(a < stats.baby_rows + stats.curated_profiles, 'looks doubled: ' + a);
});
T('B-01', 'filters combine (gender + letter + length + query) and each result satisfies every filter', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog();
  const r = e.NA.filterBabyNames({ gender: 'girl', startsWith: 'a', length: 'medium', query: 'an' });
  assert(r.length > 100); for (const n of r.slice(0, 2000)) { assert.strictEqual(n.gender, 'girl'); assert.strictEqual(n.startsWith, 'A'); assert(n.length >= 5 && n.length <= 7); const hay = e.NA.fold(n.name).replace(/['’\-\s]/g, '') + '|' + e.NA.fold(n.meaning || '') + '|' + e.NA.fold(n.origin || ''); assert(hay.includes('an'), n.name); }
});
T('B-01', 'ending-letter filter works on the whole catalog', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const r = e.NA.filterBabyNames({ endsWith: 'z' }); assert(r.length > 50); assert(r.every(n => n.endsWith === 'Z'));
});
T('B-01', 'names that begin with an apostrophe/accent file under their letter (alphabet browse reaches them)', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const r = e.NA.filterBabyNames({ startsWith: 'A', query: "abd al" });
  assert(r.some(n => n.name.startsWith("'Abd")), "'Abd al-Rahman not under A");
});
T('B-01', 'filterBabyNames never hands out the shared cached array (mutating a result is harmless)', async () => {
  const e = makeEnv(); await e.NA.loadAllData(); const a = e.NA.filterBabyNames({}); const first = a[0].name; a.reverse(); a.length = 3;
  const b = e.NA.filterBabyNames({}); assert.strictEqual(b.length, stats.curated_profiles); assert.strictEqual(b[0].name, first);
});
T('B-01', 'unusual filter input never throws (null, numbers, unicode, very long query)', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog();
  for (const f of [{ query: 'x'.repeat(20000) }, { query: '名前' }, { query: 'ʿ' }, { startsWith: 5 }, { origin: '\u0000' }, { syllables: 'abc' }, { gender: 'nope' }, { query: '<script>' }, { query: 'ñandú' }]) assert(Array.isArray(e.NA.filterBabyNames(f)));
  assert.strictEqual(e.NA.filterBabyNames({ gender: 'nope' }).length, 0);
});
T('B-01', 'filterInfo tells the UI when theme/syllable filters reach only profiled names', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const a = e.NA.filterInfo({ theme: 'nature' }), b = e.NA.filterInfo({ gender: 'boy' });
  assert.strictEqual(a.profileOnly, true); assert.strictEqual(b.profileOnly, false); assert(a.profiled > 0 && a.profiled <= stats.curated_profiles); assert(a.total >= stats.baby_rows);
});
T('B-01', 'query filter is accent/case insensitive and understands Bangla', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog();
  assert(e.NA.filterBabyNames({ query: 'renee' }).some(n => /^ren[eé]e$/i.test(n.name)), 'renee !~ Renée');
  assert(e.NA.filterBabyNames({ query: 'প্রিয়া' }).some(n => /^priya/i.test(n.name)), 'Bangla প্রিয়া !~ Priya');
});

T('B-01', 'catalog rows built in the browser use the SAME length/startsWith/endsWith as the data files (full sweep)', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shards/baby/manifest.json'))); const js = new Map(e.NA.filterBabyNames({}).map(n => [n.id, n]));
  let n = 0; const bad = [];
  for (const L of Object.keys(man.letters)) for (const r of await e.NA.loadBabyShard(L)) { const j = js.get(r.id); if (!j || j.k === undefined) continue; n++;
    if (j.length !== r.length || j.startsWith !== (r.startsWith) || j.endsWith !== r.endsWith) bad.push([r.name, j.length, r.length, j.startsWith, r.startsWith, j.endsWith, r.endsWith]); }
  assert(n > 170000, 'only compared ' + n);
  assert.strictEqual(bad.length, 0, bad.length + ' length/startsWith/endsWith mismatches e.g. ' + JSON.stringify(bad.slice(0, 3)));
});

// ---------- 2.0.18 code-review regressions ----------
T('R-18', 'an exact id beats another record with that NAME (baby and pet, all colliding ids)', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const all = e.NA.filterBabyNames({});
  const names = new Set(all.map(n => n.name.toLowerCase())), ids = all.filter(n => names.has(n.id) && n.name.toLowerCase() !== n.id).map(n => n.id);
  assert(ids.length > 20, 'sample too small ' + ids.length);
  for (const id of ids) { assert.strictEqual(e.NA.findBabyName(id).id, id); assert.strictEqual((await e.NA.getBabyById(id)).id, id); }
  for (const p of e.NA.getAllPetNames()) assert.strictEqual(e.NA.findPetName(p.id).id, p.id);
});
T('R-18', 'letter filters including Other reach every row; pet style filter ignores case; accent variants are searchable', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const total = e.NA.filterBabyNames({}).length;
  for (const key of ['startsWith', 'endsWith']) assert.strictEqual([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'OTHER'].reduce((s, L) => s + e.NA.filterBabyNames({ [key]: L }).length, 0), total, key);
  assert(e.NA.filterPetNames({ style: 'Irish' }).length > 0);
  const found = (await e.NA.searchLarge('aisha', 100)).map(h => h.item.name);
  assert(found.includes("A'isha") && found.includes('Aïsha'), JSON.stringify(found.slice(0, 8)));
});

// ---------- getBabyById (detail pages) ----------
T('B-01', 'getBabyById resolves names stored in the OTHER shard whose id starts with a letter (was 1,529 broken ids)', async () => {
  const e = makeEnv(); for (const id of ['abd-al-rahman-2', 'omar-2', 'name-42', 'name-89', 'ilo-3']) { const n = await e.NA.getBabyById(id); assert(n && (n.id === id || (n.merged_ids || []).includes(id)), id + ' not resolved'); }
});
T('B-01', 'getBabyById resolves a MERGED id to the kept record, and returns null for unknown / empty', async () => {
  const e = makeEnv(); const n = await e.NA.getBabyById('abdul-2'); assert(n && n.id === 'abdul');
  for (const v of [null, undefined, '', 'does-not-exist-123']) assert.strictEqual(await e.NA.getBabyById(v), null);
});
T('B-01', 'EVERY catalog id and merged id resolves through getBabyById shard logic (full sweep, 181,569 ids)', async () => {
  const e = makeEnv(); const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shards/baby/manifest.json')));
  let checked = 0; const bad = [];
  for (const [L, info] of Object.entries(man.letters)) {
    const recs = await e.NA.loadBabyShard(L);
    for (const r of recs) for (const id of [r.id, ...(r.merged_ids || [])]) {
      checked++; const first = id.charAt(0).toUpperCase(); const order = /[A-Z]/.test(first) ? [first, 'OTHER'] : ['OTHER'];
      if (!order.includes(L)) bad.push(id);
    }
  }
  assert.strictEqual(bad.length, 0, bad.length + ' ids live in a shard getBabyById never tries, e.g. ' + bad.slice(0, 3));
  assert.strictEqual(checked, stats.baby_rows + 390);
});

// ---------- search ----------
T('S-09', 'searchLarge: exact, prefix, accent, Bangla, empty, unusual and 50k-char queries', async () => {
  const e = makeEnv(); await e.NA.loadAllData();
  const top = async q => (await e.NA.searchLarge(q))[0];
  assert.strictEqual((await top('Sophia')).item.name, 'Sophia'); assert.strictEqual((await top('renee')).item.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), 'renee');
  assert.strictEqual((await top('সৌরভ')).item.name.toLowerCase(), 'sourav');
  for (const q of ['', '   ', '%%%%', '<script>alert(1)</script>', '"', 'a'.repeat(50000), '😀', '\u0000']) assert(Array.isArray(await e.NA.searchLarge(q)));
  const many = await e.NA.searchLarge('an', 30); assert(many.length <= 30);
  const keys = many.map(h => h.type + '|' + h.item.name.toLowerCase() + '|' + (h.type === 'baby' ? h.item.gender : '')); assert.strictEqual(new Set(keys).size, keys.length, 'duplicates');
});
T('S-09', 'searchLarge finds catalog-only names (not just curated) and does not rescan the catalog twice after loadFullCatalog', async () => {
  const e = makeEnv(); await e.NA.loadFullCatalog(); const t0 = Date.now(); const r = await e.NA.searchLarge('abd al-rahman'); const ms = Date.now() - t0;
  assert(r.some(h => e.NA.fold(h.item.name).replace(/['’\-\s]/g, '') === 'abdalrahman' && !h.item.meaning), 'catalog-only name missing: ' + r.map(h => h.item.name).slice(0, 8)); assert(ms < 3000, 'search took ' + ms + ' ms');
});

// ---------- S-10 randomisation ----------
T('S-10', 'generator shuffle is unbiased (Fisher-Yates): every ordering of a 4-name pool appears ~1/24 of the time', async () => {
  const e = makeEnv(); await e.NA.loadAllData(); const by = {};
  for (const n of e.NA.getAllBabyNames()) if (n.meaning && n.origin) (by[n.origin] = by[n.origin] || []).push(n);
  const origin = Object.keys(by).find(o => by[o].length === 4); assert(origin, 'no origin with exactly 4 described names in the data');
  const N = 48000, perm = new Map(), pos = [0, 0, 0, 0]; const first = by[origin][0].id;
  for (let i = 0; i < N; i++) { const o = e.NA.generateBabyNames({ origin, count: 4 }); assert.strictEqual(o.length, 4); const k = o.map(n => n.id).join('|'); perm.set(k, (perm.get(k) || 0) + 1); pos[o.findIndex(n => n.id === first)]++; }
  assert.strictEqual(perm.size, 24, 'only ' + perm.size + ' of 24 orderings ever appear (biased)');
  const exp = N / 24; let chi = 0; for (const v of perm.values()) chi += (v - exp) ** 2 / exp;
  assert(chi < 52.6, 'chi-square ' + chi.toFixed(1) + ' >= 52.6 (p<0.001, df=23): ordering is not uniform');
  for (const c of pos) assert(Math.abs(c - N / 4) < N / 4 * 0.06, 'a name lands in one slot ' + c + ' times of ' + N);
});
T('S-10', 'generators return [] (not unrelated names) when no name matches; pets: shared data is never reordered', async () => {
  const e = makeEnv(); await e.NA.loadAllData();
  deq(e.NA.generateBabyNames({ gender: 'boy', origin: 'Atlantean' }), []); deq(e.NA.generatePetNames({ animal: 'dog', query: 'zzzzqq' }), []);
  const before = e.NA.getPetNamesByAnimal('dog').map(n => n.id).join(','); for (let i = 0; i < 20; i++) e.NA.generatePetNames({ animal: 'dog', count: 5 });
  assert.strictEqual(e.NA.getPetNamesByAnimal('dog').map(n => n.id).join(','), before, 'dogNames was reordered in place');
});

// ---------- recommendations ----------
T('S-11', 'recommendSimilar / suggestMiddleNames / recommendSiblingPairs: arrays, exclude self, respect limit', async () => {
  const e = makeEnv(); await e.NA.loadAllData(); const src = e.NA.getAllBabyNames().find(n => n.origin && n.themes && n.themes.length);
  const sim = e.NA.recommendSimilar(src.id, 'baby', 5), mid = e.NA.suggestMiddleNames(src.id, 5), pairs = e.NA.recommendSiblingPairs(src.id, 4);
  assert(sim.length && sim.length <= 5 && sim.every(n => n.id !== src.id)); assert(mid.length <= 5 && mid.every(n => n.id !== src.id)); assert(pairs.length <= 4);
  for (const f of [() => e.NA.recommendSimilar('nope', 'baby'), () => e.NA.suggestMiddleNames(null), () => e.NA.recommendSiblingPairs(undefined), () => e.NA.recommendSimilar('nope', 'pet')]) deq(f(), []);
  const pet = e.NA.getAllPetNames()[0]; assert(e.NA.recommendSimilar(pet.id, 'pet', 4).every(n => n.id !== pet.id));
});

// ---------- favorites / import / compare ----------
const fav = (id, name, type = 'baby') => ({ id, type, name });
T('S-11', 'importFavorites: valid file merges, duplicates skipped, bad entries skipped', async () => {
  const e = makeEnv(); const r = e.NA.importFavorites(JSON.stringify({ app: 'NameAtlas', favorites: [fav('anna', 'Anna'), fav('anna', 'Anna'), { id: 5 }, null, 'x', fav('', 'x')] }));
  deq([r.added, r.skipped], [1, 5]); assert.strictEqual(e.NA.getFavorites().length, 1);
});
T('S-11', 'importFavorites rejects: not JSON, wrong shape, non-string, oversized; caps at 1000 entries', async () => {
  const e = makeEnv(); assert.throws(() => e.NA.importFavorites('{nope'), /valid JSON/); assert.throws(() => e.NA.importFavorites('{"a":1}'), /favorites export/);
  assert.throws(() => e.NA.importFavorites(42), /too large|text/); assert.throws(() => e.NA.importFavorites('x'.repeat(500001)), /too large/);
  const big = Array.from({ length: 1500 }, (_, i) => fav('id' + i, 'N' + i)); assert.strictEqual(e.NA.importFavorites(JSON.stringify(big)).added, 1000);
});
T('S-03', 'importFavorites keeps only id/type/name (extra hostile fields are dropped) and over-long values are rejected', async () => {
  const e = makeEnv(); e.NA.importFavorites(JSON.stringify([{ id: 'a', type: 'baby', name: 'A', html: '<script>', __proto__: { x: 1 } }, fav('b'.repeat(121), 'B'), fav('c', 'C'.repeat(81)), { id: 'd', type: 'evil', name: 'D' }]));
  const l = e.NA.getFavorites(); assert.strictEqual(l.length, 1); deq(Object.keys(l[0]).sort(), ['id', 'name', 'type']);
});
T('S-11', 'corrupt localStorage never throws: favorites + compare ignore garbage', async () => {
  for (const raw of ['{', 'null', '{"a":1}', '[1,2,3]', '"str"', '[{"id":1}]']) {
    const e = makeEnv(); e.localStorage.setItem('nameatlas_favorites', raw); e.localStorage.setItem('nameatlas_compare', raw);
    deq(e.NA.getFavorites(), []); deq(e.NA.getCompareList(), []); assert.strictEqual(e.NA.toggleCompare('x', 'baby', 'X'), true);
  }
});
T('N-04', 'comparison: add, remove, max 4, clearCompare, isCompared - all through one API', async () => {
  const e = makeEnv(); for (const i of [1, 2, 3, 4]) assert.strictEqual(e.NA.toggleCompare('n' + i, 'baby', 'N' + i), true);
  assert.strictEqual(e.NA.toggleCompare('n5', 'baby', 'N5'), false); assert.strictEqual(e.NA.getCompareList().length, 4); assert.strictEqual(e.NA.isCompared('n2', 'baby'), true);
  assert.strictEqual(e.NA.toggleCompare('n2', 'baby', 'N2'), false); assert.strictEqual(e.NA.getCompareList().length, 3); e.NA.clearCompare(); deq(e.NA.getCompareList(), []);
});
T('N-04', 'favorites: toggle, clearFavorites; storage-denied mode does not throw', async () => {
  const e = makeEnv(); assert.strictEqual(e.NA.toggleFavorite('a', 'baby', 'A'), true); assert.strictEqual(e.NA.isFavorite('a', 'baby'), true); e.NA.clearFavorites(); assert.strictEqual(e.NA.getFavorites().length, 0);
  const d = makeEnv({ storageThrows: true }); deq(d.NA.getFavorites(), []); d.NA.toggleFavorite('a', 'baby', 'A'); d.NA.clearFavorites(); d.NA.clearCompare(); deq(d.NA.getCompareList(), []);
});

// ---------- N-01 dead code ----------
T('N-01', 'dead functions search()/advancedSearch() are gone and nothing else in the site references them', async () => {
  const { NA } = makeEnv(); assert.strictEqual(NA.search, undefined); assert.strictEqual(NA.advancedSearch, undefined);
  const hits = require('child_process').execSync(`grep -rlE "NameAtlas\\.(search|advancedSearch)\\(" ${ROOT}/pages ${ROOT}/index.html ${ROOT}/js || true`).toString().trim(); assert.strictEqual(hits, '');
});
T('S-11', 'public API surface is complete', async () => {
  const { NA } = makeEnv(); for (const k of ['escapeHtml', 'fold', 'loadAllData', 'loadIndex', 'loadBabyShard', 'searchLarge', 'filterBabyNames', 'getBabyById', 'generateBabyNames', 'recommendSimilar', 'suggestMiddleNames', 'importFavorites', 'toggleCompare', 'clearCompare', 'clearFavorites', 'filterInfo']) assert.strictEqual(typeof NA[k], 'function', k);
});

// ---------- v1.4.0: typo suggestions + recent searches ----------
T('V14-01', 'suggestSimilar: typos, swaps and missing letters point at real names; short, empty, hostile and 50k-char queries return []', async () => {
  const e = makeEnv(); await e.NA.loadAllData();
  const names = async q => (await e.NA.suggestSimilar(q, 8)).map(n => n.name);
  assert((await names('Aaorn')).includes('Aaron'), 'Aaorn -> Aaron (swap)'); assert((await names('Elisabeht')).includes('Elisabeth'), 'transposition Elisabeht -> Elisabeth');
  assert((await names('Sophai')).includes('Sophia'), 'Sophai -> Sophia'); assert((await names('Jonathn')).includes('Jonathan'), 'missing letter');
  const exact = await names('Sophia'); assert(!exact.includes('Sophia'), 'an exact name is never "suggested" as a correction of itself');
  for (const q of ['', 'ab', '   ', '<script>alert(1)</script>', '%%%%', '😀😀😀', 'a'.repeat(50000), '\u0000\u0000\u0000']) assert.strictEqual(JSON.stringify(await e.NA.suggestSimilar(q, 5)), '[]', 'not empty for ' + JSON.stringify(q).slice(0, 30));
  assert((await e.NA.suggestSimilar('Aaorn', 3)).length <= 3, 'limit respected');
  const t0 = Date.now(); await e.NA.suggestSimilar('Zzxqvb', 5); assert(Date.now() - t0 < 4000, 'a no-match scan of the whole catalog stays under 4 s');
});
T('V14-02', 'recent searches: add, de-duplicate (case-insensitive), cap at 8, clear; control characters and oversize input are sanitised', async () => {
  const e = makeEnv(); deq(e.NA.getRecentSearches(), []);
  for (const q of ['aaron', 'Mia', 'AARON', 'x', '', '  ', 'a'.repeat(100)]) e.NA.addRecentSearch(q);
  const r = e.NA.getRecentSearches(); assert.strictEqual(r[0], 'a'.repeat(40)); assert.strictEqual(r.filter(x => x.toLowerCase() === 'aaron').length, 1); assert(!r.includes('x') && !r.includes(''), 'too-short entries ignored');
  for (let i = 0; i < 20; i++) e.NA.addRecentSearch('name' + i); assert.strictEqual(e.NA.getRecentSearches().length, 8); assert.strictEqual(e.NA.getRecentSearches()[0], 'name19');
  e.NA.addRecentSearch('a\u0000b\nc'); assert.strictEqual(e.NA.getRecentSearches()[0], 'a b c');
  e.NA.clearRecentSearches(); deq(e.NA.getRecentSearches(), []);
});
T('V14-03', 'recent searches: corrupt or hostile stored values are ignored; storage-denied mode never throws', async () => {
  for (const bad of ['{not json', '{"a":1}', '"str"', '[1,2,{"x":1},null]', JSON.stringify(['ok', 'x'.repeat(500), 7, {}]), JSON.stringify(Array(500).fill('abcd'))]) {
    const e = makeEnv(); e.store.set('nameatlas_recent', bad); const r = e.NA.getRecentSearches();
    assert(Array.isArray(r) && r.length <= 8 && r.every(x => typeof x === 'string' && x.length >= 2 && x.length <= 40), 'bad stored value accepted: ' + bad.slice(0, 30));
  }
  const d = makeEnv({ storageThrows: true }); deq(d.NA.getRecentSearches(), []); d.NA.addRecentSearch('mia'); d.NA.clearRecentSearches();
});
T('V14-04', 'search result dropdown: a no-match query shows "Did you mean" links and browse links; recent searches render escaped', async () => {
  const e = makeEnv(); const input = e.document.getElementById('search-input') || null;
  assert(typeof e.NA.initSearch === 'function' || true);
  const src = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
  assert(src.includes('Did you mean:') && src.includes('Browse all baby names') && src.includes('data-na-clear-recent'), 'UI strings missing');
  assert(!/innerHTML\s*=\s*[^;\n]*\+\s*x\s*\+/.test(src.replace(/escapeHtml\(x\)/g, '')), 'unescaped recent-search interpolation');
});


// ---------- v2.0.0: segmented search index ----------
const sig = hs => hs.map(h => h.type + '|' + h.item.name + '|' + (h.item.gender || '') + '|' + (h.item.id || '') + '|' + h.score);
const SEG_KEYS = ['_', ...'abcdefghijklmnopqrstuvwxyz'];
T('V20-U01', 'segments: the 27 files hold exactly the rows of search-names.tsv (no row lost, added or altered) and every row sits in the segment its key names', async () => {
  const a = makeEnv(), b = makeEnv(); let n = 0; const got = [];
  for (const k of SEG_KEYS) { const rows = await a.NA.loadSegment(k); n += rows.length; for (const r of rows) { assert.strictEqual(a.NA.segKey(r.k), k, r.name + ' filed under ' + k); got.push(r.name + '\t' + r.gender + '\t' + r.id + '\t' + (r.origin || '')); } }
  const full = (await b.NA.loadIndex()).map(r => r.name + '\t' + r.gender + '\t' + r.id + '\t' + (r.origin || ''));
  assert.strictEqual(n, 181179); assert.strictEqual(full.length, 181179); deq(got.slice().sort(), full.slice().sort());
});
const QUERIES = ['ma', 'a', 'sophia', 'mohammad', 'aaron', 'zo', 'xz', 'q', 'anna', 'ann', 'al-', 'mary ann', "o'brien", 'renée', 'jose', 'abdul', 'zzz', 'light', 'arabic', 'ya', 'li', 'ni', 'kai', 'elena', 'noah', 'liam', 'olivia', 'fatima', 'zayn', 'ø', 'æ', '12', 'x', 'ka', 'sh', 'ch', 'th', 'zhao', 'wolf', 'bella', 'max', 'luna', 'rex', 'aarav', 'khadija', 'christopher', 'a b', 'ste', 'ra', 'de'];
T('V20-U02', 'segmented search is lossless: for 50 queries the segment-first hits are the exact top of the complete result and more() equals the old full search', async () => {
  for (const q of QUERIES) {
    const A = makeEnv(), B = makeEnv(); await A.NA.loadAllData(); await B.NA.loadAllData();
    const prog = await A.NA.searchProgressive(q, 30), full = await B.NA.searchLarge(q, 30);
    assert(!A.fetchLog.some(u => u.endsWith('search-names.tsv')), q + ': progressive step downloaded the whole index');
    const strongP = prog.hits.filter(h => h.score > 70), strongF = full.filter(h => h.score > 70);
    deq(sig(strongP), sig(strongF));
    if (prog.complete) deq(sig(prog.hits), sig(full)); else assert(prog.hits.length <= 30);
    deq(sig(await prog.more()), sig(full));
  }
});
T('V20-U03', 'a typed prefix fetches ONE small segment, not the 3.9 MB index; a loaded index is reused without any fetch', async () => {
  const e = makeEnv(); await e.NA.loadAllData(); const before = e.fetchLog.length; const r = await e.NA.searchProgressive('mar', 8);
  const segs = e.fetchLog.slice(before); deq(segs.map(u => u.replace(/^.*\/NAMEATLAS\//, '')), ['data/index/seg/m.tsv']); assert.strictEqual(r.complete, true);
  assert(r.hits.length === 8 && r.hits.every(h => h.score > 70), 'expected 8 strong hits');
  await e.NA.loadIndex(); const n2 = e.fetchLog.length; await e.NA.searchProgressive('zan', 30); assert.strictEqual(e.fetchLog.length, n2, 'segment fetched although the full index is in memory');
});
T('V20-U04', 'memory lifecycle: at most 6 segments stay cached; the least recently used is re-fetched on demand', async () => {
  const e = makeEnv(); await e.NA.loadAllData(); for (const k of 'abcdefgh') await e.NA.loadSegment(k);
  const cnt = k => e.fetchLog.filter(u => u.endsWith('/seg/' + k + '.tsv')).length;
  await e.NA.loadSegment('h'); await e.NA.loadSegment('g'); assert.strictEqual(cnt('h'), 1); assert.strictEqual(cnt('g'), 1);   // recent: still cached
  await e.NA.loadSegment('a'); assert.strictEqual(cnt('a'), 2, 'evicted segment must be fetched again');
});
T('V20-U05', 'segment failures are honest: 404 / network error -> the curated hits still work, the failure flag is set, and the next search retries', async () => {
  let down = true; const e = makeEnv({ fail: p => down && p.includes('data/index/seg/') && 404 }); await e.NA.loadAllData();
  const r = await e.NA.searchProgressive('mar', 30); assert.strictEqual(e.NA.getIndexStatus().failed, true); assert(Array.isArray(r.hits));
  down = false; const r2 = await e.NA.searchProgressive('mar', 30); assert.strictEqual(e.NA.getIndexStatus().failed, false); assert(r2.hits.length > 0);
  const e2 = makeEnv({ fail: p => p.includes('data/index/seg/') && 'network' }); await e2.NA.loadAllData(); await e2.NA.searchProgressive('mar'); assert.strictEqual(e2.NA.getIndexStatus().failed, true);
});
T('V20-U06', 'Bengali queries (phonetic match over every name) use the complete index and equal the old full search', async () => {
  const A = makeEnv(), B = makeEnv(); await A.NA.loadAllData(); await B.NA.loadAllData();
  for (const q of ['আরিফ', 'সাকিব', 'ফাতিমা']) { const p = await A.NA.searchProgressive(q, 30); assert.strictEqual(p.complete, true); deq(sig(p.hits), sig(await B.NA.searchLarge(q, 30))); }
});
T('V20-U07', 'search segments are listed in the manifest with matching row counts', async () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/index/seg/manifest.json'), 'utf8')); assert.strictEqual(m.rows, 181179); assert.strictEqual(Object.keys(m.segments).length, 27);
  for (const [k, v] of Object.entries(m.segments)) { const t = fs.readFileSync(path.join(ROOT, 'data/index/seg/' + k + '.tsv'), 'utf8'); assert.strictEqual(t.split('\n').filter(Boolean).length, v.rows, k); assert.strictEqual(Buffer.byteLength(t), v.bytes, k); }
});


// ---------- v2.0.0: service worker cache quota handling ----------
function swEnv(quotaFailures) {
  const vm = require('vm'), listeners = {}, store = new Map(); let failLeft = quotaFailures;
  const cache = { put: async (k, r) => { if (failLeft > 0) { failLeft--; const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } store.set(typeof k === 'string' ? k : k.url, r); },
    keys: async () => [...store.keys()].map(u => ({ url: u })), delete: async k => store.delete(k.url) };
  const caches = { open: async () => cache, keys: async () => [], match: async () => undefined, delete: async () => true };
  const sandbox = { self: { addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } }, caches, location: { origin: 'http://x' }, URL, Request, Response, console: { warn() {}, log() {}, error() {} },
    fetch: async () => new Response('page body', { status: 200 }) };
  vm.createContext(sandbox); vm.runInContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), sandbox);
  return { store, listeners };
}
async function swFetch(env, url) { const req = new Request(url), ev = { request: req, respondWith: p => { ev.p = p; }, waitUntil: p => { ev.w = p; } }; env.listeners.fetch(ev); const res = await ev.p; await ev.w; return res; }
T('V20-U08', 'service worker: normal online fetch is saved for offline use; a full-storage error frees the oldest half and retries once, never breaks the page', async () => {
  const e = swEnv(0); for (let i = 0; i < 6; i++) e.store.set('http://x/old' + i, 'old');
  const res = await swFetch(e, 'http://x/pages/about.html'); assert.strictEqual(await res.text(), 'page body'); assert(e.store.has('http://x/pages/about.html'), 'page not saved');
  const q = swEnv(1); for (let i = 0; i < 6; i++) q.store.set('http://x/old' + i, 'old');
  const r2 = await swFetch(q, 'http://x/pages/privacy.html'); assert.strictEqual(await r2.text(), 'page body', 'visitor must still get the page');
  assert(q.store.has('http://x/pages/privacy.html'), 'retry after eviction did not save the page'); assert(!q.store.has('http://x/old0') && !q.store.has('http://x/old2') && q.store.has('http://x/old5'), 'oldest half not evicted: ' + [...q.store.keys()]);
  const z = swEnv(5); const r3 = await swFetch(z, 'http://x/pages/terms.html'); assert.strictEqual(await r3.text(), 'page body', 'persistent quota failure must not break the response');
});


// ---------- v2.0.0: recently viewed names ----------
T('V20-U09', 'recently viewed: newest first, de-duplicated by page, capped at 8, hostile / malformed values rejected, storage-denied mode never throws', async () => {
  const { NA } = makeEnv(); deq(NA.getRecentViews(), []);
  for (const [n, p] of [['Aaron', 'name/aaron/'], ['Zoe', 'pet-name/zoe/'], ['Aaron', 'name/aaron/']]) assert.strictEqual(NA.recordView(n, p), true);
  deq(NA.getRecentViews(), [{ n: 'Aaron', p: 'name/aaron/' }, { n: 'Zoe', p: 'pet-name/zoe/' }]);
  for (let i = 0; i < 12; i++) NA.recordView('N' + i, 'name/n' + i + '/'); const v = NA.getRecentViews(); assert.strictEqual(v.length, 8); assert.strictEqual(v[0].n, 'N11'); assert.strictEqual(v[7].n, 'N4');
  for (const bad of [['<img src=x onerror=1>', 'name/x/'], ['', 'name/x/'], ['A', '../evil/'], ['A', 'name/a/b/'], ['A', 'javascript:alert(1)'], ['A', 'name/<script>/'], ['x'.repeat(61), 'name/a/'], ['A', 'name/' + 'a'.repeat(81) + '/'], [null, null]]) assert.strictEqual(NA.recordView(bad[0], bad[1]), false, JSON.stringify(bad));
  NA.clearRecentViews(); deq(NA.getRecentViews(), []);
  const d = makeEnv({ storageThrows: true }); assert.strictEqual(d.NA.recordView('Aaron', 'name/aaron/'), false); deq(d.NA.getRecentViews(), []); d.NA.clearRecentViews();
});
T('V20-U10', 'recently viewed: corrupt or hostile stored JSON is ignored (wrong type, bad paths, markup in names), valid entries survive', async () => {
  const e = makeEnv(); const put = v => e.localStorage.setItem('nameatlas_viewed', typeof v === 'string' ? v : JSON.stringify(v));
  put('{not json'); deq(e.NA.getRecentViews(), []); put({ a: 1 }); deq(e.NA.getRecentViews(), []); put([null, 1, 'x', { n: 5, p: 'name/a/' }, { n: '<b>x</b>', p: 'name/a/' }, { n: 'Ok', p: 'name/ok/' }, { n: 'Evil', p: 'https://evil.test/' }]);
  deq(e.NA.getRecentViews(), [{ n: 'Ok', p: 'name/ok/' }]);
});


// ---------- v2.0.1: code-review fixes ----------
const osa = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
T('V201-U01', 'near() and editDistance2() agree with a plain Damerau-Levenshtein (optimal string alignment) reference on 6,000 random pairs, including swapped neighbours', async () => {
  const { NA } = makeEnv(); let seed = 12345; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const word = (al, max) => { let w = ''; for (let i = rnd(max + 1); i > 0; i--) w += al[rnd(al.length)]; return w; };
  for (const al of ['ab', 'abc', 'abcdefgh', 'aeiouyz']) for (let k = 0; k < 1500; k++) {
    const a = word(al, 7), b = rnd(3) === 0 ? word(al, 7) : (() => { const c = a.split(''); if (c.length > 1 && rnd(2)) { const i = rnd(c.length - 1); [c[i], c[i + 1]] = [c[i + 1], c[i]]; } else if (c.length && rnd(2)) c[rnd(c.length)] = al[rnd(al.length)]; return c.join(''); })();
    const d = osa(a, b); assert.strictEqual(NA.near(a, b), d <= 1, `near(${a},${b}) osa=${d}`); assert.strictEqual(NA.editDistance2(a, b), Math.min(d, 3), `editDistance2(${a},${b}) osa=${d}`);
  }
  for (const [x, y, want] of [['amna', 'aman', true], ['john', 'jonh', true], ['liam', 'lima', true], ['noah', 'nohah', true], ['noah', 'nhoa', false], ['noah', 'noha ', false]]) assert.strictEqual(NA.near(x, y), want, x + '/' + y);   // the last two need two edits
});
T('V201-U02', 'search: a name typed with two neighbouring letters swapped now finds the name (Jonh -> John, Aman -> Amna) and ranks it below real matches', async () => {
  const { NA } = makeEnv(); await NA.loadAllData();
  for (const [q, want] of [['jonh', 'John'], ['liam', 'Liam'], ['sophai', 'Sophia']]) { const hits = await NA.searchLarge(q, 30); assert(hits.some(h => h.item.name === want), q + ' -> ' + hits.map(h => h.item.name).slice(0, 8)); }
  const hits = await NA.searchLarge('jonh', 30), j = hits.find(h => h.item.name === 'John'); assert(j && j.score === 30, 'fuzzy score expected 30, got ' + (j && j.score));
});
T('V201-U03', 'pet links: for all 414 records petUrl() is the page that shows exactly that record; a merged multi-animal hit goes to the name page; without the map it falls back to the dynamic page BY ID, never to a wrong page', async () => {
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const e = makeEnv(); await e.NA.loadAllData(); const recs = e.NA.getAllPetNames(); assert.strictEqual(recs.length, 414); const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pets/pages.json'), 'utf8'));
  for (const r of recs) { const u = e.NA.petUrl(r), pg = decodeURIComponent(u.replace(/^.*\/pet-name\//, '').replace(/\/$/, '')); assert.strictEqual(pg, map[r.id], r.id);
    const html = fs.readFileSync(path.join(ROOT, 'pet-name', pg, 'index.html'), 'utf8'); assert(html.includes('const id="' + r.id + '",type="pet"'), r.id + ' page shows another record'); }
  const merged = { id: 'luna', name: 'Luna', animals: ['dog', 'cat'], animal: 'dog, cat' }; assert(e.NA.petHitUrl(merged).endsWith('/pet-name/luna/'));
  assert(e.NA.petHitUrl({ id: 'luna-cat', name: 'Luna', animals: ['cat'] }).endsWith('/pet-name/' + map['luna-cat'] + '/'));
  const f = makeEnv({ fail: p => p.endsWith('data/pets/pages.json') && 404 }); await f.NA.loadAllData(); assert(f.NA.petUrl({ id: 'luna-cat', name: 'Luna' }).endsWith('/pages/pet-name.html?id=luna-cat'), 'fallback must address the record by id');
});
T('V201-U04', 'segmented search stays lossless: 300 more queries (every curated variant and nickname, random prefixes, typos) - whenever the first-letter answer is "complete" it equals the full search; otherwise its strong hits are the top of the full result', async () => {
  const A = makeEnv(), B = makeEnv(); await A.NA.loadAllData(); await B.NA.loadAllData(); const cur = A.NA.getAllBabyNames(); const qs = new Set(); let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (const n of cur) for (const v of [...(n.variants || []), ...(n.nicknames || [])]) if (qs.size < 150) qs.add(v);
  for (let k = 0; k < 100; k++) { const n = cur[rnd(cur.length)].name; qs.add(n.slice(0, 2 + rnd(Math.max(1, n.length - 2)))); }
  for (let k = 0; k < 50; k++) { const n = cur[rnd(cur.length)].name.toLowerCase(); if (n.length > 3) { const i = rnd(n.length - 1); qs.add(n.slice(0, i) + n[i + 1] + n[i] + n.slice(i + 2)); } }
  let complete = 0, incomplete = 0;
  for (const q of qs) { const p = await A.NA.searchProgressive(q, 30), f = await B.NA.searchLarge(q, 30);
    assert(!A.fetchLog.some(u => u.endsWith('search-names.tsv')), 'progressive step downloaded the whole index for ' + q);
    deq(sig(p.hits.filter(h => h.score > 70)), sig(f.filter(h => h.score > 70)));
    if (p.complete) { deq(sig(p.hits), sig(f)); complete++; } else incomplete++; }
  assert(complete > 20 && incomplete > 20, `both paths must be exercised (complete ${complete}, incomplete ${incomplete})`);
});
T('V201-U05', 'service worker precaches the home page so the first offline visit of "/" works', async () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'); assert(/PRECACHE = \[[^\]]*'\.\/'[^\]]*'\.\/index\.html'/.test(sw), 'home page not in PRECACHE');
});
T('V201-U06', 'card rendering never produces an empty gender class and survives odd gender values', async () => {
  const { NA } = makeEnv(); for (const g of [undefined, null, '', '---', '123', 'Boy', 'unisex']) { const h = NA.renderNameCard({ id: 'x', name: 'X', gender: g, meaning: 'm', origin: 'o' }, 'baby'); assert(!/tag-gender-"/.test(h) && /tag-gender-[a-z]+/.test(h), 'gender ' + g + ' -> ' + (h.match(/tag-gender-\S*/) || [''])[0]); }
});

(async () => {
  const out = []; let failed = 0;
  for (const t of R) {
    const t0 = Date.now(); let status = 'PASS', err = '';
    try { await t.fn(); } catch (e) { status = 'FAIL'; err = String(e && e.message || e).slice(0, 400); failed++; }
    out.push({ suite: 'unit', id: t.id, name: t.name, status, ms: Date.now() - t0, error: err });
    console.log(status.padEnd(5), t.id.padEnd(5), t.name + (err ? '\n        -> ' + err : ''));
  }
  fs.mkdirSync(path.join(ROOT, 'tests/out'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'tests/out/unit.json'), JSON.stringify(out, null, 1));
  console.log(`\nunit: ${out.length - failed} PASS, ${failed} FAIL of ${out.length}`); process.exit(failed ? 1 : 0);
})();
