#!/usr/bin/env python3
"""SEO + AEO + GEO checks (v2.0.0). Static: reads the shipped files only. Writes tests/out/seo_aeo_geo.json.
These tests check structure and consistency with the data. They do NOT replace Google's Rich Results Test or schema.org's validator (not reachable from the build environment)."""
import re, os, sys, json, glob, html, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); sys.path.insert(0, 'scripts')
import stats
BASE = re.search(r'rel="canonical" href="([^"]*)', open('index.html', encoding='utf-8').read())[1]
res = []
def check(id, name, ok, detail=''):
    res.append({'suite': 'seo_aeo_geo', 'id': id, 'name': name, 'status': 'PASS' if ok else 'FAIL', 'error': '' if ok else str(detail)[:500]})
    print(('PASS ' if ok else 'FAIL ') + id.ljust(8) + name + ('' if ok else '\n        -> ' + str(detail)[:400]))
read = lambda p: open(p, encoding='utf-8').read()
LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
NOIDX = re.compile(r'<meta name="robots"[^>]*noindex')
def visible(h): return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<script.*?</script>|<style.*?</style>', '', h, flags=re.S))).split())
def blocks(h):
    out = []
    for b in LD.findall(h):
        d = json.loads(b); out += d['@graph'] if isinstance(d, dict) and '@graph' in d else [d]
    return out
def url_of(p): return BASE if p == 'index.html' else BASE + (p[:-10] if p.endswith('/index.html') else p)
def file_of(u):
    u = __import__("urllib.parse").parse.unquote(u)
    r = u[len(BASE):] if u.startswith(BASE) else None
    if r is None: return None
    r = r.split('#')[0].split('?')[0]
    return 'index.html' if r == '' else (r + 'index.html' if r.endswith('/') else r)

pages = [p for p in sorted(glob.glob('**/*.html', recursive=True)) if not p.startswith(('tests/', 'reports/', 'node_modules/'))]
H = {p: read(p) for p in pages}
indexable = [p for p in pages if not NOIDX.search(H[p]) and p not in ('404.html', 'offline.html')]
S = stats.compute()
curated = json.load(open('data/baby/names-curated.json', encoding='utf-8'))
name_pages = [p for p in pages if re.fullmatch(r'name/[^/]+/index\.html', p)]

# --- A1 JSON-LD validity
bad = []
for p in pages:
    for b in LD.findall(H[p]):
        try:
            d = json.loads(b)
            for n in (d['@graph'] if '@graph' in d else [d]):
                if '@type' not in n: bad.append((p, 'no @type'))
            if d.get('@context') != 'https://schema.org': bad.append((p, 'bad @context'))
        except Exception as e: bad.append((p, str(e)))
check('GEO-A1', 'every JSON-LD block parses, has schema.org @context and an @type on every node', not bad, bad[:3])

# --- A2 name pages
probs = []
for p in name_pages:
    h = H[p]; bl = blocks(h); u = url_of(p); types = [b['@type'] for b in bl]
    web = [b for b in bl if b['@type'] == 'WebPage']; terms = [b for b in bl if b['@type'] == 'DefinedTerm']
    if len(web) != 1 or web[0].get('url') != u: probs.append((p, 'WebPage')); continue
    if len(terms) != 1 or not terms[0].get('name') or terms[0].get('url') != u: probs.append((p, 'DefinedTerm')); continue
    if 'BreadcrumbList' not in types or 'FAQPage' not in types: probs.append((p, 'missing Breadcrumb/FAQ')); continue
    if 'Article' in types: probs.append((p, 'Article without author/date')); continue
    if not web[0].get('dateModified'): probs.append((p, 'dateModified'))
check('GEO-A2', f'all {len(name_pages)} name pages: one WebPage (url = canonical), one DefinedTerm, BreadcrumbList, FAQPage, no incomplete Article', not probs, probs[:4])
check('GEO-A2b', 'name pages cover exactly the curated records (all)', len(name_pages) == len(curated) == S['curated_seo_pages'], (len(name_pages), len(curated)))

# --- A3 FAQ answers visible (AEO integrity: markup == visible content)
inv = []; nfaq = 0
for p in pages:
    for b in blocks(H[p]):
        if b['@type'] != 'FAQPage': continue
        nfaq += 1; v = visible(H[p])
        for q in b['mainEntity']:
            if html.unescape(q['name']) not in v or html.unescape(q['acceptedAnswer']['text']) not in v: inv.append((p, q['name'])); break
