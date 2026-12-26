#!/usr/bin/env python3
"""Idempotent. Gives EVERY pet record exactly one static page that shows exactly that record, and links to it correctly.

  python3 scripts/pet_pages.py            write/repair pages, data/pets/pages.json, canonicals, card links, "Listed for" links
  python3 scripts/pet_pages.py --check    change nothing; exit 1 if anything is missing or wrong

Why (code review of v2.0.0, B-01/B-02/B-03/S-03/S-06): 414 pet records share 297 name pages. Some names belong to several animals (Luna: dog and cat),
and 70 older pages were thin stubs with a copied id ("apollo") and no action buttons. Now:
  * the page of a name  : pet-name/<slug>/            (the "primary" record; indexable when it is a full page)
  * the page of another animal of that name : pet-name/<slug>-<animal>/   (noindex, canonical = itself)
  * an old "<name>-<animal>" alias page (38 of them carried an id that is not in the data) is rewritten for its real record, canonical = that record's page
  * a stub or missing page is (re)written from templates/pet-record.tmpl with the right id, name, action buttons and details of ITS record
  * data/pets/pages.json maps record id -> page, so js/core.js and the static landing pages link to the page that shows that very record
  * "Similar names" cards in static pages are re-pointed to the page of the record whose meaning they show (when that is unambiguous)
Nothing in data/pets/*.json is changed."""
import json, re, os, sys, glob, html, collections as C

CHECK = '--check' in sys.argv
rd = lambda p: json.load(open(p, encoding='utf-8'))
slug = lambda s: re.sub('[^a-z0-9]+', '-', s.lower()).strip('-')
esc = lambda s: html.escape(str(s), quote=True)
BASE = re.search(r'rel="canonical" href="([^"]*)', open('index.html', encoding='utf-8').read())[1]
RECS = [r for a in ('dogs', 'cats', 'birds', 'other') for r in rd(f'data/pets/{a}.json')]
GROUPS = C.OrderedDict()
for r in RECS: GROUPS.setdefault(slug(r['name']), []).append(r)
label = lambda a: a.replace('-', ' ').title()
def plural(a):
    w = a.replace('-', ' ')
    return w if w in ('fish', 'sheep') else w + 's'
SEO = {os.path.basename(p)[:-5] for p in glob.glob('pet-seo/*.html')}
TEMPLATE = open('templates/pet-record.tmpl', encoding='utf-8').read()

# ---------------------------------------------------------------------------------------------------- reading existing pages
def page_path(s): return f'pet-name/{s}/index.html'
def read(p): return open(p, encoding='utf-8').read()
def const_of(h):
    m = re.search(r'const id="([^"]*)",type="pet",name="([^"]*)"', h)
    return (m[1], html.unescape(m[2])) if m else (None, None)
def is_full(h): return 'id="btn-fav"' in h and 'id="btn-share"' in h

# ---------------------------------------------------------------------------------------------------- rendering a record page
def explore_links(r, up):
    a = r['animal']; out = []
    if f'{a}-names' in SEO: out.append((f'{up}pet-seo/{a}-names.html', f'All {label(a)} Names'))
    for st in r.get('style', []):
        if f'{a}-{st}-names' in SEO: out.append((f'{up}pet-seo/{a}-{st}-names.html', f'{st.title()} {label(a)} Names'))
    return out

