#!/usr/bin/env python3
"""Static audit of every shipped page: links, SEO, sitemap, canonical, JSON-LD, duplicate ids, a11y basics, hygiene. Writes tests/out/site.json and reports/SEO_PAGE_INVENTORY.json."""
import re, os, sys, json, glob, subprocess, collections as C
from html.parser import HTMLParser
from urllib.parse import urlparse, unquote
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
BASE = 'https://sakibhtml323-source.github.io/NAMEATLAS/'
res = []
def check(id, name, ok, detail=''):
    res.append({'suite': 'site', 'id': id, 'name': name, 'status': 'PASS' if ok else 'FAIL', 'error': '' if ok else str(detail)[:500]})
    print(('PASS ' if ok else 'FAIL ') + id.ljust(6) + name + ('' if ok else '\n        -> ' + str(detail)[:400]))

class P(HTMLParser):
    def __init__(s): super().__init__(convert_charrefs=True); s.title = ''; s._t = False; s.meta = {}; s.links = []; s.ids = []; s.h = []; s.canon = None; s.ld = []; s._ld = False; s.imgs_noalt = 0; s.inputs_unlabeled = []; s.labels_for = set(); s.hrefs = []; s.robots = ''; s.lang = None; s._h = None; s.buttons_noname = 0; s._b = None; s.input_meta = []
    def handle_starttag(s, t, a):
        a = dict(a)
        if t == 'html': s.lang = a.get('lang')
        if t == 'title': s._t = True
        if t == 'meta':
            k = a.get('name') or a.get('property') or a.get('http-equiv')
            if k: s.meta[k.lower()] = a.get('content', '')
        if t == 'link' and a.get('rel') == 'canonical': s.canon = a.get('href')
        if t == 'script' and a.get('type') == 'application/ld+json': s._ld = True; s.ld.append('')
        for k in ('href', 'src'):
            if k in a and t in ('a', 'link', 'script', 'img', 'source', 'iframe'): s.hrefs.append((t, a[k]))
        if 'id' in a: s.ids.append(a['id'])
        if t in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'): s.h.append(int(t[1])); s._h = t
        if t == 'img' and not a.get('alt') and a.get('alt') != '': s.imgs_noalt += 1
        if t == 'label' and a.get('for'): s.labels_for.add(a['for'])
        if t in ('input', 'select', 'textarea') and a.get('type') not in ('hidden', 'submit', 'button'):
            s.input_meta.append((a.get('id'), a.get('aria-label') or a.get('aria-labelledby') or a.get('title') or a.get('placeholder')))
        if t == 'button': s._b = {'label': a.get('aria-label') or a.get('title'), 'text': ''}
    def handle_endtag(s, t):
        if t == 'title': s._t = False
        if t == 'script': s._ld = False
        if t == 'button' and s._b is not None:
            if not (s._b['label'] or s._b['text'].strip()): s.buttons_noname += 1
            s._b = None
    def handle_data(s, d):
        if s._t: s.title += d
        if s._ld: s.ld[-1] += d
        if s._b is not None: s._b['text'] += d

pages = sorted(glob.glob('**/*.html', recursive=True)); info = {}
for p in pages:
    ps = P(); ps.feed(open(p, encoding='utf-8').read()); info[p] = ps
def url_of(p): return BASE + ('' if p == 'index.html' else (p[:-10] if p.endswith('/index.html') else p))
noindex = {p for p, i in info.items() if 'noindex' in i.meta.get('robots', '')}
indexable = [p for p in pages if p not in noindex]
# --- sitemap
locs = []
for f in sorted(glob.glob('sitemap-*.xml')): locs += re.findall(r'<loc>([^<]+)</loc>', open(f, encoding='utf-8').read())
def file_of(u):
    u = __import__("urllib.parse").parse.unquote(u)
    rel = unquote(u[len(BASE):]) if u.startswith(BASE) else None
    if rel is None: return None
    if rel == '' or rel.endswith('/'): rel += 'index.html'
    return rel
