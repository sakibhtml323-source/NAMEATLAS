#!/usr/bin/env python3
"""NameAtlas - SEO + AEO (answer-engine) + GEO (generative-engine) build step.  Idempotent: running it twice gives the same files.

  python3 scripts/seo_aeo_geo.py [--baseline PATH_TO_OLD_SHA256SUMS]

Every sentence and every JSON-LD value it writes is computed from the shipped data files (data/baby/names-curated.json, data/pets/*.json,
scripts/stats.py figures) or from text that is already visible on the same page. Nothing is invented: a missing meaning/origin stays missing.

What it does
  1. Accuracy of claims   - removes "documented/verified/established sources" wording that the data cannot back up (curated records carry no per-record citation).
  2. Internal links       - landing pages link to the crawlable static pages (name/<id>/, pet-name/<slug>/) instead of the noindex dynamic pages.
  3. Structured data      - per page type: WebPage+DefinedTerm, FAQPage (only for visible Q&A), CollectionPage+ItemList, Organization, WebSite+SearchAction, Dataset, AboutPage.
  4. Answer-first content - visible "quick answer" blocks and FAQ sections whose text equals the FAQPage JSON-LD.
  5. Head hygiene         - robots snippet directives, summary_large_image, og:locale, theme-color, better titles/descriptions for core pages.
  6. Machine-readable     - robots.txt (explicit crawler groups), llms.txt, llms-full.txt, sitemaps with honest <lastmod>, new pages/ai-and-citation.html.
Run it BEFORE scripts/stats.py --write, scripts/csp_hashes.py and scripts/checksums.py.  Run from the project root."""
import re, os, sys, json, glob, html, hashlib, importlib
from urllib.parse import quote, unquote

RELEASE_DATE = '2026-12-26'
VERSION = open('VERSION', encoding='utf-8').read().strip()
rd = lambda p: json.load(open(p, encoding='utf-8'))
def read(p): return open(p, encoding='utf-8').read()
def write(p, s):
    os.makedirs(os.path.dirname(p) or '.', exist_ok=True)
    open(p, 'w', encoding='utf-8', newline='\n').write(s)
esc = lambda s: html.escape(str(s), quote=True)
slug = lambda s: re.sub('[^a-z0-9]+', '-', s.lower()).strip('-')
BASE = re.search(r'rel="canonical" href="([^"]*)', read('index.html'))[1]
REPO_URL = 'https://github.com/sakibhtml323-source/NAMEATLAS'
fmt = lambda n: f'{n:,}'

sys.path.insert(0, 'scripts')
stats = importlib.import_module('stats')

def url_of(path):
    if path == 'index.html': return BASE
    if path.endswith('/index.html'): return BASE + path[:-10]
    return BASE + path

def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(', ', ': ')).replace('<', '\\u003c') + '</script>'

LD_RX = re.compile(r'<script type="application/ld\+json">.*?</script>', re.S)
def replace_ld(h, blocks, keep_types=()):
    """Drop every JSON-LD block except those whose @type is in keep_types, then add `blocks` before </head>."""
    kept = []
    for m in LD_RX.finditer(h):
        try: t = json.loads(re.search(r'>(.*)</script>', m[0], re.S)[1]).get('@type')
        except Exception: t = None
        if t in keep_types: kept.append(m[0])
    h = LD_RX.sub('', h)
    return h.replace('</head>', ''.join(kept) + ''.join(blocks) + '</head>', 1)

def set_meta(h, title=None, desc=None):
    if title:
        h = re.sub(r'<title>.*?</title>', lambda m: f'<title>{esc(title)}</title>', h, count=1, flags=re.S)
        if 'property="og:title"' in h: h = re.sub(r'(property="og:title" content=")[^"]*', lambda m: m[1] + esc(title), h)
        else: h = h.replace('</head>', f'<meta property="og:title" content="{esc(title)}"></head>', 1)
        if 'name="twitter:title"' in h: h = re.sub(r'(name="twitter:title" content=")[^"]*', lambda m: m[1] + esc(title), h)
    if desc:
        if 'name="description"' in h: h = re.sub(r'(name="description" content=")[^"]*', lambda m: m[1] + esc(desc), h)
        else: h = h.replace('</head>', f'<meta name="description" content="{esc(desc)}"></head>', 1)
        if 'property="og:description"' in h: h = re.sub(r'(property="og:description" content=")[^"]*', lambda m: m[1] + esc(desc), h)
        else: h = h.replace('</head>', f'<meta property="og:description" content="{esc(desc)}"></head>', 1)
        if 'name="twitter:description"' in h: h = re.sub(r'(name="twitter:description" content=")[^"]*', lambda m: m[1] + esc(desc), h)
    return h

NOINDEX_RX = re.compile(r'<meta name="robots"[^>]*noindex')
def is_noindex(h): return bool(NOINDEX_RX.search(h))

def text_of(fragment):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', fragment)).split())

S = stats.compute()
CURATED = rd('data/baby/names-curated.json')
CBY = {r['id']: r for r in CURATED}
PETS = [r for a in ('dogs', 'cats', 'birds', 'other') for r in rd(f'data/pets/{a}.json')]
PET_BY_SLUG = {}
for r in PETS: PET_BY_SLUG.setdefault(slug(r['name']), []).append(r)
PET_BY_ID = {r['id']: r for r in PETS}
PET_PAGES = rd('data/pets/pages.json') if os.path.exists('data/pets/pages.json') else {}
ANIMALS = sorted({r['animal'] for r in PETS}, key=len, reverse=True)
report = {}
def bump(k, n=1): report[k] = report.get(k, 0) + n

ORGANIZATION = {'@type': 'Organization', '@id': BASE + '#organization', 'name': 'NameAtlas', 'url': BASE,
                'logo': {'@type': 'ImageObject', 'url': BASE + 'icons/icon-512.png', 'width': 512, 'height': 512}, 'sameAs': [REPO_URL]}
ORG_REF = {'@type': 'Organization', 'name': 'NameAtlas', 'url': BASE}
SITE_REF = {'@type': 'WebSite', 'name': 'NameAtlas', 'url': BASE}

# ---------------------------------------------------------------------------------------------------------------- 1. accuracy of claims
CLAIMS = [
    ('Each entry on NameAtlas includes a documented meaning when available', 'Each entry on NameAtlas shows the meaning recorded in its curated dataset when one exists'),
    ('Curated from documented linguistic sources.', 'Curated NameAtlas entries; no per-record external citation is stored.'),
    ('Curated from documented linguistic sources', 'Curated NameAtlas entries; no per-record external citation is stored'),
    ('Meanings are drawn from established onomastic sources', 'Meanings are curated NameAtlas notes, reference information rather than authoritative etymology'),
    ('Only names whose documented meanings support this theme are included', 'Only names whose recorded meanings support this theme are included'),
    ('Each name includes documented meaning and origin where available', 'Each name shows its recorded meaning and origin where available'),
    ('Meanings and origins are drawn from documented linguistic and cultural sources.',
     'Curated meanings and origins are notes written by the project owner and carry no per-record external citation; catalog names without a meaning or origin say so.'),
    ('with verified meanings and cultural origins', 'with recorded meanings and origins where available'),
    ('documented meanings', 'recorded meanings'),
    ('documented meaning', 'recorded meaning'),
    ('names with a verified meaning first', 'names with a recorded meaning first'),
]
def fix_claims(h):
    for a, b in CLAIMS: h = h.replace(a, b)
    return h