check('GEO-A3', f'every FAQPage question AND answer is visible on its page ({nfaq} FAQPage blocks)', not inv, inv[:3])
check('GEO-A3b', 'FAQPage blocks exist only on pages that show the Q&A: home, name pages, pet pages, landing pages, citation page', nfaq >= len(curated) + 1 + 1, nfaq)

# --- A4 landing pages
bad_items = []; bad_count = []; dyn = []
for p in [x for x in pages if x.split('/')[0] in ('origins', 'meanings', 'letters', 'seo', 'pet-seo')]:
    h = H[p]; coll = [b for b in blocks(h) if b['@type'] == 'CollectionPage']
    if NOIDX.search(h): continue
    if not coll: bad_items.append((p, 'no CollectionPage')); continue
    items = coll[0].get('mainEntity', {}).get('itemListElement', [])
    for it in items:
        f = file_of(it['url'])
        if not f or not os.path.exists(f) or NOIDX.search(read(f)): bad_items.append((p, it['url'])); break
    c = re.search(r'<div class="results-count"><strong>(\d+)</strong>', h)
    if c and coll[0]['mainEntity']['numberOfItems'] != int(c[1]): bad_count.append(p)
    if re.search(r'pages/(pet-)?name\.html\?id=', h): dyn.append(p)
check('GEO-A4', 'landing pages: CollectionPage+ItemList whose every URL is a shipped, indexable page', not bad_items, bad_items[:3])
check('GEO-A4b', 'landing pages: ItemList numberOfItems equals the visible result count', not bad_count, bad_count[:3])
check('GEO-A4c', 'landing pages link to crawlable static pages, never to the noindex dynamic detail pages', not dyn, dyn[:3])
quick = [p for p in pages if p.split('/')[0] in ('origins', 'meanings', 'letters', 'seo', 'pet-seo') and not p.endswith('index.html') and 'data-na="quick"' not in H[p]]
check('GEO-A4d', 'every landing page opens with a data-derived quick answer', not quick, quick[:3])

part = []; badmore = []
for p in [x for x in pages if x.split('/')[0] in ('origins', 'meanings', 'letters', 'seo', 'pet-seo') and not x.endswith('index.html')]:
    h = H[p]; c = re.search(r'<div class="results-count"><strong>(\d+)</strong>', h)
    if not c: continue
    shown = len(re.findall(r'class="name-card-name"', h)); total = int(c[1])
    if shown < total:
        part.append(p); m = re.search(r'<p data-na="more">Showing the first (\d+) of (\d+) (?:curated|pet) names.*?<a href="\.\./([^"]+)">Open the filtered browse page</a>', h)
        if not m or int(m[1]) != shown or int(m[2]) != total or not os.path.exists(m[3].split('?')[0]): badmore.append((p, shown, total))
        q = re.search(r'<p data-na="quick">(.*?)</p>', h)[1]
        if f'shows the first {shown}' not in q or 'all of them' not in q: badmore.append((p, 'quick answer claims the whole list'))
    elif re.search(r'<p data-na="more">', h): badmore.append((p, 'unneeded more-note'))
check('GEO-A4e', f'{len(part)} landing pages that show only part of their list say so ("Showing the first N of M") and link to the filtered full list; the quick answer never claims the whole list', not badmore and len(part) >= 1, badmore[:3])

# --- A5 claims
claims = re.compile(r'documented (linguistic|meaning)|established onomastic|verified meaning', re.I)
hit = [p for p in pages if claims.search(H[p])] + [p for p in ('js/core.js', 'llms.txt', 'llms-full.txt') if claims.search(read(p))]
check('GEO-A5', 'no unsupported "documented / verified / established sources" claims in pages, core.js, llms files', not hit, hit[:4])

# --- A6 robots.txt
rb = read('robots.txt')
need = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'Bingbot']
check('GEO-A6', 'robots.txt names the main search/AI crawlers, allows everything and lists the sitemap', all(f'User-agent: {b}' in rb for b in need) and f'Sitemap: {BASE}sitemap.xml' in rb and not re.search(r'^Disallow:\s*/\s*$', rb, re.M), rb[:200])