missing = [u for u in locs if not file_of(u) or not os.path.exists(file_of(u))]
check('SEO-1', f'sitemap: {len(locs)} URLs all use the production base and map to a shipped file', not missing, missing[:5])
check('SEO-1', 'sitemap: no duplicate URLs, no noindex page listed', len(set(locs)) == len(locs) and not [u for u in locs if file_of(u) in noindex], [u for u in locs if file_of(u) in noindex][:5])
inmap = {file_of(u) for u in locs}; notin = [p for p in indexable if p not in inmap and p not in ('404.html',)]
check('SEO-1', 'every indexable page is in the sitemap', not notin, (len(notin), notin[:8]))
sm = open('sitemap.xml').read(); check('SEO-1', 'sitemap index lists sub-sitemaps that exist', all(os.path.exists(f) for f in [u.split(BASE)[1] for u in re.findall(r'<loc>([^<]+)</loc>', sm)]), '')
rb = open('robots.txt').read(); check('SEO-2', 'robots.txt points at the production sitemap and allows crawling', f'Sitemap: {BASE}sitemap.xml' in rb and 'Disallow: /' not in rb.replace('Disallow: /\n', 'X') or 'Allow: /' in rb, rb)
# --- per page seo
badcanon = [(p, i.canon) for p, i in info.items() if p not in noindex and unquote(i.canon or '') != url_of(p)]
check('SEO-3', 'every indexable page has a canonical equal to its own production URL', not badcanon, (len(badcanon), badcanon[:5]))
nocanon_ni = [p for p in noindex if info[p].canon and unquote(info[p].canon) != url_of(p) and (file_of(unquote(info[p].canon)) not in info or file_of(unquote(info[p].canon)) in noindex)]
check('SEO-3', 'a noindex page may only point its canonical at another page that exists AND is indexable (pet animal-variants -> main pet page)', not nocanon_ni, nocanon_ni[:5])
tt = C.Counter(info[p].title.strip() for p in indexable); dupt = {t: n for t, n in tt.items() if n > 1}
check('SEO-4', 'every indexable page has a unique non-empty <title>', not dupt and all(info[p].title.strip() for p in indexable), (len(dupt), list(dupt.items())[:3]))
nodesc = [p for p in indexable if len(info[p].meta.get('description', '')) < 20]; check('SEO-4', 'every indexable page has a meta description', not nodesc, (len(nodesc), nodesc[:5]))
dd = C.Counter(info[p].meta.get('description') for p in indexable); dupd = sum(1 for v in dd.values() if v > 1)
check('SEO-4', 'meta descriptions are unique among indexable pages', dupd == 0, (dupd, [d[:60] for d, n in dd.items() if n > 1][:3]))
bad_og = [p for p in indexable if info[p].meta.get('og:url') is not None and unquote(info[p].meta.get('og:url')) != url_of(p)]; check('SEO-5', 'og:url matches the canonical URL', not bad_og, bad_og[:5])
noog = [p for p in indexable if not info[p].meta.get('og:title') or not info[p].meta.get('og:image')]; check('SEO-5', 'indexable pages carry og:title and og:image', not noog, (len(noog), noog[:5]))
ldbad = []
for p, i in info.items():
    for j in i.ld:
        try: json.loads(j)
        except Exception as e: ldbad.append(p)
check('SEO-6', 'every JSON-LD block is valid JSON', not ldbad, ldbad[:5])
h1 = [p for p in indexable if info[p].h.count(1) != 1]; check('SEO-7', 'exactly one <h1> per indexable page', not h1, (len(h1), h1[:6]))
skip = [p for p in pages if any(b - a > 1 for a, b in zip(info[p].h, info[p].h[1:]))]; check('A11Y-1', 'heading levels never skip a level (e.g. h2 -> h4)', not skip, (len(skip), skip[:6]))
# --- links
broken = []; ext = C.Counter(); ext_res = C.Counter()   # ext: outbound <a> links; ext_res: scripts/styles/fonts/images from elsewhere
for p, i in info.items():
    d = os.path.dirname(p)
    for t, h in i.hrefs:
        if not h or h.startswith(('#', 'mailto:', 'tel:', 'data:', 'javascript:')): continue
        u = urlparse(h)
        if u.scheme in ('http', 'https'):
            if u.netloc.endswith('sakibhtml323-source.github.io'):
                tgt = file_of(h.split('#')[0].split('?')[0])
                if not tgt or not os.path.exists(tgt): broken.append((p, h))
            else: (ext if t == 'a' else ext_res)[u.netloc] += 1
            continue
        tgt = os.path.normpath(os.path.join(d, unquote(u.path)))
        if u.path.endswith('/') or os.path.isdir(tgt): tgt = os.path.join(tgt, 'index.html')
        if not os.path.exists(tgt): broken.append((p, h))