# ---------------------------------------------------------------------------------------------------------------- 2. internal links
def rewrite_links(h, prefix):
    """prefix = path from this page back to the project root ('../' for one folder deep)."""
    n = 0
    def baby(m):
        nonlocal n
        i = m[2]
        if os.path.exists(f'name/{i}/index.html'): n += 1; return f'href="{m[1]}name/{i}/"'
        return m[0]
    def pet(m):
        nonlocal n
        i = m[2]; r = PET_BY_ID.get(i)
        base = PET_PAGES.get(i) or (slug(r['name']) if r else next((i[:-len(a) - 1] for a in ANIMALS if i.endswith('-' + a)), i))   # the page that shows exactly this record (data/pets/pages.json, written by scripts/pet_pages.py)
        if os.path.exists(f'pet-name/{base}/index.html'): n += 1; return f'href="{m[1]}pet-name/{base}/"'
        return m[0]
    h = re.sub(r'href="((?:\.\./)*)pages/name\.html\?id=([^"&]+)"', baby, h)
    h = re.sub(r'href="((?:\.\./)*)pages/pet-name\.html\?id=([^"&]+)"', pet, h)
    return h, n

# ---------------------------------------------------------------------------------------------------------------- core page titles/descriptions
U, P_ = fmt(S['unique_spellings']), fmt(S['pet_names'])
CORE_META = {
    'pages/about.html': ('About NameAtlas — Free Baby & Pet Name Discovery', 'What NameAtlas is, which public datasets it uses, what it does not claim, and how favorites stay on your device.'),
    'pages/contact.html': ('Contact NameAtlas — Questions, Feedback & Corrections', 'How to contact NameAtlas with a question, feedback or a request to correct a name, meaning or origin record.'),
    'pages/disclaimer.html': ('Disclaimer — Name Meanings Are Reference Information | NameAtlas', 'NameAtlas meanings and origins are reference information, not authoritative etymology, legal advice or medical advice.'),
    'pages/terms.html': ('Terms of Use | NameAtlas', 'The terms for using the NameAtlas website, its name data and its generators, including data licences and attribution.'),
    'pages/privacy.html': ('Privacy Policy — Local Storage, No Accounts | NameAtlas', 'What NameAtlas stores on your device, what it does not collect, and that it loads no third-party fonts, analytics or ads.'),
    'pages/accessibility.html': ('Accessibility Statement — What Was Tested | NameAtlas', 'What NameAtlas does for accessibility, which checks were run, and the known gaps that remain.'),
    'pages/methodology.html': ('Data Methodology — Sources, Licences & Limits | NameAtlas', 'Where the NameAtlas data comes from, how records are de-duplicated and what is not verified: SSA, INSEE, UK ONS-derived, Wiktionary lists and curated notes.'),
    'pages/data-correction.html': ('Data Correction Request — Report a Name Error | NameAtlas', 'How to ask NameAtlas to correct a name spelling, meaning, origin or other record, and what to include in the request.'),
    'pages/statistics.html': ('NameAtlas Statistics — Dataset Size & Coverage', f'Coverage of the NameAtlas dataset: {U} unique spellings, {P_} pet names, SSA and INSEE observation counts and the limits of each source.'),
    'pages/baby-names.html': ('Baby Names — Browse by Gender, Origin & Letter | NameAtlas', f'Browse {U} given-name spellings. Filter by gender, origin, first letter and length; meanings and origins are shown only where recorded.'),
    'pages/pet-names.html': ('Pet Names — Dog, Cat, Bird & More Name Ideas | NameAtlas', f'Browse {S["pet_records"]} pet-name entries ({P_} unique names) for dogs, cats, birds, rabbits, horses, fish and more. Filter by animal, style and gender.'),
    'pages/generator.html': ('Random Baby Name Generator, Free Boy and Girl Names | NameAtlas', 'Generate baby name ideas filtered by gender, origin, meaning theme, length and style. Free, runs in your browser.'),
    'pages/pet-generator.html': ('Pet Name Generator for Dogs, Cats and Birds | NameAtlas', 'Generate pet name ideas for dogs, cats, birds and other animals. Filter by animal, style, gender and personality. Free, runs in your browser.'),
    'pages/finder.html': ('Baby Name Finder by Letter, Gender, Meaning and Origin | NameAtlas', f'Search and filter {U} given names by gender, origin, theme, length and syllables. Theme and syllable data exist only for names with a full profile.'),
    'pages/collections.html': ('Name Collections — Themed Baby & Pet Name Lists | NameAtlas', 'Themed name collections for babies and pets: nature, space, royal, mythology, vintage, modern and more, built from the NameAtlas dataset.'),
    'pages/pairing.html': ('Sibling and Middle Name Ideas That Go Together | NameAtlas', 'Try first and middle name combinations and sibling name ideas. Suggestions are based on simple, explainable rules such as initials and length.'),
    'pages/trends.html': ('Name Trends — Rising & Declining US Baby Names | NameAtlas', 'Rising, declining and historically popular baby names from US Social Security Administration counts (1880-2023). US data only, not a global ranking.'),
    'origins/index.html': ('Baby Names by Origin — Hebrew, Latin, Greek & More | NameAtlas', 'Browse curated baby names by recorded origin: Arabic, Hebrew, Greek, Latin, Sanskrit, Irish and more. Counts come from the NameAtlas curated set.'),
    'meanings/index.html': ('Baby Names by Meaning — Strength, Light, Peace & More | NameAtlas', 'Browse curated baby names by meaning theme: strength, wisdom, light, nature, hope, faith, peace, love and more.'),
    'letters/index.html': ('Baby Names A–Z — Browse Curated Names by First Letter | NameAtlas', 'Browse curated baby names alphabetically and find names that start with any letter, with recorded meanings and origins where available.'),
}

# ---------------------------------------------------------------------------------------------------------------- 3/4. page builders
def gender_word(g): return {'boy': 'boy', 'girl': 'girl', 'unisex': 'unisex'}.get(g, g or '')