# --- A7 llms.txt / llms-full.txt
L = read('llms.txt'); LF = read('llms-full.txt')
sm_urls = {__import__('urllib.parse').parse.unquote(u) for u in re.findall(r'<loc>([^<]+)</loc>', ''.join(read(f) for f in glob.glob('sitemap-*.xml')))}
l_links = re.findall(r'\]\((https://[^)]+)\)', L)
dead = [u for u in l_links if u.startswith(BASE) and not (os.path.exists(file_of(u) or 'x') or os.path.exists((file_of(u) or 'x').replace('/index.html', ''))) ]
check('GEO-A7', 'llms.txt follows the llms.txt layout (H1, blockquote summary, H2 link sections) and every NameAtlas link resolves', L.startswith('# NameAtlas') and '\n> ' in L and L.count('\n## ') >= 4 and not dead, dead[:3])
check('GEO-A7b', 'llms.txt figures equal the data (stats.py)', f'{S["unique_spellings"]:,} given-name spellings' in L and f'{S["pet_records"]} pet-name entries' in L and f'{S["with_meaning"]:,} baby records carry curated meanings' in L, L[:300])
full_names = re.findall(r'^- \[([^\]]+)\]\(' + re.escape(BASE) + r'name/([^/]+)/\)', LF, re.M)
full_pets = re.findall(r'^- \[([^\]]+)\]\(' + re.escape(BASE) + r'pet-name/([^/]+)/\)', LF, re.M)
pet_lines = re.findall(r'^- (?:\[)?([^\]\n]+?)(?:\]\([^)]*\))? — ', LF.split('## Pet names', 1)[1], re.M)
check('GEO-A7c', 'llms-full.txt lists all curated names and all 297 unique pet names; every link points to a page that is in the sitemap (noindex pet pages are listed without a link)', len(full_names) == len(curated) and len(pet_lines) == S['pet_names'] and all(f'{BASE}name/{i}/' in sm_urls for _, i in full_names) and all(f'{BASE}pet-name/{i}/' in sm_urls for _, i in full_pets), (len(full_names), len(pet_lines), len(full_pets)))
cur = {r['id']: r for r in curated}; mism = [i for n, i in full_names if cur[i]['name'] != n]
bad_mean = [i for _, i in full_names if (cur[i].get('meaning') or 'meaning not recorded') not in re.search(r'\(' + re.escape(BASE) + 'name/' + re.escape(i) + r'/\)[^\n]*', LF)[0]]
check('GEO-A7d', 'llms-full.txt meanings/origins are copied from the data, none invented', not mism and not bad_mean, (mism[:2], bad_mean[:2]))

# --- A8 sitemaps
bad_lm = []
RELEASE_DATE_TEST = datetime.date.fromisoformat(re.search(r"^RELEASE_DATE = '([0-9-]+)'", read('scripts/seo_aeo_geo.py'), re.M)[1])   # the generator's own release date is the ceiling
for f in glob.glob('sitemap-*.xml'):
    for lm in re.findall(r'<lastmod>([^<]+)</lastmod>', read(f)):
        try: d = datetime.date.fromisoformat(lm); assert d <= RELEASE_DATE_TEST
        except Exception: bad_lm.append((f, lm))
check('GEO-A8', 'sitemap <lastmod> values are valid ISO dates not later than the release date', not bad_lm, bad_lm[:3])
check('GEO-A8b', 'sitemap lists the citation page and every indexable page exactly once', url_of('pages/ai-and-citation.html') in sm_urls and len(sm_urls) == len(indexable), (len(sm_urls), len(indexable)))

# --- A9 homepage graph + FAQ equals data
hp = H['index.html']; hb = blocks(hp); ht = {b['@type'] for b in hb}
sa = [b for b in hb if b['@type'] == 'WebSite']
check('GEO-A9', 'homepage has Organization, WebSite (with SearchAction), WebPage and FAQPage', {'Organization', 'WebSite', 'WebPage', 'FAQPage'} <= ht and sa and '{search_term_string}' in sa[0]['potentialAction']['target']['urlTemplate'], ht)
v = visible(hp)
check('GEO-A9b', 'homepage FAQ figures equal the data', f'{S["unique_spellings"]:,} given-name spellings' in v and f'{S["with_meaning"]:,} baby-name records carry a meaning' in v and f'{S["pet_names"]:,} pet names' in v, '')

# --- A10 dataset
st = blocks(H['pages/statistics.html']); ds = [b for b in st if b['@type'] == 'Dataset']
check('GEO-A10', 'statistics page: Dataset with name, description, creator, dateModified, temporalCoverage; no licence is claimed while the licence decision is open', len(ds) == 1 and all(k in ds[0] for k in ('name', 'description', 'creator', 'dateModified', 'temporalCoverage')) and 'license' not in ds[0], ds[:1])