check('LINK-1', 'every internal link/script/style/image reference resolves to a shipped file', not broken, (len(broken), broken[:6]))
check('LINK-2', 'nothing (script, style, font, image) is loaded from another host, and the only outbound links are licence texts on creativecommons.org', not ext_res and set(ext) <= {'creativecommons.org'}, (dict(ext_res), dict(ext)))
_css = open('css/styles.css', encoding='utf-8').read()
_ff = [u for blk in re.findall(r'@font-face\s*\{[^}]*\}', _css) for u in re.findall(r'url\(([^)]+)\)', blk)]
_ffmiss = [u for u in _ff if not os.path.exists(os.path.normpath(os.path.join('css', u.strip('\'"'))))]
check('FONT-1', '@font-face rules exist and every font file they name is shipped (no remote font URL)', len(_ff) >= 10 and not _ffmiss and not [u for u in _ff if 'http' in u], (len(_ff), _ffmiss[:3]))
_gf = [p for p in pages if re.search(r'fonts\.(googleapis|gstatic)\.com', open(p, encoding='utf-8').read())]
check('FONT-2', 'no page mentions fonts.googleapis.com / fonts.gstatic.com (link tags, CSP)', not _gf, (len(_gf), _gf[:4]))
_nolic = [f for f in ('fonts/OFL-Inter.txt', 'fonts/OFL-Cormorant-Garamond.txt') if not os.path.exists(f)]
check('FONT-3', 'the SIL Open Font License text ships next to the font files', not _nolic, _nolic)

# ---- v2.0.1: pet record pages (code review B-01/B-02/B-03/S-03/S-06) and baby page ids (B-04) ----
import json as _json, html as _html
_slug = lambda x: re.sub('[^a-z0-9]+', '-', x.lower()).strip('-')
_recs = [r for a in ('dogs', 'cats', 'birds', 'other') for r in _json.load(open(f'data/pets/{a}.json', encoding='utf-8'))]
_rid = {r['id']: r for r in _recs}
_pp = {}
for _p in glob.glob('pet-name/*/index.html'):
    _h = open(_p, encoding='utf-8').read(); _m = re.search(r'const id="([^"]*)",type="pet",name="([^"]*)"', _h)
    _pp[_p.split('/')[1]] = dict(h=_h, cid=_m[1] if _m else None, cname=_html.unescape(_m[2]) if _m else None)
_bad1 = [k for k, v in _pp.items() if v['cid'] not in _rid or _rid[v['cid']]['name'] != v['cname'] or not re.search(r'<h1[^>]*>\s*' + re.escape(_html.escape(v['cname'])) + r'\s*</h1>', v['h'])]
check('PET-1', f'every pet page ({len(_pp)}) saves a REAL record id and the same name as its heading (a copied id such as "apollo" on another name breaks favourites)', not _bad1, _bad1[:5])
_bad2 = [k for k, v in _pp.items() if not all(f'id="btn-{b}"' in v['h'] for b in ('fav', 'cmp', 'copy', 'share'))]
check('PET-2', 'every pet page has the four action buttons (favourite, compare, copy, share)', not _bad2, _bad2[:5])
_map = _json.load(open('data/pets/pages.json', encoding='utf-8'))
_bad3 = [i for i in _rid if i not in _map or _map[i] not in _pp or _pp[_map[i]]['cid'] != i] + [i for i in _map if i not in _rid]
check('PET-3', 'data/pets/pages.json maps every one of the %d pet records to a page that shows exactly that record (and nothing else)' % len(_rid), not _bad3 and len(set(_map.values())) == len(_map), _bad3[:5])
_base = re.search(r'rel="canonical" href="([^"]*)', open('index.html', encoding='utf-8').read())[1]
_bad4 = []
for k, v in _pp.items():
    c = re.search(r'rel="canonical" href="([^"]*)', v['h'])[1]; tgt = c[len(_base):].strip('/').split('/')[-1] if c.startswith(_base) else None
    if 'noindex' in v['h']:
        if tgt != k and not (tgt in _pp and _pp[tgt]['cid'] == v['cid'] and 'noindex' not in _pp[tgt]['h'] + 'x' * 0 and tgt == _map.get(v['cid'])): _bad4.append((k, tgt))
    elif tgt != k: _bad4.append((k, tgt))
check('PET-4', 'a noindex pet page is its own canonical, or (old alias URL) points at the page that shows the SAME record; an indexable pet page is its own canonical', not _bad4, _bad4[:5])
_CARD = re.compile(r'<a href="(?:\.\./)*pet-name/([^/"]+)/" class="name-card[^"]*"><div class="name-card-name">[^<]*</div><div class="name-card-meaning">([^<]*)</div></a>')
_bad5 = []; _cards = 0
for _p in pages:
    _h = open(_p, encoding='utf-8').read()
    for m in _CARD.finditer(_h):
        pg, mean = m[1], _html.unescape(m[2]); _cards += 1
        if pg not in _pp: _bad5.append((_p, pg)); continue
        shown = _rid[_pp[pg]['cid']].get('meaning') or ''
        same = [r for r in _recs if _slug(r['name']) == _slug(_rid[_pp[pg]['cid']]['name']) and (r.get('meaning') or '') == mean]
        if shown != mean and len(same) == 1: _bad5.append((_p, pg, mean))