def build_name_page(path):
    i = path.split('/')[1]; r = CBY[i]; h = read(path); url = url_of(path); name = r['name']
    sec = re.search(r'<h2>Similar Names</h2>(.*?)(?=<div class="detail-section|</main>)', h, re.S); sec = sec[1] if sec else ''   # not the sibling/middle-name cards
    sims = list(dict.fromkeys(re.findall(r'class="name-card-name">([^<]+)</div>', sec)))
    sim_links = re.findall(r'<a href="\.\./\.\./name/([^/"]+)/" class="name-card u-', sec)
    origin, lang, g, pron, meaning = r.get('origin'), r.get('language'), gender_word(r.get('gender')), r.get('pronunciation'), r.get('meaning')
    # meta description: answer first, only facts that exist
    d = f'{name} is a {g} name' + (f' of {origin} origin' if origin else '') + (f' meaning \u201c{meaning}\u201d' if meaning else '') + '.'
    if pron: d += f' Pronounced {pron}.'
    extra = [x for x, ok in (('variants', r['variants']), ('nicknames', r['nicknames']), ('similar names', sims)) if ok]
    if extra: d += ' See ' + (', '.join(extra[:-1]) + (' and ' if len(extra) > 1 else '') + extra[-1]) + '.'
    h = set_meta(h, title=f'{name} Name Meaning, Origin & Pronunciation | NameAtlas' if r.get('meaning') else None, desc=d)
    # visible Q&A (identical to the FAQPage JSON-LD)
    qa = [(f'What does {name} mean?', f'NameAtlas records the meaning of {name} as: {meaning}.' if meaning else f'NameAtlas has no meaning recorded for {name}.')]
    qa.append((f'What is the origin of {name}?', (f'Recorded origin: {origin}.' + (f' Language: {lang}.' if lang and lang != origin else '')) if origin else f'NameAtlas has no origin recorded for {name}.'))
    if pron: qa.append((f'How do you pronounce {name}?', f'NameAtlas shows the pronunciation of {name} as {pron}.'))
    if g: qa.append((f'Is {name} a boy or a girl name?', f'{name} is recorded as a {g} name in NameAtlas.' if g != 'unisex' else f'{name} is recorded as a unisex name in NameAtlas.'))
    if r['nicknames']: qa.append((f'What are nicknames for {name}?', f'Recorded nicknames: {", ".join(r["nicknames"])}.'))
    if r['variants']: qa.append((f'What are other spellings of {name}?', f'Recorded variants: {", ".join(r["variants"])}.'))
    if sims: qa.append((f'What names are similar to {name}?', f'Similar names listed on this page: {", ".join(sims)}.'))
    sec = ('<section class="section" data-na="faq"><div class="container">' + f'<h2>Quick answers about {esc(name)}</h2>'
           + ''.join(f'<h3>{esc(q)}</h3><p>{esc(a)}</p>' for q, a in qa)
           + f'<p><small>Source: curated NameAtlas entry; no external citation is stored for this record. Reference information, not authoritative etymology. Page built from data release {VERSION} (<time datetime="{RELEASE_DATE}">{RELEASE_DATE}</time>).</small></p></div></section>')
    new, n = re.subn(r'<section class="section" data-na="faq">(?:(?!</section>).)*</section>', lambda m: sec, h, count=1, flags=re.S)
    if not n: new, n = re.subn(r'<section class="section"><div class="container"><h2>What does .*?</section>(?=</main>)', lambda m: sec, h, flags=re.S)
    if not n: new = h.replace('</main>', sec + '</main>', 1)
    h = new
    # Popularity History button (parity with the dynamic page)
    hist = f'<a href="../../pages/name-history.html?name={quote(name)}" class="btn btn-outline btn-sm" data-na="hist">Popularity History</a>'
    if 'data-na="hist"' not in h: h = h.replace('<a href="../../pages/generator.html" class="btn btn-outline btn-sm">Name Generator</a>', '<a href="../../pages/generator.html" class="btn btn-outline btn-sm">Name Generator</a>\n' + hist, 1)
    termset = {'@type': 'DefinedTermSet', 'name': 'NameAtlas curated baby names', 'url': BASE + 'pages/baby-names.html'}
    term = {'@type': 'DefinedTerm', '@id': url + '#term', 'name': name, 'url': url, 'inDefinedTermSet': termset}
    if meaning: term['description'] = meaning
    alts = [*r['variants'], *r['nicknames']]
    if alts: term['alternateName'] = alts
    page = {'@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': text_of(re.search(r'<title>(.*?)</title>', h, re.S)[1]), 'description': d, 'inLanguage': 'en',
            'isPartOf': SITE_REF, 'publisher': ORG_REF, 'about': {'@id': url + '#term'}, 'mainEntity': {'@id': url + '#term'}, 'dateModified': RELEASE_DATE}
    faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qa]}
    h = replace_ld(h, [ld({'@context': 'https://schema.org', '@graph': [page, term]}), ld(faq)], keep_types=('BreadcrumbList',))
    return h

def build_pet_page(path):
    s = path.split('/')[1]; h = read(path)
    if is_noindex(h) or s not in PET_BY_SLUG: return h
    rs = PET_BY_SLUG[s]; name = rs[0]['name']; url = url_of(path)
    animals = sorted({r['animal'] for r in rs}); qa = []
    per = [f'{r["animal"].title()}: {r["meaning"]}' for r in rs if r.get('meaning')]
    if per: qa.append((f'What does {name} mean as a pet name?', 'NameAtlas records: ' + '; '.join(per) + '.'))
    qa.append((f'Which animals is {name} listed for?', f'NameAtlas lists {name} as a name for: {", ".join(animals)}.'))
    sty = sorted({x for r in rs for x in r.get('style', [])}); per_ = sorted({x for r in rs for x in r.get('personality', [])})
    if sty or per_: qa.append((f'What styles and personality traits go with {name}?', (f'Recorded styles: {", ".join(sty)}. ' if sty else '') + (f'Recorded personality associations: {", ".join(per_)}. ' if per_ else '') + 'These are informal tags, not scientific claims.'))
    sec = ('<section class="section" data-na="faq"><div class="container">' + f'<h2>Quick answers about {esc(name)}</h2>'
           + ''.join(f'<h3>{esc(q)}</h3><p>{esc(a)}</p>' for q, a in qa)
           + f'<p><small>Source: hand-curated NameAtlas pet-name list; meanings are informal. Page built from data release {VERSION} (<time datetime="{RELEASE_DATE}">{RELEASE_DATE}</time>).</small></p></div></section>')
    h, n = re.subn(r'<section class="section" data-na="faq">(?:(?!</section>).)*</section>', lambda m: sec, h, count=1, flags=re.S)   # replace in place: the hub block sits after it
    if not n: h = h.replace('</main>', sec + '</main>', 1)
    desc = f'{name} as a pet name' + (f' for {", ".join(animals)}' if animals else '') + '.' + (f' Recorded meaning: {rs[0]["meaning"]}.' if rs[0].get('meaning') else '') + ' Similar names and styles on NameAtlas.'
    h = set_meta(h, desc=desc)
    page = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': text_of(re.search(r'<title>(.*?)</title>', h, re.S)[1]), 'description': desc,
            'inLanguage': 'en', 'isPartOf': SITE_REF, 'publisher': ORG_REF, 'dateModified': RELEASE_DATE}
    faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qa]}
    return replace_ld(h, [ld(page), ld(faq)], keep_types=('BreadcrumbList',))