def record_main(r, others):
    """<main> of a record page. `others` = [(animal, page)] of the other records of the same name. Markup follows the full pages (hero, buttons, details, tags)."""
    up = '../../'; n = esc(r['name']); a = r['animal']
    m = f'<h1 class="detail-name">{n}</h1>' + (f'\n<p class="detail-meaning">{esc(r["meaning"])}</p>' if r.get('meaning') else '')
    s = ['<main id="main" tabindex="-1">', '<div class="detail-hero"><div class="container">',
         f'<nav class="breadcrumbs"><a href="{up}index.html">Home</a> <span class="sep">/</span>', f'<a href="{up}pages/pet-names.html">Pet Names</a> <span class="sep">/</span>', f'<span>{n}</span></nav>',
         '<div class="flex-between u-c511068">', f'<div>{m}</div>', '<div class="flex gap-2 u-62da067">',
         '<button class="btn btn-outline" id="btn-fav">♡ Favorite</button>', '<button class="btn btn-outline" id="btn-cmp">⇄ Compare</button>',
         '<button class="btn btn-outline" id="btn-copy">Copy</button>', '<button class="btn btn-outline" id="btn-share">Share</button>', '</div></div></div></div>',
         '<section class="section"><div class="container u-1d34c09">']
    if r.get('meaning'): s.append(f'<p class="mb-4 u-36ac80d"><strong>{n}</strong> is a name often chosen for {esc(plural(a))}, associated with “{esc(r["meaning"])}”.</p>')
    s.append('<div class="detail-section"><h2>Details</h2><div class="detail-grid">'
             f'<div class="detail-item"><label>Animal</label><span>{esc(label(a))}</span></div>'
             f'<div class="detail-item"><label>Gender preference</label><span>{esc((r.get("gender") or "unisex").title())}</span></div>'
             f'<div class="detail-item"><label>Length</label><span>{r.get("length")} letters</span></div>'
             f'<div class="detail-item"><label>Syllables</label><span>{r.get("syllables")}</span></div></div></div>')
    for head, key in (('Styles', 'style'), ('Personality Associations', 'personality')):
        if r.get(key): s.append(f'<div class="detail-section"><h2>{head}</h2><div class="flex gap-1 u-62da067">' + ''.join(f'<span class="tag u-58cdaa8">{esc(t)}</span>' for t in r[key]) + '</div></div>')
    if others:
        s.append('<div class="detail-section"><h2>Also listed for</h2><div class="flex gap-2 u-62da067">' + ''.join(f'<a href="../{esc(pg)}/" class="btn btn-outline btn-sm">{esc(label(an))}</a>' for an, pg in others) + '</div></div>')
    ex = explore_links(r, up)
    if ex: s.append('<div class="detail-section"><h2>Explore More</h2><div class="flex gap-2 u-62da067">' + ''.join(f'<a href="{u}" class="btn btn-outline btn-sm">{esc(t)}</a>' for u, t in ex) + '</div></div>')
    s.append(f'<div class="detail-section"><a href="{up}pages/pet-names.html" class="btn btn-outline btn-sm">All Pet Names</a>\n<a href="{up}pages/pet-generator.html" class="btn btn-outline btn-sm">Pet Generator</a></div>')
    s.append('</div></section>\n</main>')
    return '\n'.join(s)

def render(r, page, others, canon_page=None):
    n = r['name']; a = label(r['animal']).lower()
    title = esc(f'{n} — {label(r["animal"])} Name Meaning & Ideas | NameAtlas')
    desc = esc(f'{n} is a {a} name' + (f' meaning "{r["meaning"]}"' if r.get('meaning') else '') + '. Style and personality tags on NameAtlas.')
    return (TEMPLATE.replace('{{TITLE}}', title).replace('{{DESC}}', desc).replace('{{CANON}}', f'{BASE}pet-name/{canon_page or page}/')
            .replace('{{NAME_JSON}}', json.dumps(n, ensure_ascii=False)).replace('{{ID_JS}}', json.dumps(r['id'])).replace('{{NAME_JS}}', json.dumps(n, ensure_ascii=False))
            .replace('{{MAIN}}', record_main(r, others)))

# ---------------------------------------------------------------------------------------------------- planning
def plan():
    """-> (pages: {page: record}, mapping: {record id: page}, rewrites: [page paths to write])"""
    pages, mapping, writes = {}, {}, []
    existing = {}
    for p in glob.glob('pet-name/*/index.html'):
        s = p.split('/')[1]; h = read(p); existing[s] = (const_of(h)[0], is_full(h))
    for s, rs in GROUPS.items():
        ids = {r['id'] for r in rs}
        cid, full = existing.get(s, (None, False))
        if full and cid in ids: primary = next(r for r in rs if r['id'] == cid)
        else: primary = next((r for r in rs if r.get('meaning')), rs[0])
        pages[s] = primary; mapping[primary['id']] = s
        if not (full and cid in ids): writes.append(s)
        for r in rs:
            if r['id'] in mapping: continue
            hit = next((pg for pg, (c, f) in existing.items() if f and c == r['id'] and pg != s), None)
            if hit: pages[hit] = r; mapping[r['id']] = hit; continue
            pg = f"{s}-{r['animal']}"
            assert pg not in GROUPS or pg == s, f'page name clash: {pg}'
            pages[pg] = r; mapping[r['id']] = pg
            if pg not in existing or not existing[pg][1] or existing[pg][0] != r['id']: writes.append(pg)
    # Old "<name>-<animal>" alias pages that no record maps to: keep the URL, but make it show the right record (and carry its real id), canonical = the record's page.
    by_alias = {f"{slug(r['name'])}-{r['animal']}": r for r in RECS}; aliases = {}
    for pg in existing:
        if pg in pages: continue
        r = by_alias.get(pg)
        assert r is not None, f'orphan pet page that matches no record: {pg}'
        aliases[pg] = r
        if not (existing[pg][1] and existing[pg][0] == r['id']): writes.append(pg)
    return pages, mapping, writes, aliases