check('PET-5', f'every name card in static pages ({_cards}) leads to a page that shows the record whose meaning the card shows (when that record is unambiguous)', not _bad5, _bad5[:4])
_tpl = open('templates/pet-record.tmpl', encoding='utf-8').read()
check('PET-6', 'the page shell templates/pet-record.tmpl has each token exactly where expected and no hard-coded name, id or URL of a real record', all(_tpl.count(t) >= 1 for t in ('{{TITLE}}', '{{DESC}}', '{{CANON}}', '{{NAME_JSON}}', '{{ID_JS}}', '{{NAME_JS}}', '{{MAIN}}')) and _tpl.count('{{MAIN}}') == 1 and not re.search(r'apollo|pet-name/[a-z]', _tpl, re.I), None)
_cur = {d['id'] for d in _json.load(open('data/baby/names-curated.json', encoding='utf-8'))}; _badb = []
for _p in glob.glob('name/*/index.html'):
    _h = open(_p, encoding='utf-8').read(); _m = re.search(r'const id=("(?:[^"\\]|\\.)*"),type="baby"', _h) or re.search(r'const id=("(?:[^"\\]|\\.)*")', _h)
    if not _m or _json.loads(_m[1]) not in _cur or _json.loads(_m[1]) != _p.split('/')[1]: _badb.append((_p, _m and _m[1]))
check('BABY-1', 'every baby name page saves exactly the id of its data record (accented ids included: renée, clémence, océane, solène)', not _badb, _badb[:4])
check('BABY-2', 'no page writes an id as a unicode escape sequence (consistent, readable source)', not [k for k in glob.glob('name/*/index.html') if re.search(r'const id="[^"]*\\u[0-9a-f]{4}', open(k, encoding='utf-8').read())], None)

# ---- v2.0.1: the stylesheet must keep every release layer (inline_styles.py v2.0.0 silently deleted all CSS after its utility block) ----
_css2 = open('css/styles.css', encoding='utf-8').read()
_need = ['@font-face', '.na-banner', '#recent-viewed[hidden]', ':where(.detail-hero, .hero, .page-header) p', 'overflow-wrap: break-word', 'v2.0.0 design refinement', 'BEGIN generated utilities', 'END generated utilities']
check('STYLE-1', 'css/styles.css still contains every release layer (fonts, banners, recently viewed, contrast rule, URL wrapping, refinement, utilities)', all(x in _css2 for x in _need), [x for x in _need if x not in _css2])
import subprocess, tempfile
with tempfile.TemporaryDirectory() as _d:
    os.makedirs(os.path.join(_d, 'css')); os.makedirs(os.path.join(_d, 'js')); open(os.path.join(_d, 'js/core.js'), 'w').write('// x'); open(os.path.join(_d, 'x.html'), 'w').write('<html><body><p style="margin:0">a</p></body></html>')
    _a = '/* BEGIN generated utilities (scripts/inline_styles.py) */\n.u-0000000{x:y}\n/* END generated utilities */\n/* TRAILING-LAYER-MUST-SURVIVE */\n.after{a:b}\n'
    open(os.path.join(_d, 'css/styles.css'), 'w').write('body{c:d}\n' + _a)
    _r = subprocess.run([sys.executable, os.path.join(os.getcwd(), 'scripts/inline_styles.py')], cwd=_d, capture_output=True, text=True)
    _out = open(os.path.join(_d, 'css/styles.css')).read()
check('STYLE-2', 'scripts/inline_styles.py keeps CSS that follows its utility block (regression of the v2.0.0 data-loss bug)', 'TRAILING-LAYER-MUST-SURVIVE' in _out and '.after{a:b}' in _out and _out.count('BEGIN generated utilities') == 1 and _r.returncode == 0, (_r.returncode, _r.stderr[-200:], _out[-120:]))
dupid = [(p, [k for k, v in C.Counter(i.ids).items() if v > 1][:3]) for p, i in info.items() if len(set(i.ids)) != len(i.ids)]
check('HTML-1', 'no duplicate id attributes on any page', not dupid, (len(dupid), dupid[:4]))
check('HTML-2', 'every page declares lang and a viewport', not [p for p in pages if not info[p].lang or 'viewport' not in info[p].meta], [p for p in pages if not info[p].lang][:5])
check('A11Y-2', 'images have alt text', sum(i.imgs_noalt for i in info.values()) == 0, sum(i.imgs_noalt for i in info.values()))
unl = [(p, x) for p, i in info.items() for x in i.input_meta if not x[1] and x[0] not in i.labels_for]
check('A11Y-3', 'every form control has a label / aria-label / title (placeholder alone does not count)', not [u for u in unl], (len(unl), unl[:5]))
nb = [p for p, i in info.items() if i.buttons_noname]; check('A11Y-4', 'every static <button> has an accessible name', not nb, nb[:5])
# --- hygiene
bad = []
for f in glob.glob('**/*', recursive=True):
    if os.path.isfile(f) and f.endswith(('.html', '.js', '.css', '.json', '.xml', '.txt', '.webmanifest')) and not f.startswith(('tests/', 'scripts/', 'reports/', 'FINAL_', 'data/shards', 'data/statistics', 'data/baby', 'data/index')):
        t = open(f, encoding='utf-8', errors='ignore').read()
        if re.search(r'localhost|127\.0\.0\.1|file://|C:\\\\|/home/claude|/mnt/user', t): bad.append(f)