def more_link(kind, path, shown_names, total):
    """The filtered browse-page URL (relative to the project root) that lists ALL names of a landing page. Chosen by data: the filter's member set must contain every shown name and have exactly `total` records."""
    shown = {n.lower() for n in shown_names}
    if kind == 'pet':
        pets = [(r['animal'], r['name'].lower(), set(r.get('style', []))) for r in PETS]
        first = os.path.basename(path)[:-5].split('-')[0]
        for a in sorted({x[0] for x in pets}):
            mem = [n for an, n, _ in pets if an == a]
            if len(mem) == total and shown <= set(mem): return f'pages/pet-names.html?animal={quote(a)}'
        for a in sorted({x[0] for x in pets}):
            for st in sorted({y for _, _, ys in pets for y in ys}):
                mem = [n for an, n, ys in pets if an == a and st in ys]
                if len(mem) == total and shown <= set(mem): return f'pages/pet-names.html?animal={quote(a)}&style={quote(st)}'
        if first in {x[0] for x in pets} and shown <= {n for an, n, _ in pets if an == first}: return f'pages/pet-names.html?animal={quote(first)}'
        return 'pages/pet-names.html'
    cands = [(f'origin={quote(o)}', [r for r in CURATED if r['origin'] == o]) for o in sorted({r['origin'] for r in CURATED})]
    cands += [(f'gender={g}', [r for r in CURATED if r['gender'] == g]) for g in ('boy', 'girl', 'unisex')]
    cands += [(f'letter={L}', [r for r in CURATED if r['name'][:1].upper() == L]) for L in sorted({r['name'][:1].upper() for r in CURATED})]
    cands += [(f'theme={quote(t)}', [r for r in CURATED if t in r['themes']]) for t in sorted({t for r in CURATED for t in r['themes']})]
    for q, mem in cands:
        if len(mem) == total and shown <= {r['name'].lower() for r in mem}: return 'pages/baby-names.html?' + q
    return 'pages/baby-names.html'

def build_landing(path, kind):
    h = read(path); prefix = '../'; url = url_of(path)
    h, n = rewrite_links(h, prefix); bump('internal_links_rewritten', n)
    h = fix_claims(h)
    cards = re.findall(r'<a href="([^"]+)" class="name-card-name">([^<]+)</a>', h)
    cnt = re.search(r'<div class="results-count"><strong>(\d+)</strong>', h)
    title = text_of(re.search(r'<title>(.*?)</title>', h, re.S)[1]); h1 = text_of(re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S)[1])
    blocks = []
    keep = ['BreadcrumbList', 'FAQPage']
    if cards and cnt:
        total = int(cnt[1]); names = list(dict.fromkeys(html.unescape(c[1]) for c in cards)); shown_n = len(cards)
        g = {k: len(re.findall(f'tag-gender-{k}"', h)) for k in ('boy', 'girl', 'unisex')}
        gtxt = ', '.join(f'{v} {k}' for k, v in g.items() if v) if kind != 'pet' else ''
        what = 'pet names' if kind == 'pet' else 'curated baby names'
        if shown_n >= total:
            qa_txt = f'NameAtlas lists {total} {what} on this page' + (f' ({gtxt})' if gtxt else '') + f'. Examples: {", ".join(names[:5])}.'
        else:
            qa_txt = f'NameAtlas has {total} {what} in this group. This page shows the first {shown_n} alphabetically and links to the filtered list of all of them. Examples: {", ".join(names[:5])}.'
        quick = f'<p data-na="quick"><strong>Quick answer:</strong> {esc(qa_txt)}</p>'
        h = re.sub(r'<p data-na="quick">.*?</p>\s*', '', h, flags=re.S)
        h = re.sub(r'<p data-na="more">.*?</p>\s*', '', h, flags=re.S)
        h = h.replace('<div class="results-bar">', quick + '\n      <div class="results-bar">', 1)
        if shown_n < total:
            link = more_link(kind, path, names, total)
            more = f'<p data-na="more">Showing the first {shown_n} of {total} {"pet names" if kind == "pet" else "curated names"} (alphabetical). <a href="{prefix}{esc(link)}">Open the filtered browse page</a> for the full list; it also includes matching names that have no page of their own.</p>'
            h = h.replace('<div class="grid grid-3">', more + '\n      <div class="grid grid-3">', 1)
        def abs_url(href):
            if href.startswith('http'): return href
            q = os.path.normpath(os.path.join(os.path.dirname(path), href)).replace(os.sep, '/')
            return url_of(q + '/' if href.endswith('/') else q)
        static = [(href, nm) for href, nm in cards if '?' not in href]
        items = [{'@type': 'ListItem', 'position': k + 1, 'name': html.unescape(nm), 'url': abs_url(href)} for k, (href, nm) in enumerate(static[:50])]
        desc = re.search(r'name="description" content="([^"]*)', h)
        coll = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url + '#webpage', 'url': url, 'name': h1, 'description': html.unescape(desc[1]) if desc else h1, 'inLanguage': 'en',
                'isPartOf': SITE_REF, 'publisher': ORG_REF, 'dateModified': RELEASE_DATE,
                'mainEntity': {'@type': 'ItemList', 'numberOfItems': total, 'itemListOrder': 'https://schema.org/ItemListOrderAscending', 'itemListElement': items}}
        blocks.append(ld(coll))
    elif kind == 'hub':
        links = re.findall(r'<a href="([a-z\-]+\.html)"[^>]*>(?:<[^>]+>)*([^<]{2,60})', h.split('<main', 1)[-1])
        seen = []; [seen.append(x) for x in links if x[0] != 'index.html' and x not in seen]
        coll = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url + '#webpage', 'url': url, 'name': h1, 'inLanguage': 'en', 'isPartOf': SITE_REF, 'publisher': ORG_REF, 'dateModified': RELEASE_DATE}
        if seen: coll['mainEntity'] = {'@type': 'ItemList', 'numberOfItems': len(seen), 'itemListElement': [{'@type': 'ListItem', 'position': k + 1, 'name': text_of(nm), 'url': url_of(os.path.dirname(path) + '/' + href)} for k, (href, nm) in enumerate(seen)]}
        blocks.append(ld(coll))
    return replace_ld(h, blocks, keep_types=tuple(keep))

