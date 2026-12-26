/**
 * NameAtlas Core — Data loading, search, favorites, utilities
 */
const NameAtlas = (function () {
  'use strict';

  /**
   * Site root URL (always ends with /).
   * Derived from the core.js script tag so it works from:
   *   /, /pages/, /name/slug/, /pet-name/slug/, /origins/, GitHub project pages, Termux, python -m http.server
   */
  let _siteRoot = null;
  function getBase() {
    if (_siteRoot) return _siteRoot;
    // 1) Prefer the script tag that loaded this file
    try {
      const scripts = document.getElementsByTagName('script');
      for (let i = scripts.length - 1; i >= 0; i--) {
        const src = scripts[i].src;
        if (!src) continue;
        if (src.indexOf('core.js') === -1) continue;
        const abs = new URL(src, window.location.href);
        // .../js/core.js -> site root
        _siteRoot = abs.href.replace(/\/js\/core\.js(\?.*)?$/i, '/');
        return _siteRoot;
      }
    } catch (e) { /* ignore */ }
    // 2) Fallback: walk up from pathname based on known folder depths
    const path = window.location.pathname || '';
    // Strip filename if present
    let dir = path;
    if (dir.endsWith('.html')) {
      dir = dir.substring(0, dir.lastIndexOf('/') + 1);
    } else if (!dir.endsWith('/')) {
      dir = dir + '/';
    }
    // Known two-level content roots: /name/{slug}/, /pet-name/{slug}/
    if (/\/(name|pet-name)\/[^/]+\/?$/.test(dir) || /\/(name|pet-name)\/[^/]+\/index\.html$/.test(path)) {
      _siteRoot = new URL('../../', window.location.href).href;
      return _siteRoot;
    }
    // One-level: /pages/, /origins/, /seo/, /meanings/, /letters/, /pet-seo/
    if (/\/(pages|origins|seo|meanings|letters|pet-seo)\/?/.test(dir)) {
      _siteRoot = new URL('../', window.location.href).href;
      return _siteRoot;
    }
    _siteRoot = new URL('./', window.location.href).href;
    return _siteRoot;
  }

  /** Build an absolute-from-site path for fetch and navigation */
  function siteUrl(relPath) {
    const base = getBase();
    const rel = String(relPath || '').replace(/^\/+/, '');
    return base + rel;
  }

  /** Pet record id -> the static page that shows exactly that record (data/pets/pages.json, written by scripts/pet_pages.py). */
  let petPages = {};
  const petSlug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  /** The page of ONE pet record. Without the map (failed to load) the dynamic page by id still shows exactly that record. */
  function petUrl(n) {
    const pg = petPages[n.id];
    return pg ? siteUrl('pet-name/' + encodeURIComponent(pg) + '/') : siteUrl('pages/pet-name.html?id=' + encodeURIComponent(n.id));
  }
  /** A search hit that merged several animals of one name goes to the name's own page (which lists every animal); a single record goes to its own page. */
  function petHitUrl(n) { return (n.animals && n.animals.length > 1) ? siteUrl('pet-name/' + encodeURIComponent(petSlug(n.name || n.id)) + '/') : petUrl(n); }

  /** Static SEO page if one exists, otherwise the dynamic detail page (works for all 180k+ names) */
  function babyUrl(n) {
    const id = n.id || n.slug;
    if (staticNames.has(id)) return siteUrl('name/' + encodeURIComponent(id) + '/');
    return siteUrl('pages/name.html?id=' + encodeURIComponent(id));
  }

  let babyNames = [];
  let dogNames = [];
  let catNames = [];
  let birdNames = [];
  let otherPets = [];
  let collections = [];
  let dataLoaded = false;
  let staticNames = new Set();
  let staticLoaded = false;

  const FAV_KEY = 'nameatlas_favorites';
  const COMPARE_KEY = 'nameatlas_compare';
  const RECENT_KEY = 'nameatlas_recent';

  // ---------- Utilities ----------
  /** Escapes &, <, >, " and ' so the result is safe in element text and in quoted attribute values. null/undefined -> ''; 0 -> '0'. */
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, c => ESC[c]);
  }
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function debounce(fn, ms) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  function toast(msg) {
    let el = document.getElementById('na-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'na-toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
  }

  // getBase defined above

  /** Copy text; falls back to a hidden textarea when the async Clipboard API is unavailable (http, old WebView). Never throws. */
  async function copyText(text, okMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); toast(okMsg || 'Copied'); return true; }
    } catch (e) { /* fall through to legacy path */ }
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove();
      if (ok) { toast(okMsg || 'Copied'); return true; }
    } catch (e) { /* ignore */ }
    toast('Copy is not available in this browser');
    return false;
  }

  /** Share a link: native share sheet when available, otherwise copy the link. Cancelling the sheet is not an error. */
  async function shareLink(opts) {
    const data = { title: opts.title, text: opts.text, url: opts.url };
    if (navigator.share) {
      try { await navigator.share(data); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    return (await copyText(opts.url, 'Link copied')) ? 'copied' : 'failed';
  }


  // ---------- Data Loading ----------
  // ---------- Loading: one shared request per file, every failure surfaced ----------
  const inflight = new Map();
  function loadJSON(path) {
    const url = siteUrl(path);
    if (inflight.has(url)) return inflight.get(url);
    const p = (async () => {
      let res;
      try { res = await fetch(url); } catch (e) { throw new Error('Network error loading ' + path); }
      if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + path);
      try { return await res.json(); } catch (e) { throw new Error('Invalid JSON in ' + path); }
    })();
    const done = () => inflight.delete(url);
    p.then(done, done);
    inflight.set(url, p);
    return p;
  }

  function showLoadError(msg) {
    if (document.getElementById('load-error')) return;
    const box = document.createElement('div'); box.id = 'load-error'; box.setAttribute('role', 'alert');
    box.textContent = (msg || 'Names could not be loaded. Check your connection.') + ' ';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Retry'; b.addEventListener('click', () => location.reload());
    box.appendChild(b); (document.querySelector('main') || document.body).prepend(box);
  }

  // First letter / last letter ignoring leading or trailing punctuation (so 'Abd al-Rahman files under A) and accents (Éloïse under E)
  // Fast path for plain A-Z names (the vast majority); the accent/punctuation-aware path only runs for the rest.
  const isAsciiLetter = c => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  const ASCII_NAME = /^[A-Za-z]+$/;
  function initialOf(name) {
    if (isAsciiLetter(name.charCodeAt(0))) return name.charAt(0).toUpperCase();
    const m = Array.from(fold(name).replace(/^[^\p{L}\p{N}]+/u, ''));
    return (m[0] || String(name || '').charAt(0)).toUpperCase();
  }
  function lastOf(name) {
    if (isAsciiLetter(name.charCodeAt(name.length - 1))) return name.charAt(name.length - 1).toUpperCase();
    const m = Array.from(fold(name).replace(/[^\p{L}\p{N}]+$/u, ''));
    return (m[m.length - 1] || String(name || '').slice(-1)).toUpperCase();
  }
  const withLetters = list => { for (const n of list) if (n && n.name) { n.startsWith = initialOf(n.name); n.endsWith = lastOf(n.name); } return list; };
  const letterCount = name => ASCII_NAME.test(name) ? name.length : Array.from(name).filter(c => /[\p{L}\p{M}]/u.test(c)).length;

  let catalogLoaded = false, catalogPromise = null;
  /** Adds every catalog name that has no curated profile to the browsable list. Concurrent callers share one run (no duplicate rows). */
  function loadFullCatalog() {
    if (catalogLoaded) return Promise.resolve(true);
    if (!catalogPromise) {
      catalogPromise = (async () => {
        try {
          if (!(await loadAllData())) return false;
          const rows = await loadIndex();
          if (!rows.length) { showLoadError('The full name catalog could not be loaded.'); return false; }
          const have = new Set(babyNames.map(n => n.name.toLowerCase() + '|' + n.gender));
          const extra = [];
          for (const r of rows) {
            if (have.has(r.name.toLowerCase() + '|' + r.gender)) continue;
            extra.push({ id: r.id, name: r.name, gender: r.gender, origin: r.origin, k: r.k, length: letterCount(r.name),
              startsWith: initialOf(r.name), endsWith: lastOf(r.name) });
          }
          babyNames = babyNames.concat(extra);
          catalogLoaded = true;
          return true;
        } finally { catalogPromise = null; }
      })();
    }
    return catalogPromise;
  }

  let dataPromise = null, curatedNames = [];
  /** Loads the curated profiles, pets and collections. Resolves true on success, false (after showing an error) on failure; concurrent callers share one request set. */
  function loadAllData() {
    if (dataLoaded) return Promise.resolve(true);
    if (!dataPromise) {
      dataPromise = (async () => {
        try {
          const [baby, dogs, cats, birds, other, cols, pages] = await Promise.all([
            loadJSON('data/baby/names.json'),
            loadJSON('data/pets/dogs.json'),
            loadJSON('data/pets/cats.json'),
            loadJSON('data/pets/birds.json'),
            loadJSON('data/pets/other.json'),
            loadJSON('data/collections/collections.json'),
            loadJSON('data/pets/pages.json').catch(e => { console.warn('Pet page map not loaded; pet links use the detail page by id.', e); return null; })   // optional
          ]);
          if (![baby, dogs, cats, birds, other].every(Array.isArray)) throw new Error('Unexpected data format');
          babyNames = withLetters(baby); curatedNames = baby; petPages = (pages && typeof pages === 'object' && !Array.isArray(pages)) ? pages : {};
          dogNames = dogs; catNames = cats; birdNames = birds; otherPets = other; collections = cols;
          dataLoaded = true;
          if (!staticLoaded) {
            try { staticNames = new Set(await loadJSON('data/static-names.json')); } catch (e) { console.warn('static-names.json not loaded; baby links use the dynamic detail page.', e); }   // optional
            staticLoaded = true;
          }
          return true;
        } catch (e) {
          console.error('Data load error:', e);
          showLoadError();
          return false;
        } finally { dataPromise = null; }
      })();
    }
    return dataPromise;
  }

  // Lightweight homepage data (≈ few KB) so the home page does not download the full curated file.
  let homeData = null;
  async function loadHomeData() {
    if (homeData) return homeData;
    try { homeData = await loadJSON('data/home/featured.json'); }
    catch (e) { console.error('Home data load error:', e); showLoadError('Featured names could not be loaded.'); homeData = { baby: [], pets: [], collections: [] }; }
    if (!staticLoaded) {
      try { staticNames = new Set(await loadJSON('data/static-names.json')); } catch (e) { console.warn('static-names.json not loaded; baby links use the dynamic detail page.', e); }   // optional
      staticLoaded = true;
    }
    return homeData;
  }

  function getAllBabyNames() { return babyNames; }
  function getAllPetNames() {
    return [...dogNames, ...catNames, ...birdNames, ...otherPets];
  }
  function getPetNamesByAnimal(animal) {
    const map = {
      dog: dogNames, dogs: dogNames,
      cat: catNames, cats: catNames,
      bird: birdNames, birds: birdNames
    };
    if (map[animal]) return map[animal];
    return otherPets.filter(n => n.animal === animal);
  }
  function getCollections() { return collections; }

  // Exact id always wins over a name match (the id "co" belongs to Cáo, while another record is named Co). Maps are rebuilt when the list changes.
  const lookupCache = new WeakMap();
  function lookup(list, id) {
    if (id === null || id === undefined || id === '') return null;
    let m = lookupCache.get(list);
    if (!m || m.n !== list.length) {
      m = { n: list.length, ids: new Map(), names: new Map() };
      for (const x of list) {
        if (!m.ids.has(x.id)) m.ids.set(x.id, x);
        const k = x.name && x.name.toLowerCase();
        if (k && !m.names.has(k)) m.names.set(k, x);
      }
      lookupCache.set(list, m);
    }
    return m.ids.get(id) || m.names.get(String(id).toLowerCase()) || null;
  }
  function findBabyName(id) { return lookup(babyNames, id); }
  let petList = null, petListSrc = null;
  function findPetName(id) {
    if (petListSrc !== dogNames) { petList = getAllPetNames(); petListSrc = dogNames; }   // all four pet lists are replaced together
    return lookup(petList, id);
  }


  // ---------- Shard loading (scale to 100k+ without loading all at once) ----------
  const babyShards = {}; // letter -> records
  let babyShardManifest = null;

  const shardPromises = {};
  /** Resolves the records of one shard. Resolves [] only when no such shard exists; REJECTS on network/HTTP/JSON failure. */
  function loadBabyShard(letter) {
    const raw = String(letter || '');
    const L = raw.toUpperCase() === 'OTHER' ? 'OTHER' : raw.charAt(0).toUpperCase();
    if (!L) return Promise.resolve([]);
    if (babyShards[L]) return Promise.resolve(babyShards[L]);
    if (!shardPromises[L]) {
      const p = (async () => {
        if (!babyShardManifest) { try { babyShardManifest = await loadJSON('data/shards/baby/manifest.json'); } catch (e) { babyShardManifest = null; } }
        const info = babyShardManifest ? (babyShardManifest.letters || {})[L] : undefined;
        if (babyShardManifest && !info) return [];
        const files = info ? (info.parts || [info.file]) : ['data/shards/baby/' + L.toLowerCase() + '.json'];
        const data = withLetters((await Promise.all(files.map(f => loadJSON(f)))).flat());
        babyShards[L] = data;
        return data;
      })();
      shardPromises[L] = p;
      const clear = () => { delete shardPromises[L]; };
      p.then(clear, clear);
    }
    return shardPromises[L];
  }

  // Ranking: exact 100, transliteration 90, variant 85, prefix 80, word 70, substring 50, fuzzy 30, meaning/origin 20
  const norm = s => fold(s).replace(/['’\-\s]/g, '');
  const phon = s => norm(s).replace(/bh|w/g, 'v').replace(/(.)\1+/g, '$1').replace(/sh/g, 's');
  let nameIndex = null, indexFailed = false, fullRows = null;
  function parseIndexText(text) {
    const out = [];
    for (const line of text.split('\n')) {
      if (!line) continue;
      const c = line.replace(/\r$/, '').split('\t');
      if (!c[0] || !c[2]) continue;
      out.push({ name: c[0], gender: c[1], id: c[2], origin: c[3], k: norm(c[0]) });
    }
    return out;
  }
  /** Loads the whole-catalog search index (one fetch, shared). Resolves [] on failure and sets the failure flag; the next call retries. */
  function loadIndex() {
    if (!nameIndex) {
      const p = (async () => {
        let r;
        try { r = await fetch(siteUrl('data/index/search-names.tsv')); } catch (e) { throw new Error('Network error loading the search index'); }
        if (!r.ok) throw new Error('HTTP ' + r.status + ' loading the search index');
        const out = parseIndexText(await r.text());
        if (!out.length) throw new Error('The search index is empty');
        indexFailed = false;
        fullRows = out;
        return out;
      })();
      nameIndex = p;
      p.catch(e => { console.error('Index load error:', e); indexFailed = true; if (nameIndex === p) nameIndex = null; });
    }
    return nameIndex.catch(() => []);
  }
  function getIndexStatus() { return { failed: indexFailed }; }

  // ---------- v2.0.0: segmented search index (fetch only the first-letter segment a query needs) ----------
  // Segment key = first character of the search key, a-z or '_' (same rule as scripts/build_search_segments.py). The segment files hold exactly
  // the rows of search-names.tsv, split by that key. At most SEG_CACHE_MAX segments stay in memory; the least recently used one is dropped.
  const segKey = k => (k && k[0] >= 'a' && k[0] <= 'z') ? k[0] : '_';
  const SEG_CACHE_MAX = 6, segPromises = {}, segOrder = [];
  function loadSegment(key) {
    if (fullRows) return Promise.resolve(fullRows.filter(r => segKey(r.k) === key));
    if (!segPromises[key]) {
      const p = (async () => {
        let r;
        try { r = await fetch(siteUrl('data/index/seg/' + key + '.tsv')); } catch (e) { throw new Error('Network error loading search segment ' + key); }
        if (!r.ok) throw new Error('HTTP ' + r.status + ' loading search segment ' + key);
        const out = parseIndexText(await r.text());
        if (!out.length) throw new Error('The search segment is empty');
        return out;
      })();
      segPromises[key] = p;
      p.then(() => {
        indexFailed = false;
        const i = segOrder.indexOf(key); if (i >= 0) segOrder.splice(i, 1); segOrder.push(key);
        while (segOrder.length > SEG_CACHE_MAX) delete segPromises[segOrder.shift()];
      }, e => { console.error('Segment load error:', e); indexFailed = true; if (segPromises[key] === p) delete segPromises[key]; });
    } else { const i = segOrder.indexOf(key); if (i >= 0) { segOrder.splice(i, 1); segOrder.push(key); } }
    return segPromises[key].catch(() => []);
  }
  /** True on a device or connection where downloading the whole index in the background is not welcome: Save-Data on, 2G, or <= 2 GB of RAM. */
  function constrainedDevice() {
    if (typeof navigator === 'undefined') return false;
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {}, mem = navigator.deviceMemory;
    return !!(c.saveData || /^(slow-)?2g$/.test(c.effectiveType || '') || (mem && mem <= 2));
  }
  function near(a, b) {  // Damerau edit distance <= 1: one letter added, removed, changed, or two neighbours swapped
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
      || (a.length === b.length && i + 1 < a.length && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));   // two neighbouring letters swapped (amna / aman)
  }
  function prepQuery(query) {
    let q = (query || '').trim();
    const bn = /[\u0980-\u09FF]/.test(q);
    if (bn) q = romanize(q);
    return { q, bn, fq: norm(q), pq: phon(q) };
  }
  /** Ranks the curated names, the given index rows and the pets for one prepared query. Returns every hit, best first (callers slice). */
  function runSearch(P, indexRows) {
    const { q, bn, fq, pq } = P, best = new Map();
    const add = (type, item, score) => {
      const key = type + '|' + (type === 'baby' ? item.name.toLowerCase() + '|' + item.gender : norm(item.name));
      const old = best.get(key);
      if (type === 'pet') {
        const animals = new Set([...(old ? old.item.animals : []), item.animal]);
        best.set(key, { type, score, item: { ...item, animals: [...animals], animal: [...animals].join(', ') } });
      } else if (!old || score > old.score) best.set(key, { type, item, score });
    };
    const rank = (n, k) => {
      if (k === fq) return 100;
      if (bn && phon(n.name) === pq) return 90;
      if ((n.variants || []).some(v => norm(v) === fq)) return 85;
      if (k.startsWith(fq)) return 80;
      const i = k.indexOf(fq);
      if (i > 0) return fold(n.name).split(/[\s\-]/).some(w => w.startsWith(fq)) ? 70 : 50;
      if (fq.length >= 4 && k[0] === fq[0] && near(k, fq)) return 30;
      if (fq.length >= 3 && [n.meaning, n.origin].some(v => v && fold(v).includes(fold(q)))) return 20;
      return 0;
    };
    for (const n of curatedNames) { const s = rank(n, norm(n.name)); if (s) add('baby', n, s); }
    for (const n of indexRows) { const s = rank(n, n.k); if (s) add('baby', n, s); }
    for (const n of getAllPetNames()) { const s = rank(n, norm(n.name)); if (s) add('pet', n, s); }
    return [...best.values()].sort((a, b) => b.score - a.score || a.item.name.length - b.item.name.length || a.item.name.localeCompare(b.item.name));
  }
  /** Full, exact search over the whole catalog (fetches the whole index once). */
  async function searchLarge(query, limit) {
    limit = limit || 30;
    const P = prepQuery(query);
    if (!P.fq) return [];
    return runSearch(P, await loadIndex()).slice(0, limit);
  }
  /** Why this is lossless (code review S-02): variant (85) and nickname matches exist only on CURATED records, which runSearch ranks in full on every search; index rows carry just
   *  name, gender, id and origin and can never score above 70 outside their own first-letter segment. tests/unit.js V201-U04 re-checks this on 300 queries incl. every variant,
   *  so if index rows ever gain variants that test fails.
   *  Fast first answer from the first-letter segment only. Names outside that segment can score at most 70 (word-start or inside-the-name match), so
   *  when the segment already yields `limit` hits above 70 the result is final (complete:true). Otherwise `hits` are the right top of the final list and
   *  more() returns the complete result. Bengali queries compare phonetic keys of every name, so they use the full index. */
  async function searchProgressive(query, limit) {
    limit = limit || 30;
    const P = prepQuery(query), full = () => searchLarge(query, limit);
    if (!P.fq) return { hits: [], complete: true, constrained: false, more: async () => [] };
    if (P.bn || fullRows) return { hits: await full(), complete: true, constrained: false, more: full };
    const hits = runSearch(P, await loadSegment(segKey(P.fq)));
    const complete = hits.filter(h => h.score > 70).length >= limit;
    return { hits: hits.slice(0, limit), complete, constrained: !complete && constrainedDevice(), more: full };
  }

  // ---------- v1.4.0: typo suggestions + recent searches ----------
  /** Damerau-Levenshtein distance, stopped early: returns 3 as soon as the distance is certainly > 2. Inputs are already folded. */
  function editDistance2(a, b) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 2) return 3;
    let pp = null, prev = new Array(lb + 1), cur = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      cur[0] = i; let rowMin = i;
      for (let j = 1; j <= lb; j++) {
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
        if (pp && i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, pp[j - 2] + 1);
        cur[j] = v; if (v < rowMin) rowMin = v;
      }
      if (rowMin > 2) return 3;
      pp = prev; prev = cur; cur = new Array(lb + 1);
    }
    return Math.min(prev[lb], 3);
  }
  /** Up to `limit` catalog names that are one or two typing mistakes away from the query (swap, missing, extra or wrong letter).
   *  Only meant for searches that found nothing; scans the catalog once with an early-exit distance check. Returns [] for short or oversized queries. */
  async function suggestSimilar(query, limit) {
    limit = limit || 5;
    let q = (query || '').trim();
    if (/[\u0980-\u09FF]/.test(q)) q = romanize(q);
    const fq = norm(q);
    if (fq.length < 3 || fq.length > 30) return [];
    const maxD = fq.length <= 4 ? 1 : 2, seen = new Map();
    const consider = (n, k) => {
      if (!k || k === fq) return;
      const d = editDistance2(fq, k);
      if (d < 1 || d > maxD) return;
      const prevBest = seen.get(k);
      if (!prevBest || d < prevBest.d) seen.set(k, { n, d, k });
    };
    for (const n of curatedNames) consider(n, norm(n.name));
    for (const n of await loadIndex()) consider(n, n.k);
    return [...seen.values()].sort((a, b) => a.d - b.d || !!(b.n.meaning || b.n.origin) - !!(a.n.meaning || a.n.origin) || (b.k[0] === fq[0]) - (a.k[0] === fq[0]) || Math.abs(a.k.length - fq.length) - Math.abs(b.k.length - fq.length) || a.n.name.localeCompare(b.n.name)).slice(0, limit).map(x => x.n);
  }
  // ---------- v2.0.0: recently viewed names (kept in this browser only, never sent anywhere) ----------
  const VIEWED_KEY = 'nameatlas_viewed', VIEWED_MAX = 8, VIEWED_PATH = /^(name|pet-name)\/[^\/\\?#<>"'\s]{1,80}\/$/;
  const validView = x => !!x && typeof x.n === 'string' && x.n.length > 0 && x.n.length <= 60 && !/[\u0000-\u001f<>]/.test(x.n) && typeof x.p === 'string' && VIEWED_PATH.test(x.p);
  /** Up to 8 recently opened name pages, newest first: [{n: 'Aaron', p: 'name/aaron/'}]. Corrupt or hostile stored values are ignored. */
  function getRecentViews() {
    try { const a = JSON.parse(localStorage.getItem(VIEWED_KEY) || '[]'); return Array.isArray(a) ? a.filter(validView).slice(0, VIEWED_MAX).map(x => ({ n: x.n, p: x.p })) : []; } catch (e) { return []; }
  }
  /** Remembers that a name page was opened. `p` is the page path below the site root, e.g. 'name/aaron/'. Silently does nothing if storage is blocked. */
  function recordView(name, p) {
    const item = { n: String(name == null ? '' : name).replace(/\s+/g, ' ').trim(), p: String(p == null ? '' : p) };
    if (!validView(item)) return false;
    try { localStorage.setItem(VIEWED_KEY, JSON.stringify([item, ...getRecentViews().filter(x => x.p !== item.p)].slice(0, VIEWED_MAX))); return true; } catch (e) { return false; }
  }
  function clearRecentViews() { try { localStorage.removeItem(VIEWED_KEY); } catch (e) { /* storage blocked: nothing stored */ } }
  const RECENT_MAX = 8;
  /** Recent search words typed on this device only (localStorage). Anything that is not a short plain string is ignored. */
  function getRecentSearches() {
    try {
      const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length >= 2 && x.length <= 40).slice(0, RECENT_MAX) : [];
    } catch (e) { return []; }
  }
  function addRecentSearch(q) {
    q = String(q || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (q.length < 2) return;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...getRecentSearches().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, RECENT_MAX))); } catch (e) { /* storage unavailable or full: recent searches are optional */ }
  }
  function clearRecentSearches() { try { localStorage.removeItem(RECENT_KEY); } catch (e) { /* ignore */ } }

  /** Resolves a name by id/slug/merged id (or exact name). Resolves null when it does not exist; rejects if a data file could not be loaded. */
  async function getBabyById(id) {
    if (id === null || id === undefined || id === '') return null;
    id = String(id);
    const loaded = findBabyName(id);
    if (loaded && loaded.id === id && loaded.k === undefined) return loaded;   // curated profile with exactly this id
    const key = id.toLowerCase();
    const first = id.charAt(0).toUpperCase();
    // Names that start with a quote mark or non-Latin letter live in OTHER even when their id starts with A-Z
    const order = /[A-Z]/.test(first) ? [first, 'OTHER'] : ['OTHER'];
    const lists = [];
    for (const L of order) {
      const list = await loadBabyShard(L); lists.push(list);
      const hit = list.find(x => x.id === id || x.slug === id) || list.find(x => (x.merged_ids || []).includes(id));
      if (hit) return hit;
    }
    if (loaded) return loaded;   // fall back to a name match only when no record has this id
    for (const list of lists) { const hit = list.find(x => x.name && x.name.toLowerCase() === key); if (hit) return hit; }
    return null;
  }

  // ---------- Filtering ----------
  // Whole catalog in display order (names with a recorded meaning first, then A-Z). Sorted once per data change, not on every filter.
  let sortedCache = null;
  function sortedBase() {
    if (sortedCache && sortedCache.src === babyNames) return sortedCache.list;
    const az = new Intl.Collator('en').compare;
    const list = [...babyNames].sort((a, b) => (!!b.meaning - !!a.meaning) || az(a.name, b.name));
    sortedCache = { src: babyNames, list };
    return list;
  }
  const hasProfile = n => !!((n.themes && n.themes.length) || (n.style && n.style.length) || n.syllables);
  let profiledCache = null;
  function needsProfile(f) { return !!((f.theme && f.theme !== 'all') || (f.style && f.style !== 'all') || f.syllables); }
  /** Tells the UI how far a filter set reaches: theme/style/syllable data exist only for names with a full profile. */
  function filterInfo(filters = {}) {
    if (!profiledCache || profiledCache.src !== babyNames) profiledCache = { src: babyNames, n: babyNames.filter(hasProfile).length };
    return { profileOnly: needsProfile(filters), profiled: profiledCache.n, total: babyNames.length };
  }

  function filterBabyNames(filters = {}) {
    const base = sortedBase();
    let results = base;
    const keep = fn => { results = results.filter(fn); };
    if (filters.gender && filters.gender !== 'all') keep(n => n.gender === filters.gender);
    if (filters.origin && filters.origin !== 'all') {
      const o = String(filters.origin).toLowerCase();
      keep(n => (n.origin && String(n.origin).toLowerCase() === o) || (n.language && String(n.language).toLowerCase().includes(o)));
    }
    const letterIs = (value, wanted) => wanted === 'OTHER' ? !/^[A-Z]$/.test(value || '') : value === wanted;
    if (filters.startsWith && filters.startsWith !== 'all') { const L = String(filters.startsWith).toUpperCase(); keep(n => letterIs(n.startsWith, L)); }
    if (filters.endsWith && filters.endsWith !== 'all') { const L = String(filters.endsWith).toUpperCase(); keep(n => letterIs(n.endsWith, L)); }
    if (filters.length) {
      if (filters.length === 'short') keep(n => n.length <= 4);
      else if (filters.length === 'medium') keep(n => n.length >= 5 && n.length <= 7);
      else if (filters.length === 'long') keep(n => n.length >= 8);
    }
    if (filters.syllables) {
      const syl = parseInt(filters.syllables, 10);
      if (!isNaN(syl)) keep(n => n.syllables === syl);
    }
    if (filters.theme && filters.theme !== 'all') { const t = String(filters.theme).toLowerCase(); keep(n => n.themes && n.themes.includes(t)); }
    if (filters.style && filters.style !== 'all') { const t = String(filters.style).toLowerCase(); keep(n => n.style && n.style.includes(t)); }
    if (filters.query) {
      let raw = String(filters.query);
      if (/[\u0980-\u09FF]/.test(raw)) raw = romanize(raw);
      const q = norm(raw), fq = fold(raw);
      if (q) keep(n => (n.k || (n.k = norm(n.name))).includes(q) ||
        (n.meaning && fold(n.meaning).includes(fq)) || (n.origin && fold(n.origin).includes(fq)));
    }
    return results === base ? [...base] : results;  // never hand out the cached array itself
  }

  function filterPetNames(filters = {}) {
    let results = [...(filters.animal ? getPetNamesByAnimal(filters.animal) : getAllPetNames())];  // copy: sorting/shuffling must not reorder the shared data
    if (filters.gender && filters.gender !== 'all') {
      results = results.filter(n => n.gender === filters.gender || n.gender === 'unisex');
    }
    if (filters.style && filters.style !== 'all') {
      const t = filters.style.toLowerCase();
      results = results.filter(n => n.style && n.style.some(s => String(s).toLowerCase() === t));
    }
    if (filters.startsWith && filters.startsWith !== 'all') {
      results = results.filter(n => n.startsWith === filters.startsWith.toUpperCase());
    }
    if (filters.length) {
      if (filters.length === 'short') results = results.filter(n => n.length <= 4);
      else if (filters.length === 'medium') results = results.filter(n => n.length >= 5 && n.length <= 7);
      else if (filters.length === 'long') results = results.filter(n => n.length >= 8);
    }
    if (filters.query) {
      const q = fold(filters.query);
      results = results.filter(n => fold(n.name).includes(q) || (n.meaning && fold(n.meaning).includes(q)));
    }
    results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
  }

  // ---------- Generators ----------
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function generateBabyNames(opts = {}) {
    let pool = filterBabyNames(opts);
    if (pool.length === 0) return [];  // honest empty result: the page tells the user to broaden filters
    const described = pool.filter(n => n.meaning && n.origin);
    if (described.length >= (opts.count || 8)) pool = described; // generator only suggests names with a known story
    // Shuffle
    shuffle(pool);
    const count = Math.min(opts.count || 8, pool.length);
    return pool.slice(0, count);
  }

  function generatePetNames(opts = {}) {
    let pool = filterPetNames(opts);
    if (pool.length === 0) return [];
    shuffle(pool);
    const count = Math.min(opts.count || 8, pool.length);
    return pool.slice(0, count);
  }

  // ---------- Search ----------
  // Accent/case/whitespace-insensitive key: "  RENÉE " and "renee" match. (Non-decomposing letters such as ø/đ are left as-is.)
  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Approximate Bengali-to-Latin transliteration so Bengali queries can match Latin spellings
  function romanize(t) {
    const C = {'ক':'k','খ':'kh','গ':'g','ঘ':'gh','ঙ':'ng','চ':'ch','ছ':'chh','জ':'j','ঝ':'jh','ঞ':'n','ট':'t','ঠ':'th','ড':'d','ঢ':'dh','ণ':'n','ত':'t','থ':'th','দ':'d','ধ':'dh','ন':'n','প':'p','ফ':'f','ব':'b','ভ':'bh','ম':'m','য':'j','র':'r','ল':'l','শ':'sh','ষ':'sh','স':'s','হ':'h','\u09DC':'r','\u09DD':'rh','\u09DF':'y'};
    const V = {'অ':'a','আ':'a','ই':'i','ঈ':'i','উ':'u','ঊ':'u','ঋ':'ri','এ':'e','ঐ':'oi','ও':'o','ঔ':'ou','া':'a','ি':'i','ী':'i','ু':'u','ূ':'u','ৃ':'ri','ে':'e','ৈ':'oi','ো':'o','ৌ':'ou','ং':'ng','ঃ':'h','ঁ':'','ৎ':'t'};
    const a = Array.from(String(t).normalize('NFC').replace(/\u09AF\u09BC/g,'\u09DF').replace(/\u09A1\u09BC/g,'\u09DC'));
    return a.map((ch, i) => {
      if (ch in V) return V[ch];
      if (!(ch in C)) return ch === '\u09CD' ? '' : ch;
      const n = a[i + 1];
      return C[ch] + (n && (n in C) ? 'a' : '');
    }).join('');
  }

  // ---------- Favorites ----------
  function validFav(f) {
    return f && typeof f === 'object' && typeof f.id === 'string' && f.id.length > 0 && f.id.length <= 120 &&
      (f.type === 'baby' || f.type === 'pet') && typeof f.name === 'string' && f.name.length > 0 && f.name.length <= 80;
  }
  function getFavorites() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(validFav) : [];
    } catch { return []; }
  }
  /** Validate and merge favorites from exported JSON text. Returns {added, skipped} or throws on bad input. */
  function importFavorites(text) {
    if (typeof text !== 'string' || text.length > 500000) throw new Error('File is too large or not text');
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Not valid JSON'); }
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.favorites) ? data.favorites : null);
    if (!list) throw new Error('Expected a NameAtlas favorites export');
    const cur = getFavorites();
    const keys = new Set(cur.map(f => f.type + ':' + f.id));
    let added = 0, skipped = 0;
    for (const f of list.slice(0, 1000)) {
      if (!validFav(f)) { skipped++; continue; }
      const k = f.type + ':' + f.id;
      if (keys.has(k)) { skipped++; continue; }
      keys.add(k); cur.push({ id: f.id, type: f.type, name: f.name }); added++;
    }
    saveFavorites(cur);
    return { added, skipped };
  }

  function saveFavorites(list) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (e) { toast('Storage is unavailable in this browser mode'); }
    updateFavBadge();
  }

  function toggleFavorite(id, type, name) {
    let favs = getFavorites();
    const idx = favs.findIndex(f => f.id === id && f.type === type);
    if (idx >= 0) {
      favs.splice(idx, 1);
      toast(name + ' removed from favorites');
    } else {
      favs.push({ id, type, name, added: Date.now() });
      toast(name + ' added to favorites');
    }
    saveFavorites(favs);
    return idx < 0;
  }

  function isFavorite(id, type) {
    return getFavorites().some(f => f.id === id && f.type === type);
  }

  function updateFavBadge() {
    const badge = document.getElementById('fav-badge');
    if (badge) {
      const count = getFavorites().length;
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  }

  // ---------- Compare ----------
  function getCompareList() {
    try {
      const raw = JSON.parse(localStorage.getItem(COMPARE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(validFav).slice(0, 4) : [];
    } catch { return []; }
  }
  function clearFavorites() { try { localStorage.removeItem(FAV_KEY); } catch (e) { /* storage unavailable */ } updateFavBadge(); }
  function clearCompare() { try { localStorage.removeItem(COMPARE_KEY); } catch (e) { /* storage unavailable */ } updateCompareBadge(); }

  function toggleCompare(id, type, name) {
    let list = getCompareList();
    const idx = list.findIndex(f => f.id === id && f.type === type);
    if (idx >= 0) {
      list.splice(idx, 1);
      toast(name + ' removed from comparison');
    } else {
      if (list.length >= 4) {
        toast('Maximum 4 names for comparison');
        return false;
      }
      list.push({ id, type, name });
      toast(name + ' added to comparison');
    }
    try { localStorage.setItem(COMPARE_KEY, JSON.stringify(list)); } catch (e) { toast('Storage is unavailable in this browser mode'); }
    updateCompareBadge();
    return idx < 0;
  }

  function isCompared(id, type) {
    return getCompareList().some(f => f.id === id && f.type === type);
  }

  function updateCompareBadge() {
    const badge = document.getElementById('compare-badge');
    if (badge) {
      const count = getCompareList().length;
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  }

  // ---------- Render Helpers ----------
  function renderNameCard(name, type = 'baby') {
    const fav = isFavorite(name.id, type);
    const cmp = isCompared(name.id, type);
    const cap = x => x ? String(x).charAt(0).toUpperCase() + String(x).slice(1) : '';
    const genderLabel = cap(name.gender) || 'Unisex';
    const genderClass = 'tag-gender-' + (String(name.gender || 'unisex').toLowerCase().replace(/[^a-z]/g, '') || 'unisex');  // class suffix: letters only; never empty
    const detailPath = type === 'baby'
      ? babyUrl(name)
      : petUrl(name);
    const meaning = name.meaning || 'Meaning not yet verified';
    const rows = [];
    if (type === 'baby') {
      rows.push(['Origin', name.origin || '—']);
      if (name.language && name.language !== name.origin) rows.push(['Language', name.language]);
      const sy = name.syllables ? name.syllables + (name.syllables > 1 ? ' syllables' : ' syllable') : '';
      rows.push(['Length', (name.length || (name.name || '').length) + ' letters' + (sy ? ' · ' + sy : '')]);
    } else {
      rows.push(['Animal', cap(name.animal)]);
      if (name.personality && name.personality.length) rows.push(['Personality', name.personality.slice(0, 3).map(cap).join(', ')]);
    }
    const chips = (name.themes || name.style || []).slice(0, 3);
    const nick = (name.nicknames || []).slice(0, 3);
    return `
      <article class="name-card" data-id="${escapeHtml(name.id)}" data-type="${type}">
        <div class="name-card-header">
          <div>
            <a href="${escapeHtml(detailPath)}" class="name-card-name">${escapeHtml(name.name)}</a>
            ${name.pronunciation ? `<div class="name-card-pronunciation">${escapeHtml(name.pronunciation)}</div>` : ''}
          </div>
          <div class="name-card-actions">
            <button class="btn-fav ${fav ? 'active' : ''}" title="Favorite" data-action="fav" data-id="${escapeHtml(name.id)}" data-type="${type}" data-name="${escapeHtml(name.name)}" aria-label="Favorite ${escapeHtml(name.name)}">${fav ? '♥' : '♡'}</button>
            <button class="btn-compare ${cmp ? 'active' : ''}" title="Compare" data-action="compare" data-id="${escapeHtml(name.id)}" data-type="${type}" data-name="${escapeHtml(name.name)}" aria-label="Compare ${escapeHtml(name.name)}">⇄</button>
          </div>
        </div>
        <p class="name-card-meaning"><span class="nc-label">Meaning</span>${escapeHtml(meaning)}</p>
        <dl class="name-card-facts">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${escapeHtml(r[1])}</dd></div>`).join('')}${nick.length ? `<div><dt>Nicknames</dt><dd>${nick.map(escapeHtml).join(', ')}</dd></div>` : ''}</dl>
        <div class="name-card-meta">
          <span class="tag ${genderClass}">${escapeHtml(genderLabel)}</span>
          ${chips.map(c => `<span class="tag">${escapeHtml(cap(c))}</span>`).join('')}
        </div>
      </article>
    `;
  }

  function bindCardActions(container) {
    if (!container) return;
    // Avoid double-binding the same container
    if (container.dataset.naBound === '1') return;
    container.dataset.naBound = '1';
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const type = btn.dataset.type || 'baby';
      const name = btn.dataset.name || '';
      if (action === 'fav') {
        const active = toggleFavorite(id, type, name);
        btn.classList.toggle('active', active);
        btn.innerHTML = active ? '♥' : '♡';
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      } else if (action === 'compare') {
        const active = toggleCompare(id, type, name);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
  }

  // ---------- Universal Search UI ----------
  function initSearch(inputId, resultsId) {
    const input = document.getElementById(inputId);
    const resultsEl = document.getElementById(resultsId);
    if (!input || !resultsEl) return;

    // opt.partial: only the first-letter segment of the index has been searched so far (see searchProgressive)
    const render = async (hits, q, opt) => {
      if (hits.length === 0 && opt && opt.partial) {   // constrained device: nothing starts with the query and the rest of the catalog was not downloaded
        resultsEl.innerHTML = '<div class="search-result-item" role="presentation"><span class="search-result-meta">No names start with \u201c' + escapeHtml(q) + '\u201d.</span> <a href="#" class="search-result-item" role="option" data-na-full-search><span class="search-result-name">Also search inside names (about 4 MB)</span></a></div>';
        resultsEl.classList.add('open');
        return;
      }
      if (hits.length === 0) {
        if (indexFailed) {
          resultsEl.innerHTML = '<div class="search-result-item" role="presentation"><span class="search-result-meta">The full catalog could not be loaded. Check your connection and type again.</span></div>';
        } else {
          const sims = await suggestSimilar(q, 5);
          if (input.value.trim() !== q) return;
          const did = sims.length
            ? '<div class="search-result-item" role="presentation"><span class="search-result-meta">No names found for \u201c' + escapeHtml(q) + '\u201d. Did you mean:</span></div>'
              + sims.map(n => '<a href="' + escapeHtml(babyUrl(n)) + '" class="search-result-item" role="option"><div><div class="search-result-name">' + escapeHtml(n.name) + '</div><div class="search-result-meta">' + escapeHtml([n.gender, n.origin].filter(Boolean).join(' \u00b7 ')) + '</div></div></a>').join('')
            : '<div class="search-result-item" role="presentation"><span class="search-result-meta">No names found. Check the spelling or try fewer letters.</span></div>';
          resultsEl.innerHTML = did
            + '<a href="' + escapeHtml(siteUrl('pages/baby-names.html')) + '" class="search-result-item" role="option"><div class="search-result-name">Browse all baby names</div></a>'
            + '<a href="' + escapeHtml(siteUrl('origins/index.html')) + '" class="search-result-item" role="option"><div class="search-result-name">Browse names by origin</div></a>';
        }
        resultsEl.classList.add('open');
        return;
      }
      let didYou = '';
      if (!indexFailed && !(opt && opt.partial) && hits[0].score < 70) {   // only fuzzy / substring / meaning matches: offer likely corrections first
        const top = new Set(hits.slice(0, 5).map(h => norm(h.item.name)));
        const sims = (await suggestSimilar(q, 3)).filter(n => !top.has(norm(n.name)));
        if (input.value.trim() !== q) return;
        if (sims.length) didYou = '<div class="search-result-item" role="presentation"><span class="search-result-meta">Did you mean:</span></div>'
          + sims.map(n => '<a href="' + escapeHtml(babyUrl(n)) + '" class="search-result-item" role="option"><div><div class="search-result-name">' + escapeHtml(n.name) + '</div><div class="search-result-meta">' + escapeHtml([n.gender, n.origin].filter(Boolean).join(' \u00b7 ')) + '</div></div></a>').join('');
      }
      const partial = indexFailed ? '<div class="search-result-item" role="presentation"><span class="search-result-meta">The full catalog could not be loaded, so results may be incomplete. Type again to retry.</span></div>' : '';
      resultsEl.innerHTML = didYou + partial + hits.map(h => {
        const n = h.item;
        const path = h.type === 'baby'
          ? babyUrl(n)
          : petHitUrl(n);
        const meta = h.type === 'baby'
          ? [n.gender, n.origin, n.meaning].filter(Boolean).join(' · ')
          : [n.animal || 'pet', n.meaning].filter(Boolean).join(' · ');
        return `
          <a href="${escapeHtml(path)}" class="search-result-item" role="option">
            <div>
              <div class="search-result-name">${escapeHtml(n.name)}</div>
              <div class="search-result-meta">${escapeHtml(meta)}</div>
            </div>
          </a>
        `;
      }).join('') + ((opt && opt.partial && opt.constrained)
        ? '<div class="search-result-item" role="presentation"><span class="search-result-meta">Showing names that start with your search.</span> <a href="#" class="search-result-item" role="option" data-na-full-search><span class="search-result-name">Also search inside names (about 4 MB)</span></a></div>' : '');
      resultsEl.classList.add('open');
    };

    const doSearch = debounce(async () => {
      const q = input.value.trim();
      if (!q) {
        resultsEl.classList.remove('open');
        resultsEl.innerHTML = '';
        return;
      }
      if (!dataLoaded) {  // first search on a lightweight page: show a visible loading state while data downloads
        resultsEl.innerHTML = '<div class="search-result-item" role="presentation"><span class="search-result-meta">Loading names…</span></div>';
        resultsEl.classList.add('open');
      }
      await loadAllData();
      if (input.value.trim() !== q) return;  // user kept typing: a newer search will render
      let r = await searchProgressive(q);
      if (input.value.trim() !== q) return;
      if (!r.complete) {
        const strong = r.hits.length > 0 && r.hits[0].score > 70;
        if (strong || r.constrained) {                    // show the fast first-letter result at once ...
          await render(r.hits, q, { partial: true, constrained: r.constrained });
          if (r.constrained || input.value.trim() !== q) return;   // ... and, unless Save-Data / 2G / low memory, upgrade it to the complete one
          const full = await r.more();
          if (input.value.trim() === q) await render(full, q, {});
          return;
        }
        r = { hits: await r.more() };                     // nothing strong yet: wait for the complete result instead of claiming "no match"
        if (input.value.trim() !== q) return;
      }
      await render(r.hits, q, {});
    }, 200);

    // Combobox semantics + arrow-key navigation (verified gap: suggestions were mouse/touch only)
    resultsEl.addEventListener('click', async (e) => {   // constrained devices: the user opts in to downloading the rest of the index
      const b = e.target.closest ? e.target.closest('[data-na-full-search]') : null;
      if (!b) return;
      e.preventDefault();
      const q = input.value.trim();
      b.setAttribute('aria-disabled', 'true'); b.querySelector('.search-result-name').textContent = 'Searching all names…';
      const full = await searchLarge(q);
      if (input.value.trim() === q) await render(full, q, {});
    });
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', resultsId);
    resultsEl.setAttribute('role', 'listbox');
    const items = () => Array.from(resultsEl.querySelectorAll('a.search-result-item'));
    const setActive = (i) => {
      const list = items();
      list.forEach((a, k) => { a.classList.toggle('is-active', k === i); a.id = a.id || (resultsId + '-opt-' + k); a.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      if (i >= 0 && list[i]) { input.setAttribute('aria-activedescendant', list[i].id); list[i].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const live = document.createElement('div');   // announcements live OUTSIDE the listbox (a listbox may only contain options)
    live.className = 'sr-only'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
    if (resultsEl.parentNode && resultsEl.parentNode.insertBefore) resultsEl.parentNode.insertBefore(live, resultsEl.nextSibling);
    new MutationObserver(() => {
      const n = resultsEl.querySelectorAll('a.search-result-item:not([data-na-full-search]):not([data-na-clear-recent])').length;
      live.textContent = !resultsEl.classList.contains('open') ? '' : (n ? n + ' suggestions. Use the up and down arrow keys to review them.' : (resultsEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140));
    }).observe(resultsEl, { childList: true, attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => {
      input.setAttribute('aria-expanded', resultsEl.classList.contains('open') ? 'true' : 'false');
      if (!resultsEl.classList.contains('open')) input.removeAttribute('aria-activedescendant');
    }).observe(resultsEl, { attributes: true, attributeFilter: ['class'] });
    const showRecent = () => {
      const rec = getRecentSearches();
      if (!rec.length || input.value.trim()) return;
      resultsEl.innerHTML = '<div class="search-result-item" role="presentation"><span class="search-result-meta">Recent searches on this device</span></div>'
        + rec.map(x => '<a href="' + escapeHtml(siteUrl('pages/baby-names.html?q=' + encodeURIComponent(x))) + '" class="search-result-item" role="option"><div class="search-result-name">' + escapeHtml(x) + '</div></a>').join('')
        + '<a href="#" class="search-result-item" role="option" data-na-clear-recent="1"><span class="search-result-name">Clear recent searches</span></a>';
      resultsEl.classList.add('open');
    };
    resultsEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-na-clear-recent]')) { e.preventDefault(); clearRecentSearches(); resultsEl.classList.remove('open'); resultsEl.innerHTML = ''; return; }
      if (e.target.closest('a.search-result-item') && input.value.trim()) addRecentSearch(input.value);
    });
    input.addEventListener('input', doSearch);
    input.addEventListener('focus', () => { if (input.value.trim()) doSearch(); else showRecent(); });
    document.addEventListener('click', (e) => {
      if (!input.contains(e.target) && !resultsEl.contains(e.target)) {
        resultsEl.classList.remove('open');
      }
    });
    input.addEventListener('keydown', (e) => {
      const list = items();
      const cur = list.findIndex(a => a.classList.contains('is-active'));
      if (e.key === 'Escape') {
        resultsEl.classList.remove('open');
        input.blur();
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) {
        e.preventDefault();
        resultsEl.classList.add('open');
        const next = e.key === 'ArrowDown' ? (cur + 1) % list.length : (cur <= 0 ? list.length - 1 : cur - 1);
        setActive(next);
      } else if (e.key === 'Enter' && cur >= 0 && list[cur]) {
        e.preventDefault();
        if (list[cur].hasAttribute('data-na-full-search') || list[cur].hasAttribute('data-na-clear-recent')) { list[cur].click(); return; }   // action rows, not pages
        if (input.value.trim()) addRecentSearch(input.value);
        window.location.href = list[cur].href;
      }
    });
  }

  // ---------- Progressive rendering (keeps huge result sets fast) ----------
  function renderProgressive(container, items, type, pageSize, moreBtnId) {
    pageSize = pageSize || 48;
    let shown = 0;
    container.innerHTML = '';
    let btn = document.getElementById(moreBtnId || 'na-more');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = moreBtnId || 'na-more';
      btn.type = 'button';
      btn.className = 'btn btn-outline load-more';
      container.insertAdjacentElement('afterend', btn);
    }
    const next = () => {
      const slice = items.slice(shown, shown + pageSize);
      container.insertAdjacentHTML('beforeend', slice.map(n => renderNameCard(n, type)).join(''));
      shown += slice.length;
      btn.style.display = shown < items.length ? '' : 'none';
      btn.textContent = 'Show more (' + (items.length - shown).toLocaleString() + ' remaining)';
    };
    btn.onclick = next;
    next();
    bindCardActions(container);
  }

  // ---------- Alphabet ----------
  function renderAlphabet(containerId, activeLetter, onClick) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    el.innerHTML = letters.map(l =>
      `<button type="button" class="${l === activeLetter ? 'active' : ''}" data-letter="${l}">${l}</button>`
    ).join('') + `<button type="button" class="${!activeLetter || activeLetter === 'all' ? 'active' : ''}" data-letter="all">All</button>`;
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-letter]');
      if (!btn) return;
      el.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (onClick) onClick(btn.dataset.letter);
    });
  }

  // ---------- Init ----------
  function initCommon() {
    updateFavBadge();
    updateCompareBadge();
    // Mobile menu
    const toggle = document.getElementById('mobile-toggle');
    const menu = document.getElementById('mobile-menu');
    const closeBtn = document.getElementById('mobile-close');
    if (toggle && menu) {
      // Dialog semantics, focus move/trap/restore and Escape to close (verified gap: Escape did nothing, focus stayed behind the menu)
      toggle.setAttribute('aria-controls', 'mobile-menu');
      toggle.setAttribute('aria-expanded', 'false');
      menu.setAttribute('role', 'dialog');
      menu.setAttribute('aria-modal', 'true');
      if (!menu.getAttribute('aria-label')) menu.setAttribute('aria-label', 'Site menu');
      const focusables = () => Array.from(menu.querySelectorAll('a[href], button:not([disabled])')).filter(el => el.offsetParent !== null);
      const closeMenu = (restore) => {
        menu.classList.remove('open');
        document.body.style.overflow = '';
        toggle.setAttribute('aria-expanded', 'false');
        if (restore) toggle.focus();
      };
      toggle.addEventListener('click', (e) => {
        e.preventDefault();
        menu.classList.add('open');
        document.body.style.overflow = 'hidden';
        toggle.setAttribute('aria-expanded', 'true');
        const f = focusables(); if (f.length) f[0].focus();
      });
      menu.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); return; }
        if (e.key !== 'Tab') return;
        const f = focusables(); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      if (closeBtn) closeBtn.addEventListener('click', (e) => { e.preventDefault(); closeMenu(true); });
      menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => closeMenu(false)));
    }
    // Ensure tool buttons are type=button (avoid accidental form submit)
    document.querySelectorAll('button.btn, button.btn-icon, button.mobile-toggle').forEach(b => {
      if (!b.getAttribute('type')) b.setAttribute('type', 'button');
    });
  }


  // ---------- Recommendations ----------
  function recommendSimilar(nameOrId, type, limit) {
    limit = limit || 8;
    let source;
    if (type === 'pet') {
      source = findPetName(nameOrId) || getAllPetNames().find(n => n.name.toLowerCase() === String(nameOrId).toLowerCase());
      if (!source) return [];
      const pool = getAllPetNames().filter(n => n.id !== source.id);
      return pool.map(n => {
        let score = 0;
        if (n.animal === source.animal) score += 4;
        if (n.gender === source.gender) score += 1;
        const styles = new Set(source.style || []);
        (n.style || []).forEach(s => { if (styles.has(s)) score += 2; });
        if (Math.abs((n.length || 0) - (source.length || 0)) <= 1) score += 1;
        if (n.startsWith === source.startsWith) score += 1;
        return { item: n, score, type: 'pet' };
      }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
    }
    source = findBabyName(nameOrId);
    if (!source) return [];
    return babyNames.filter(n => n.id !== source.id).map(n => {
      let score = 0;
      if (n.origin === source.origin) score += 3;
      if (n.gender === source.gender) score += 1;
      if (n.language === source.language) score += 1;
      const themes = new Set(source.themes || []);
      (n.themes || []).forEach(t => { if (themes.has(t)) score += 2; });
      const styles = new Set(source.style || []);
      (n.style || []).forEach(s => { if (styles.has(s)) score += 1; });
      if (Math.abs((n.length || 0) - (source.length || 0)) <= 1) score += 1;
      if (Math.abs((n.syllables || 0) - (source.syllables || 0)) === 0) score += 1;
      if (n.startsWith === source.startsWith) score += 1;
      if (n.endsWith === source.endsWith) score += 1;
      return { item: n, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
  }

  function recommendSiblingPairs(nameOrId, limit) {
    limit = limit || 6;
    const source = findBabyName(nameOrId);
    if (!source) return [];
    const sameOrigin = babyNames.filter(n => n.id !== source.id && n.origin === source.origin);
    const sameTheme = babyNames.filter(n => {
      if (n.id === source.id) return false;
      const a = new Set(source.themes || []);
      return (n.themes || []).some(t => a.has(t));
    });
    const pool = [...sameOrigin, ...sameTheme];
    const seen = new Set();
    const out = [];
    for (const n of pool) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      // Prefer different gender for classic sibling pairing, but allow unisex
      out.push({ first: source, second: n });
      if (out.length >= limit) break;
    }
    return out;
  }

  function suggestMiddleNames(firstNameId, limit) {
    limit = limit || 8;
    const first = findBabyName(firstNameId);
    if (!first) return [];
    // Prefer different length, shared origin or complementary style, avoid same start letter
    return babyNames.filter(n => {
      if (n.id === first.id) return false;
      if (n.gender !== first.gender && n.gender !== 'unisex' && first.gender !== 'unisex') return false;
      return true;
    }).map(n => {
      let score = 0;
      if (n.origin === first.origin) score += 2;
      if (n.startsWith !== first.startsWith) score += 2; // flow
      if (Math.abs((n.length || 5) - (first.length || 5)) >= 2) score += 1;
      if ((n.syllables || 2) !== (first.syllables || 2)) score += 1;
      const themes = new Set(first.themes || []);
      (n.themes || []).forEach(t => { if (themes.has(t)) score += 1; });
      return { item: n, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.item);
  }



    // Public API
  return {
    loadAllData,
    loadFullCatalog,
    loadIndex,
    getIndexStatus,
    filterInfo,
    clearFavorites,
    clearCompare,
    romanize,
    loadHomeData,
    fold,
    getAllBabyNames,
    getAllPetNames,
    getPetNamesByAnimal,
    getCollections,
    findBabyName,
    findPetName,
    filterBabyNames,
    filterPetNames,
    generateBabyNames,
    generatePetNames,
    getFavorites,
    toggleFavorite,
    isFavorite,
    getCompareList,
    toggleCompare,
    isCompared,
    renderNameCard,
    bindCardActions,
    initSearch,
    renderAlphabet,
    initCommon,
    escapeHtml,
    toast,
    copyText,
    shareLink,
    debounce,
    getBase,
    siteUrl,
    recommendSimilar,
    recommendSiblingPairs,
    suggestMiddleNames,
    renderProgressive,
    importFavorites,
    babyUrl,
    loadBabyShard,
    searchLarge,
    searchProgressive,
    petUrl,
    petHitUrl,
    near,
    editDistance2,
    getRecentViews,
    recordView,
    clearRecentViews,
    loadSegment,
    segKey,
    suggestSimilar,
    getRecentSearches,
    addRecentSearch,
    clearRecentSearches,
    getBabyById
  };
})();

// Auto-init common UI
document.addEventListener('DOMContentLoaded', () => {
  NameAtlas.initCommon();
});
;(function(){var s=document.currentScript;if(!s||!('serviceWorker' in navigator))return;var b=new URL('../',s.src);var l=document.createElement('link');l.rel='manifest';l.href=new URL('manifest.webmanifest',b);if(!document.querySelector('link[rel=manifest]'))document.head.appendChild(l);navigator.serviceWorker.register(new URL('sw.js',b)).catch(function(){});})();

// v2.0.0: honest connectivity and update notices (text only, no data fetched). While offline the visitor is told that saved pages may be older or
// incomplete; when a new service worker takes over an already-controlled page, the visitor is offered a reload (never forced).
;(function(){
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.addEventListener !== 'function' || !document.body || typeof document.body.insertBefore !== 'function' || !document.createElement) return;   // no DOM (unit-test harness, workers): nothing to show
  function banner(id, text, btn) {
    if (document.getElementById(id)) return;
    var d = document.createElement('div'); d.id = id; d.className = 'na-banner'; d.setAttribute('role', 'status');
    var sp = document.createElement('span'); sp.textContent = text; d.appendChild(sp);
    if (btn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'na-banner-btn'; b.textContent = btn.label; b.addEventListener('click', btn.run); d.appendChild(b); }
    document.body.insertBefore(d, document.body.firstChild);
  }
  function unbanner(id) { var e = document.getElementById(id); if (e && e.parentNode) e.parentNode.removeChild(e); }
  function offlineCheck() {
    if (navigator.onLine === false) banner('na-offline', 'You are offline. You are viewing saved pages: names, search results and counts may be older or incomplete until you reconnect.');
    else unbanner('na-offline');
  }
  window.addEventListener('offline', offlineCheck); window.addEventListener('online', offlineCheck); offlineCheck();
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {   // a worker already controlled this page, so a change of controller means an update, not a first install
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      banner('na-update', 'A new version of NameAtlas is ready.', { label: 'Reload', run: function () { location.reload(); } });
    });
  }
})();

// v2.0.0: record the name page being read, and show the "Recently viewed" list on the home page (this device only).
;(function(){
  if (typeof document === 'undefined' || typeof window === 'undefined' || !window.location || typeof document.addEventListener !== 'function') return;
  document.addEventListener('DOMContentLoaded', function () {
    var NA = (typeof NameAtlas !== 'undefined') ? NameAtlas : null; if (!NA || !NA.recordView) return;   // NameAtlas is a top-level const, not a window property
    var rel = ''; try { rel = decodeURIComponent(window.location.pathname).slice(decodeURIComponent(new URL(NA.siteUrl ? NA.siteUrl('') : '/', window.location.href).pathname).length); } catch (e) { return; }
    var h1 = document.querySelector('main h1.detail-name');
    if (h1 && /^(name|pet-name)\//.test(rel)) NA.recordView(h1.textContent, rel);
    var sec = document.getElementById('recent-viewed'), list = document.getElementById('recent-viewed-list'); if (!sec || !list) return;
    var draw = function () {
      var items = NA.getRecentViews(); list.textContent = '';
      items.forEach(function (it) { var li = document.createElement('li'), a = document.createElement('a'); a.href = NA.siteUrl(it.p.split('/').map(encodeURIComponent).join('/')); a.textContent = it.n; li.appendChild(a); list.appendChild(li); });
      sec.hidden = items.length === 0;
    };
    var clr = document.getElementById('recent-viewed-clear'); if (clr) clr.addEventListener('click', function () { NA.clearRecentViews(); draw(); });
    draw();
  });
})();

// Contact form: the page CSP (form-action 'self') blocks a native mailto: submit, and a native GET would also turn spaces into "+".
document.addEventListener('submit', e => {
  const f = e.target, to = f.getAttribute('action') || '';
  if (!to.startsWith('mailto:')) return;
  const subject = f.elements.subject, body = f.elements.body;
  if (!subject || !body) return;
  e.preventDefault();
  location.href = to + '?subject=' + encodeURIComponent(subject.value) + '&body=' + encodeURIComponent(body.value);
});

// Detail pages share one HTML file: point the canonical at the record being shown.
document.addEventListener('DOMContentLoaded', () => {
  const link = document.querySelector('link[rel="canonical"]'), id = new URLSearchParams(location.search).get('id');
  if (link && id && /\/(pet-)?name\.html$/.test(location.pathname)) link.href = link.href.split('?')[0] + '?id=' + encodeURIComponent(id);
});

/* Light / dark / system switch. The stylesheet follows prefers-color-scheme; this rewrites those media queries to force a theme. */
(function () {
  if (typeof document === 'undefined' || !document.styleSheets) return;
  const KEY = 'nameatlas_theme', MODES = ['system', 'light', 'dark'], rules = [];
  let mode = 'system';
  try { const v = localStorage.getItem(KEY); if (MODES.includes(v)) mode = v; } catch (e) { /* storage unavailable */ }
  function collect() {
    for (const sheet of document.styleSheets) {
      try { for (const r of sheet.cssRules) if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) rules.push([r, r.media.mediaText]); } catch (e) { /* cross-origin sheet */ }
    }
  }
  function apply() {
    rules.forEach(([r, original]) => { r.media.mediaText = mode === 'dark' ? 'screen' : mode === 'light' ? 'not all' : original; });
    document.documentElement.style.colorScheme = mode === 'system' ? '' : mode;
  }
  function start() {
    collect(); apply();
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-theme-toggle', '');
    const label = () => { b.textContent = 'Theme: ' + mode; };
    b.addEventListener('click', () => { mode = MODES[(MODES.indexOf(mode) + 1) % 3]; try { localStorage.setItem(KEY, mode); } catch (e) { /* ignore */ } apply(); label(); });
    label(); const host = document.querySelector('.footer .container'); if (host) host.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