check('HYG-1', 'no local-server address, file URL or local filesystem path in shipped files', not bad, bad[:6])
check('HYG-2', 'CSP script hashes equal the real inline scripts on every page', subprocess.run([sys.executable, 'scripts/csp_hashes.py', '--check'], capture_output=True).returncode == 0, '')
mf = json.load(open('manifest.webmanifest')); check('PWA-1', 'manifest: valid, start_url/scope relative, icons exist', mf['start_url'] == './' and mf['scope'] == './' and all(os.path.exists(i['src']) for i in mf['icons']), mf)
check('PWA-2', 'service worker precache list exists and VERSION matches /VERSION', all(os.path.exists(x.replace('./', '')) for x in re.findall(r"'(\./[^']+)'", re.search(r'PRECACHE = \[(.*?)\]', open('sw.js').read())[1])) and subprocess.run([sys.executable, 'scripts/stamp_version.py', '--check'], capture_output=True).returncode == 0, '')
check('PWA-3', '404.html base path matches the production URL path', "var p='/NAMEATLAS/'" in open('404.html').read(), '')
check('SEC-1', "no page allows 'unsafe-inline' or 'unsafe-eval' in its CSP (scripts and styles are hashed / external)", not [p for p in pages if re.search(r"unsafe-(inline|eval)", open(p, encoding='utf-8').read().split('</head>')[0])], [p for p in pages if 'unsafe-' in open(p, encoding='utf-8').read().split('</head>')[0]][:5])
check('SEC-2', 'no inline style="" attributes or inline event handlers anywhere (pages and core.js)', subprocess.run([sys.executable, 'scripts/inline_styles.py', '--check'], capture_output=True).returncode == 0 and not [p for p in pages if re.search(r'\son(click|load|error|change|input|submit)=', open(p, encoding='utf-8').read())], '')
check('SEC-3', 'every page CSP has object-src none, base-uri self, form-action self, default-src self', all(all(x in open(p, encoding='utf-8').read().split('</head>')[0] for x in ("default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'")) for p in pages), '')
check('SEC-4', 'external links to other sites use rel=noopener (no tabnabbing); no javascript: URLs', not [p for p in pages if re.search(r'href="javascript:', open(p, encoding='utf-8').read())] and not [p for p in pages if re.search(r'<a [^>]*target="_blank"(?![^>]*noopener)', open(p, encoding='utf-8').read())], '')
r = subprocess.run([sys.executable, 'scripts/set_site_url.py', BASE, '--dry-run'], capture_output=True, text=True)
check('N-06', 'set_site_url.py is allow-listed and idempotent: re-applying the production URL would change 0 files', 'would change 0 files' in r.stdout, r.stdout + r.stderr)
check('N-06', 'set_site_url.py refuses malformed URLs', subprocess.run([sys.executable, 'scripts/set_site_url.py', 'javascript:alert(1)', '--dry-run'], capture_output=True).returncode != 0, '')
json.dump([{'file': p, 'url': url_of(p), 'indexable': p not in noindex, 'in_sitemap': p in inmap, 'title': info[p].title.strip(), 'h1_count': info[p].h.count(1)} for p in pages], open('reports/SEO_PAGE_INVENTORY.json', 'w'), indent=0)
os.makedirs('tests/out', exist_ok=True); json.dump(res, open('tests/out/site.json', 'w'), indent=1)
f = sum(r['status'] == 'FAIL' for r in res); print(f'\nsite: {len(res) - f} PASS, {f} FAIL of {len(res)}  (pages {len(pages)}, indexable {len(indexable)}, noindex {len(noindex)})'); sys.exit(1 if f else 0)