def landing_meta(path, h):
    """Data-derived titles/descriptions for landing pages (counts come from the page's own results bar)."""
    cnt = re.search(r'<div class="results-count"><strong>(\d+)</strong>', h)
    if not cnt: return h
    n = cnt[1]; h1 = text_of(re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S)[1])
    d, f = path.split('/')[0], os.path.basename(path)[:-5]
    if d == 'origins':
        o = f.title()
        return set_meta(h, title=f'{o} Baby Names with Meanings — {n} Names & Origins | NameAtlas', desc=f'{n} curated {h1.replace(" Names", "").replace("names", "").strip()} names with the meaning, origin and pronunciation recorded in NameAtlas. Curated notes; no per-record external citation.')
    if d == 'meanings':
        return set_meta(h, title=f'Baby {h1.replace("Meaning", "That Mean")} — {n} Names & Origins | NameAtlas')
    if d == 'letters':
        L = f.upper(); return set_meta(h, title=f'Baby Names That Start With {L} — {n} Names & Meanings | NameAtlas', desc=f'{n} curated baby names that start with {L}, with meanings, origins and pronunciation where recorded in NameAtlas.')
    if d == 'pet-seo':
        cur = re.search(r'name="description" content="([^"]*)', h); ex = list(dict.fromkeys(html.unescape(c[1]) for c in re.findall(r'<a href="([^"]+)" class="name-card-name">([^<]+)</a>', h)))[:3]
        desc = None if (cur and len(html.unescape(cur[1])) >= 60) else f'{n} {h1.lower()} listed in NameAtlas, with informal style and personality tags where recorded. Examples: {", ".join(ex)}.'
        return set_meta(h, title=f'{n} {h1} — {h1.replace("Male", "Boy").replace("Female", "Girl")[:-1] if h1.startswith(("Male", "Female")) else h1[:-1]} Ideas | NameAtlas', desc=desc)
    return h

# ---------------------------------------------------------------------------------------------------------------- 5. homepage, about, statistics, citation page
def faq_items():
    obs = S['observations'] / 1e6
    return [
        ('What is NameAtlas?', f'NameAtlas is a free name-discovery website with {fmt(S["unique_spellings"])} given-name spellings and {fmt(S["pet_names"])} pet names. You can search, filter, compare and generate name ideas. It is a static site that runs in your browser and needs no account.'),
        ('How many names does NameAtlas have?', f'{fmt(S["unique_spellings"])} unique given-name spellings ({fmt(S["baby_rows"])} name-and-gender records), {fmt(S["pet_records"])} pet-name entries covering {fmt(S["pet_names"])} unique pet names, and about {obs:.1f} million yearly birth-record observations from the US Social Security Administration and INSEE (France).'),
        ('Does every name have a meaning and origin?', f'No. Only {fmt(S["with_meaning"])} baby-name records carry a meaning and origin. Every other catalog name shows its spelling and says that no meaning is recorded; NameAtlas does not invent meanings. The curated meanings are notes written by the project owner with no per-record external citation, so treat them as reference information rather than authoritative etymology.'),
        ('Where does the name data come from?', 'The catalog is compiled from US Social Security Administration baby-name counts, INSEE (France) first-name data, a United Kingdom list derived from Office for National Statistics data, and Wiktionary given-name appendix lists. Curated meanings and the pet-name list are written by the project owner. The Data Methodology page lists each source and licence.'),
        ('Is NameAtlas private?', 'Favorites and comparison lists are stored only in your browser (localStorage) and are never sent to a server. NameAtlas has no accounts and loads no third-party fonts, analytics or ads; as with any website, the hosting provider may log page requests. See the Privacy Policy.'),
    ]

def faq_section(items, heading='Frequently asked questions'):
    return ('<section class="section" data-na="faq"><div class="container"><h2>' + esc(heading) + '</h2>'
            + ''.join(f'<h3>{esc(q)}</h3><p>{esc(a)}</p>' for q, a in items) + '</div></section>')
def faq_ld(items):
    return ld({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in items]})

def build_home():
    h = fix_claims(read('index.html')); items = faq_items()
    h = re.sub(r'<section class="section" data-na="faq">.*?</section>\s*', '', h, flags=re.S)
    h = h.replace('  <!-- Footer -->\n  </main>', faq_section(items) + '\n  <!-- Footer -->\n  </main>', 1) if '  <!-- Footer -->\n  </main>' in h else h.replace('</main>', faq_section(items) + '</main>', 1)
    title, desc = f'NameAtlas — Baby Names, Pet Names, Meanings & Origins', f'Explore {fmt(S["unique_spellings"] // 1000 * 1000)}+ given names plus {S["pet_names"]} pet names. See meanings and origins where recorded, generate name ideas and compare favorites. Free, in your browser.'
    h = set_meta(h, title=title, desc=desc)
    if 'rel="alternate" type="text/plain"' not in h:
        h = h.replace('</head>', f'<link rel="alternate" type="text/plain" href="llms.txt" title="NameAtlas summary for AI assistants"></head>', 1)
    graph = {'@context': 'https://schema.org', '@graph': [ORGANIZATION,
             {'@type': 'WebSite', '@id': BASE + '#website', 'url': BASE, 'name': 'NameAtlas', 'description': desc, 'inLanguage': 'en', 'publisher': {'@id': BASE + '#organization'},
              'potentialAction': {'@type': 'SearchAction', 'target': {'@type': 'EntryPoint', 'urlTemplate': BASE + 'pages/baby-names.html?q={search_term_string}'}, 'query-input': 'required name=search_term_string'}},
             {'@type': 'WebPage', '@id': BASE + '#webpage', 'url': BASE, 'name': title, 'description': desc, 'inLanguage': 'en', 'isPartOf': {'@id': BASE + '#website'}, 'dateModified': RELEASE_DATE}]}
    return replace_ld(h, [ld(graph), faq_ld(items)])

def build_about():
    h = fix_claims(read('pages/about.html')); url = url_of('pages/about.html')
    graph = {'@context': 'https://schema.org', '@graph': [ORGANIZATION, {'@type': 'AboutPage', '@id': url + '#webpage', 'url': url, 'name': 'About NameAtlas', 'inLanguage': 'en', 'isPartOf': SITE_REF,
             'about': {'@id': BASE + '#organization'}, 'dateModified': RELEASE_DATE}]}
    return replace_ld(h, [ld(graph)], keep_types=('BreadcrumbList',))