def others_of(r, mapping):
    s = slug(r['name']); return [(x['animal'], mapping[x['id']]) for x in GROUPS[s] if x['id'] != r['id']]

# ---------------------------------------------------------------------------------------------------- repairs of existing files
def retarget_self(h, url):
    h = re.sub(r'(rel="canonical" href=")[^"]*', lambda m: m[1] + url, h)
    h = re.sub(r'(property="og:url" content=")[^"]*', lambda m: m[1] + url, h)
    return re.sub(r'("position": 3, "name": "[^"]*", "item": ")[^"]*', lambda m: m[1] + url, h)

CARD = re.compile(r'<a href="((?:\.\./)*)pet-name/([^/"]+)/" (class="name-card[^"]*")><div class="name-card-name">([^<]*)</div><div class="name-card-meaning">([^<]*)</div></a>')
def fix_cards(h, ctx_animal, mapping):
    """Re-point a name card to the page of the record whose meaning it shows (only when that record is unambiguous)."""
    def one(m):
        pre, s, cls, nm, mean = m.groups(); rs = GROUPS.get(s)
        if not rs: return m[0]
        meaning = html.unescape(mean); cand = [r for r in rs if (r.get('meaning') or '') == meaning]
        if len(cand) > 1 and ctx_animal: cand = [r for r in cand if r['animal'] == ctx_animal] or cand
        if len(cand) != 1: return m[0]
        return f'<a href="{pre}pet-name/{mapping[cand[0]["id"]]}/" {cls}><div class="name-card-name">{nm}</div><div class="name-card-meaning">{mean}</div></a>'
    return CARD.sub(one, h)

def listed_for(h, r, mapping):
    m = re.search(r'<p data-animals>.*?</p>', h)
    if not m: return h
    items = []
    for x in sorted(GROUPS[slug(r['name'])], key=lambda z: z['animal']):
        items.append(esc(x['animal']) if x['id'] == r['id'] else f'<a href="../{esc(mapping[x["id"]])}/">{esc(x["animal"])}</a>')
    return h[:m.start()] + '<p data-animals>Listed for: ' + ', '.join(items) + '.</p>' + h[m.end():]

def main():
    pages, mapping, writes, aliases = plan(); problems = []; changed = 0
    def put(p, new):
        nonlocal changed
        old = read(p) if os.path.exists(p) else None
        if old != new:
            changed += 1
            if CHECK: problems.append(p)
            else:
                os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf-8', newline='\n').write(new)
    for pg in writes:
        r = pages.get(pg) or aliases[pg]; put(page_path(pg), render(r, pg, others_of(r, mapping), canon_page=mapping[r['id']] if pg in aliases else None))
    for pg, r in {**pages, **aliases}.items():
        p = page_path(pg)
        if not os.path.exists(p): continue
        h = read(p)
        if 'noindex' in h: h = retarget_self(h, f'{BASE}pet-name/{mapping[r["id"]] if pg in aliases else pg}/')   # S-03: a noindex page is its own canonical; an old alias URL points at the page of its record
        h = listed_for(h, r, mapping)
        h = fix_cards(h, r['animal'], mapping); put(p, h)
    for p in glob.glob('pet-seo/*.html'):
        ctx = os.path.basename(p).split('-names')[0].split('-')[0]
        a = next((x for x in sorted({r['animal'] for r in RECS}, key=len, reverse=True) if os.path.basename(p).startswith(x + '-')), None)
        put(p, fix_cards(read(p), a, mapping))
    for p in glob.glob('*.html') + glob.glob('pages/*.html') + glob.glob('collections/*.html'):
        if 'pet-name/' in read(p): put(p, fix_cards(read(p), None, mapping))
    js = json.dumps(dict(sorted(mapping.items())), ensure_ascii=False, separators=(',', ':'))
    out = 'data/pets/pages.json'
    if not os.path.exists(out) or read(out) != js:
        changed += 1
        if CHECK: problems.append(out)
        else: open(out, 'w', encoding='utf-8', newline='\n').write(js)
    print(('CHECK ' + ('OK' if not problems else f'NOT CLEAN: {problems[:5]} ...')) if CHECK else f'pet pages: {len(pages)} record pages + {len(aliases)} alias pages for {len(RECS)} records, wrote/changed {changed} file(s), {len(writes)} page(s) generated')
    return 1 if problems else 0

if __name__ == '__main__': sys.exit(main())