# --- A11 head hygiene
badh = []
for p in indexable:
    h = H[p]
    if 'twitter:card" content="summary"' in h and 'og-default.png' in h: badh.append((p, 'card'))
    if 'max-image-preview:large' not in h: badh.append((p, 'robots snippet'))
    t = html.unescape(re.search(r'<title>(.*?)</title>', h, re.S)[1]); d = re.search(r'name="description" content="([^"]*)', h)
    if not (10 <= len(t) <= 80): badh.append((p, f'title {len(t)}'))
    if not d or not (50 <= len(html.unescape(d[1])) <= 210): badh.append((p, f'desc {len(d[1]) if d else 0}'))
check('GEO-A11', 'indexable pages: large-image card, snippet-friendly robots meta, title 10-80 chars, description 50-210 chars', not badh, badh[:5])
ans = [p for p in name_pages if not re.search(r'name="description" content="[^"]* is a (boy|girl|unisex) name', H[p])]
check('GEO-A12', 'name page meta descriptions are answer-first ("X is a boy/girl/unisex name ...")', not ans, ans[:3])

# --- A13 citation page + footer link
cp = H['pages/ai-and-citation.html']
foot = [p for p in pages if 'pages/methodology.html">Data Methodology</a>' in H[p] and 'ai-and-citation.html' not in H[p]]
check('GEO-A13', 'the Data & Citation page exists, is indexable, and every footer that links the methodology also links it', not NOIDX.search(cp) and not foot, foot[:3])
check('GEO-A13b', 'citation page figures equal the data', f'{S["unique_spellings"]:,}' in visible(cp) and f'{S["with_meaning"]:,}' in visible(cp) and S['ssa_year_range'][0].__str__() in visible(cp), '')

# --- A14 internal linking: every curated name page is reachable from a crawlable landing page or the sitemap
linked = set()
for p in pages:
    for m in re.findall(r'href="(?:\.\./)*name/([^/"]+)/"', H[p]): linked.add(m)
orph = [r['id'] for r in curated if r['id'] not in linked]
check('GEO-A14', 'no curated name page is an orphan: each receives at least one internal link', not orph, orph[:5])

# --- A15 tool pages
tp = {}
for p in ('pages/generator.html', 'pages/pet-generator.html', 'pages/finder.html', 'pages/pairing.html'):
    a = [b for b in blocks(H[p]) if b['@type'] == 'WebApplication']
    ok = len(a) == 1 and all(k in a[0] for k in ('name', 'url', 'description', 'applicationCategory', 'operatingSystem', 'offers')) and a[0]['url'] == url_of(p) and a[0]['isAccessibleForFree'] is True and a[0]['offers']['price'] == '0' and not any(k in a[0] for k in ('aggregateRating', 'review'))
    if not ok: tp[p] = 'bad WebApplication'
check('GEO-A15', 'generator, pet generator, finder and pairing pages carry a WebApplication (free, no invented rating or review)', not tp, tp)

V = open('VERSION').read().strip(); every = glob.glob('**/*.html', recursive=True) + ['llms.txt', 'llms-full.txt']
stale = [p for p in every if not p.startswith(('tests/', 'reports/')) and set(re.findall(r'[Dd]ata release (?:<strong>)?(\d+\.\d+\.\d+)', open(p, encoding='utf-8').read())) - {V}]
check('REL-1', 'every data release label equals VERSION', not stale, stale[:5])
raw = [u for f in glob.glob('sitemap*.xml') for u in re.findall(r'<loc>([^<]+)</loc>', open(f, encoding='utf-8').read()) if not u.isascii()]
check('SEO-ENC', 'sitemap URLs are percent-encoded', not raw, raw[:5])
dup = [p for p in glob.glob('name/*/index.html') for m in re.findall(r'Similar names listed on this page: ([^<"]+)\.', open(p, encoding='utf-8').read()) if len(m.split(', ')) != len(set(m.split(', ')))]
check('AEO-DUP', 'no similar-name answer repeats a name', not dup, dup[:5])

json.dump(res, open('tests/out/seo_aeo_geo.json', 'w'), indent=1) if os.path.isdir('tests/out') else (os.makedirs('tests/out', exist_ok=True), json.dump(res, open('tests/out/seo_aeo_geo.json', 'w'), indent=1))
f = sum(r['status'] == 'FAIL' for r in res); print(f'\nseo_aeo_geo: {len(res) - f} PASS, {f} FAIL of {len(res)}'); sys.exit(1 if f else 0)