def build_statistics():
    h = fix_claims(read('pages/statistics.html')); url = url_of('pages/statistics.html')
    ds = {'@context': 'https://schema.org', '@type': 'Dataset', '@id': url + '#dataset', 'name': 'NameAtlas given-name and pet-name catalog statistics',
          'description': f'Counts describing the NameAtlas dataset: {fmt(S["unique_spellings"])} unique given-name spellings, {fmt(S["baby_rows"])} name-and-gender records, {fmt(S["pet_records"])} pet-name entries ({fmt(S["pet_names"])} unique names) and {fmt(S["observations"])} yearly birth-record observations from the US SSA ({S["ssa_year_range"][0]}-{S["ssa_year_range"][1]}) and INSEE (France). Meanings exist for {fmt(S["with_meaning"])} records only.',
          'url': url, 'creator': ORG_REF, 'dateModified': RELEASE_DATE, 'inLanguage': 'en', 'temporalCoverage': f'{S["ssa_year_range"][0]}/{S["ssa_year_range"][1]}',
          'keywords': ['given names', 'baby names', 'pet names', 'name statistics'],
          'isBasedOn': [{'@type': 'Dataset', 'name': 'US Social Security Administration national baby names', 'url': 'https://www.ssa.gov/oact/babynames/'},
                        {'@type': 'Dataset', 'name': 'INSEE (France) Fichier des prénoms'}, {'@type': 'Dataset', 'name': 'Office for National Statistics derived given-name list (via OpenGenderTracking)'},
                        {'@type': 'Dataset', 'name': 'Wiktionary given-name appendices (via solvenium/names-dataset)'}]}
    page = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': 'NameAtlas Statistics', 'inLanguage': 'en', 'isPartOf': SITE_REF, 'mainEntity': {'@id': url + '#dataset'}, 'dateModified': RELEASE_DATE}
    return replace_ld(h, [ld(page), ld(ds)], keep_types=('BreadcrumbList',))

def build_methodology():
    h = fix_claims(read('pages/methodology.html')); url = url_of('pages/methodology.html')
    page = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': 'NameAtlas Data Methodology', 'inLanguage': 'en', 'isPartOf': SITE_REF, 'publisher': ORG_REF, 'dateModified': RELEASE_DATE}
    return replace_ld(h, [ld(page)], keep_types=('BreadcrumbList',))

TOOL_PAGES = {'pages/generator.html': 'NameAtlas Baby Name Generator', 'pages/pet-generator.html': 'NameAtlas Pet Name Generator', 'pages/finder.html': 'NameAtlas Name Finder', 'pages/pairing.html': 'NameAtlas Name Pairing'}
def build_tool(path):
    h = fix_claims(read(path)); url = url_of(path)
    app = {'@context': 'https://schema.org', '@type': 'WebApplication', '@id': url + '#app', 'name': TOOL_PAGES[path], 'url': url, 'description': CORE_META[path][1], 'applicationCategory': 'LifestyleApplication',
           'operatingSystem': 'Any (web browser)', 'browserRequirements': 'Requires JavaScript', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'publisher': ORG_REF, 'inLanguage': 'en'}
    return replace_ld(h, [ld(app)], keep_types=('WebPage', 'BreadcrumbList'))

def citation_page():
    tpl = read('pages/about.html'); p = 'pages/ai-and-citation.html'; url = url_of(p)
    items = [
        ('How should I cite a NameAtlas page?', 'Cite the canonical page URL and say that the meaning is a NameAtlas record. Example: NameAtlas, “Aaron — Meaning, Origin, Pronunciation & Related Names”, ' + BASE + 'name/aaron/. Do not present curated meanings as established etymology.'),
        ('How accurate are the meanings and origins?', f'Only {fmt(S["with_meaning"])} baby-name records have a meaning and origin. They are curated notes written by the project owner, with no per-record external citation. All other catalog names have no meaning or origin, and the page says so. Use them as reference information.'),
        ('Can AI assistants and search engines use the data?', 'Pages are static HTML and can be crawled. A plain-text summary is at llms.txt and a complete list of the curated names, with meaning, origin and pronunciation, is at llms-full.txt. The underlying public datasets keep their own licences; see the Data Methodology page. Check the licence of a source before reusing its data in bulk.'),
        ('Are popularity figures global?', f'No. Popularity history comes from US Social Security Administration counts ({S["ssa_year_range"][0]}-{S["ssa_year_range"][1]}) and INSEE (France) counts, only for names that appear in those datasets. It is not a global ranking.'),
        ('How do I report a wrong or missing record?', 'Use the Data Correction Request page. Corrections that cite a source are the easiest to verify.'),
    ]
    main = ('<main id="main" tabindex="-1">\n  <div class="page-header">\n    <div class="container">\n      <nav class="breadcrumbs"><a href="../index.html">Home</a> <span class="sep">/</span> <span>Data &amp; Citation</span></nav>\n'
            '      <h1>Data &amp; Citation Guide</h1>\n      <p>What the NameAtlas data is, how to cite it, and what it does not claim.</p>\n    </div>\n  </div>\n  <section class="section">\n    <div class="container u-b12974c">\n'
            f'      <h2 class="mb-2">Key facts</h2>\n      <ul class="u-608dc82">\n        <li><strong>{fmt(S["unique_spellings"])}</strong> unique given-name spellings ({fmt(S["baby_rows"])} name-and-gender records).</li>\n'
            f'        <li><strong>{fmt(S["pet_records"])}</strong> pet-name entries covering <strong>{fmt(S["pet_names"])}</strong> unique pet names in {S["pet_animal_types"]} animal types.</li>\n'
            f'        <li><strong>{fmt(S["with_meaning"])}</strong> baby-name records have a recorded meaning and origin; the rest do not, and no meaning is invented.</li>\n'
            f'        <li><strong>{fmt(S["observations"])}</strong> yearly birth-record observations: US SSA ({S["ssa_year_range"][0]}-{S["ssa_year_range"][1]}) and INSEE (France).</li>\n'
            f'        <li>Data release <strong>{VERSION}</strong>, <time datetime="{RELEASE_DATE}">{RELEASE_DATE}</time>.</li>\n      </ul>\n'
            '      <h2 class="mb-2">Machine-readable resources</h2>\n      <ul class="u-608dc82">\n        <li><a href="../llms.txt">llms.txt</a> &ndash; short summary and key links.</li>\n'
            '        <li><a href="../llms-full.txt">llms-full.txt</a> &ndash; every curated name with meaning, origin and pronunciation.</li>\n        <li><a href="../sitemap.xml">sitemap.xml</a> &ndash; all indexable pages.</li>\n'
            '        <li><a href="methodology.html">Data Methodology</a> &ndash; sources, licences and limits.</li>\n      </ul>\n'
            + ''.join(f'      <h2 class="mb-2">{esc(q)}</h2>\n      <p class="mb-3">{esc(a)}</p>\n' for q, a in items)
            + '    </div>\n  </section>\n</main>')
    h = re.sub(r'<main id="main" tabindex="-1">.*?</main>', lambda m: main, tpl, flags=re.S)
    title, desc = 'Data & Citation Guide — How to Cite NameAtlas', 'How to cite NameAtlas, how reliable its meanings are, which datasets it uses and which machine-readable files (llms.txt, llms-full.txt, sitemap) describe it.'
    h = set_meta(h, title=title, desc=desc)
    h = re.sub(r'(rel="canonical" href=")[^"]*', lambda m: m[1] + url, h); h = re.sub(r'(property="og:url" content=")[^"]*', lambda m: m[1] + url, h)
    page = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': url + '#webpage', 'url': url, 'name': title, 'description': desc, 'inLanguage': 'en', 'isPartOf': SITE_REF, 'publisher': ORG_REF, 'dateModified': RELEASE_DATE}
    bc = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE}, {'@type': 'ListItem', 'position': 2, 'name': 'Data & Citation', 'item': url}]}
    h = replace_ld(h, [ld(page), ld(bc), faq_ld(items)])
    write(p, h)

# ---------------------------------------------------------------------------------------------------------------- 6. machine-readable files
AI_BOTS = [('OpenAI search & assistants', ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot']), ('Anthropic', ['Claude-SearchBot', 'Claude-User', 'ClaudeBot']),
           ('Google AI (control token) and Google Search', ['Google-Extended', 'Googlebot']), ('Perplexity', ['PerplexityBot', 'Perplexity-User']),
           ('Apple', ['Applebot', 'Applebot-Extended']), ('Microsoft Bing', ['Bingbot']), ('Others', ['Amazonbot', 'DuckAssistBot', 'MistralAI-User', 'meta-externalagent', 'CCBot'])]
def build_robots():
    o = ['# NameAtlas robots.txt', '# All crawlers, including AI search and assistant crawlers, may read the whole site. To block a crawler later, give it its own "Disallow: /" group.',
         '# NOTE: crawlers only read robots.txt at the DOMAIN ROOT. On a GitHub Pages project site this file is served from /NAMEATLAS/robots.txt and is ignored;',
         '# copy these groups into the robots.txt of the repository that serves the domain root (see GITHUB_PAGES_DEPLOYMENT.md, section 8) if you want them honoured.', '',
         'User-agent: *', 'Allow: /', '']
    for label, bots in AI_BOTS:
        o += [f'# {label}'] + [f'User-agent: {b}' for b in bots] + ['Allow: /', '']
    o += [f'Sitemap: {BASE}sitemap.xml', '']
    write('robots.txt', '\n'.join(o))

def landing_inventory():
    inv = {}
    for d in ('origins', 'meanings'):
        rows = []
        for p in sorted(glob.glob(f'{d}/*.html')):
            if p.endswith('index.html'): continue
            h = read(p); t = re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S); c = re.search(r'<div class="results-count"><strong>(\d+)</strong>', h)
            if t and c: rows.append((text_of(t[1]), int(c[1]), url_of(p)))
        inv[d] = rows
    return inv

def build_llms():
    inv = landing_inventory()
    L = ['# NameAtlas', '',
         f'> Static name-discovery website: {fmt(S["unique_spellings"])} given-name spellings and {fmt(S["pet_records"])} pet-name entries ({fmt(S["pet_names"])} unique names). {fmt(S["with_meaning"])} baby records carry curated meanings; the others have no meaning or origin recorded.', '',
         'Curated entries have no per-record external citation. NameAtlas never invents meanings, origins or popularity figures: where a fact is missing, the page says so. When you cite NameAtlas, say that a meaning is "recorded in NameAtlas" and link the canonical page URL.', '',
         '## Key facts', '',
         f'- Catalog: {fmt(S["unique_spellings"])} unique spellings ({fmt(S["baby_rows"])} name-and-gender records) from US SSA, INSEE (France), a UK ONS-derived list and Wiktionary given-name appendix lists.',
         f'- Meanings and origins: {fmt(S["with_meaning"])} records, curated by the project owner; reference information, not authoritative etymology.',
         f'- Pet names: {fmt(S["pet_records"])} entries, {fmt(S["pet_names"])} unique names, {S["pet_animal_types"]} animal types; meanings are informal.',
         f'- Popularity: yearly counts from US SSA ({S["ssa_year_range"][0]}-{S["ssa_year_range"][1]}) and INSEE; US and French data only, not a global ranking.',
         f'- Data release {VERSION}, {RELEASE_DATE}. No accounts, no backend; favorites stay in the visitor\'s browser.', '',
         '## Core pages', '',
         f'- [Data & citation guide]({BASE}pages/ai-and-citation.html): how to cite NameAtlas and how reliable the data is',
         f'- [Methodology]({BASE}pages/methodology.html): sources, licences, processing and what is not claimed',
         f'- [Statistics]({BASE}pages/statistics.html): dataset size and coverage',
         f'- [Baby names]({BASE}pages/baby-names.html): browse and filter the catalog',
         f'- [Pet names]({BASE}pages/pet-names.html): dog, cat, bird and other pet names',
         f'- [Name generator]({BASE}pages/generator.html) and [pet name generator]({BASE}pages/pet-generator.html)',
         f'- [Contact]({BASE}pages/contact.html) and [data correction requests]({BASE}pages/data-correction.html)', '',
         '## Browse curated names by origin', ''] + [f'- [{t}]({u}): {n} names' for t, n, u in inv['origins']] + ['', '## Browse curated names by meaning', ''] + [f'- [{t}]({u}): {n} names' for t, n, u in inv['meanings']] + [
         '', '## Optional', '',
         f'- [llms-full.txt]({BASE}llms-full.txt): every curated name with gender, origin, meaning and pronunciation, plus the pet-name list',
         f'- [Sitemap]({BASE}sitemap.xml)', f'- [Source repository]({REPO_URL})', '']
    write('llms.txt', '\n'.join(L))
    F = ['# NameAtlas — full curated name list', '', f'> {len(CURATED)} curated baby names and {fmt(S["pet_names"])} pet names recorded in NameAtlas data release {VERSION} ({RELEASE_DATE}). Meanings are curated notes by the project owner with no per-record external citation; treat them as reference information. Site: {BASE}', '',
         '## Curated baby names', '', 'Format: [Name](page) — gender; origin; "meaning"; pronounced X', '']
    for r in sorted(CURATED, key=lambda r: r['name'].lower()):
        F.append(f'- [{r["name"]}]({BASE}name/{r["id"]}/) — {r.get("gender", "")}; {r.get("origin") or "origin not recorded"}; "{r.get("meaning") or "meaning not recorded"}"' + (f'; pronounced {r["pronunciation"]}' if r.get('pronunciation') else ''))
    F += ['', '## Pet names', '', 'Format: [Name](page) — animals; "meaning" (informal). Names without a link have no standalone page yet.', '']
    for s, rs in sorted(PET_BY_SLUG.items(), key=lambda kv: kv[1][0]['name'].lower()):
        if not os.path.exists(f'pet-name/{s}/index.html'): continue
        means = '; '.join(sorted({r['meaning'] for r in rs if r.get('meaning')}))
        link = f'[{rs[0]["name"]}]({BASE}pet-name/{s}/)' if not is_noindex(read(f'pet-name/{s}/index.html')) else rs[0]['name']   # thin pages are noindex: name only, no link
        F.append(f'- {link} — {", ".join(sorted({r["animal"] for r in rs}))}' + (f'; "{means}"' if means else ''))
    write('llms-full.txt', '\n'.join(F) + '\n')

def build_sitemaps(baseline):
    old = {}
    for f in glob.glob('sitemap-*.xml'):
        for m in re.finditer(r'<url><loc>([^<]+)</loc>(?:<lastmod>([^<]+)</lastmod>)?(?:<changefreq>([^<]+)</changefreq>)?(?:<priority>([^<]+)</priority>)?', read(f)): old[unquote(m[1])] = (m[2], m[3], m[4])
    groups = {'core': [], 'names': [], 'pets': []}; shas = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
    for p in sorted(glob.glob('**/*.html', recursive=True)):
        if p in ('404.html', 'offline.html') or p.startswith(('tests/', 'reports/', 'node_modules/')): continue
        if is_noindex(read(p)): continue
        u = url_of(p); g = 'names' if p.startswith('name/') else 'pets' if p.startswith('pet-name/') else 'core'
        changed = baseline is None or baseline.get(p) != shas(p)
        prev = old.get(u, (None, 'monthly', '0.6' if g != 'core' else '0.7'))
        lm = RELEASE_DATE if changed else prev[0]
        groups[g].append((u, lm, prev[1] or 'monthly', prev[2] or '0.6'))
    # keep the original ordering of the core sitemap (home first), new pages after it
    order = {u: i for i, u in enumerate(re.findall(r'<loc>([^<]+)</loc>', read('sitemap-core.xml')))}
    groups['core'].sort(key=lambda t: (order.get(t[0], 10 ** 6), t[0]))
    for g, rows in groups.items():
        write(f'sitemap-{g}.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(
            f'  <url><loc>{esc(quote(u, safe=":/%"))}</loc>' + (f'<lastmod>{lm}</lastmod>' if lm else '') + f'<changefreq>{cf}</changefreq><priority>{pr}</priority></url>\n' for u, lm, cf, pr in rows) + '</urlset>\n')
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(
        f'  <sitemap><loc>{BASE}sitemap-{g}.xml</loc><lastmod>{RELEASE_DATE}</lastmod></sitemap>\n' for g in groups) + '</sitemapindex>\n')
    report['sitemap_urls'] = {g: len(r) for g, r in groups.items()}

# ---------------------------------------------------------------------------------------------------------------- global head/footer pass
def global_pass(p, h):
    indexable = not is_noindex(h) and p not in ('404.html', 'offline.html')
    if 'twitter:card" content="summary"' in h and 'og-default.png' in h: h = h.replace('twitter:card" content="summary"', 'twitter:card" content="summary_large_image"')
    extra = ''
    if indexable and 'name="robots"' not in h: extra += '<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1">'
    if 'property="og:locale"' not in h: extra += '<meta property="og:locale" content="en_US">'
    if 'name="theme-color"' not in h: extra += '<meta name="theme-color" content="#0B1426">'
    if extra: h = h.replace('</head>', extra + '</head>', 1)
    m = re.search(r'<a href="((?:\.\./)*)pages/methodology\.html">Data Methodology</a>', h)
    if m and 'ai-and-citation.html' not in h:
        h = h.replace(m[0], m[0] + f'\n          <a href="{m[1]}pages/ai-and-citation.html">Data &amp; Citation</a>', 1)
    return h

def check_in_step():
    import shutil, subprocess, tempfile, filecmp
    with tempfile.TemporaryDirectory() as t:
        c = os.path.join(t, 's'); shutil.copytree('.', c, ignore=shutil.ignore_patterns('.git', '__pycache__', 'node_modules'))
        subprocess.run([sys.executable, 'scripts/seo_aeo_geo.py'], cwd=c, check=True, stdout=subprocess.DEVNULL)
        bad = [p for p in glob.glob('**/*', recursive=True) if os.path.isfile(p) and '__pycache__' not in p and not filecmp.cmp(p, os.path.join(c, p), shallow=False)]
    print(f'seo_aeo_geo --check: {len(bad)} file(s) out of step', bad[:5]); sys.exit(1 if bad else 0)

def main():
    if '--check' in sys.argv: check_in_step()
    baseline = None
    if '--baseline' in sys.argv:
        baseline = {}
        for l in read(sys.argv[sys.argv.index('--baseline') + 1]).splitlines():
            if '  ' in l: h_, p_ = l.split('  ', 1); baseline[p_.strip()] = h_
    citation_page()   # first, so it is part of every later pass
    pages = [p for p in sorted(glob.glob('**/*.html', recursive=True)) if not p.startswith(('tests/', 'reports/', 'node_modules/'))]
    for p in pages:
        h = read(p); o = h
        d = p.split('/')[0]
        if d == 'name' and p.count('/') == 2 and p.split('/')[1] in CBY: h = build_name_page(p); bump('name_pages')
        elif d == 'pet-name' and p.count('/') == 2: h = build_pet_page(p); bump('pet_pages')
        elif d in ('origins', 'meanings', 'letters', 'seo', 'pet-seo'):
            kind = 'hub' if p.endswith('/index.html') else ('pet' if d == 'pet-seo' else 'baby')
            h = build_landing(p, kind); h = landing_meta(p, h); bump('landing_pages')
        elif p == 'index.html': h = build_home(); bump('home')
        elif p == 'pages/about.html': h = build_about()
        elif p == 'pages/statistics.html': h = build_statistics()
        elif p == 'pages/methodology.html': h = build_methodology()
        elif p in TOOL_PAGES: h = build_tool(p)
        else: h = fix_claims(h)
        if p in CORE_META: h = set_meta(h, *CORE_META[p])
        if p == 'pages/baby-names.html' and "document.title = title + ' — NameAtlas';" in h and "if (title !== 'Baby Names') document.title" not in h:
            h = h.replace("document.title = title + ' — NameAtlas';", "if (title !== 'Baby Names') document.title = title + ' — NameAtlas';")   # keep the static (crawlable) title on the unfiltered page
        h = global_pass(p, h)
        if h != o: write(p, h); bump('files_changed')
    # core.js comment wording (no behaviour change)
    js = read('js/core.js'); js2 = fix_claims(js)
    if js2 != js: write('js/core.js', js2); bump('js_comment_fixes')
    build_robots(); build_sitemaps(baseline); build_llms()
    print(json.dumps(report, indent=1))

if __name__ == '__main__':
    main()
