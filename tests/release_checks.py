"""Offline release checks: sitemap, canonical, internal links, JSON-LD syntax, counts, duplicates."""
import glob, json, os, re, sys, urllib.parse
BASE = 'https://sakibhtml323-source.github.io/NAMEATLAS/'
read = lambda p: open(p, encoding='utf-8').read()
file_of = lambda u: (lambda r: r + 'index.html' if r == '' or r.endswith('/') else r)(urllib.parse.unquote(u[len(BASE):]))
res = {}
urls = [u for f in glob.glob('sitemap-*.xml') for u in re.findall(r'<loc>(.*?)</loc>', read(f))]
res['sitemap_duplicates'] = len(urls) - len(set(urls))
bad = []
for u in urls:
    p = file_of(u)
    if not os.path.isfile(p): bad.append(('missing', p)); continue
    h = read(p); c = re.search(r'rel="canonical" href="([^"]*)', h)
    if re.search(r'name="robots" content="[^"]*noindex', h): bad.append(('noindex', p))
    if not c or urllib.parse.unquote(c[1]) != urllib.parse.unquote(u): bad.append(('canonical', p))
res['sitemap_problems'] = len(bad)
broken, ld = [], []
pages = [p for p in glob.glob('**/*.html', recursive=True) if not p.startswith(('templates', 'tests', '_site'))]
for p in pages:
    h = read(p)
    for block in re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', h, re.S):
        try: json.loads(block)
        except ValueError: ld.append(p)
    for ref in re.findall(r'<(?:a|link|script|img)\b[^>]*?\s(?:href|src)="([^"]*)"', re.sub(r'<script\b[^>]*>.*?</script>', lambda m: m[0].split('>')[0] + '>', h, flags=re.S)):
        r = ref.split('#')[0].split('?')[0]
        if not r or re.match(r'[a-z]+:|//', r): continue
        t = urllib.parse.unquote(r[len('/NAMEATLAS/'):] if r.startswith('/NAMEATLAS/') else os.path.normpath(os.path.join(os.path.dirname(p), r)))
        if os.path.isdir(t or '.'): t = os.path.join(t, 'index.html')
        if not os.path.isfile(t): broken.append((p, ref))
res['broken_internal_refs'] = len(broken)
res['jsonld_syntax_errors'] = len(ld)
pets = [x['name'].lower() for f in ('dogs', 'cats', 'birds', 'other') for x in json.load(open(f'data/pets/{f}.json', encoding='utf-8'))]
res_info = {'sitemap_urls': len(urls), 'html_pages': len(pages), 'pet_records': len(pets), 'unique_pet_names': len(set(pets))}
claimed = {int(n) for p in ['index.html', *glob.glob('pages/*.html')] for n in re.findall(r'\b(\d+) pet names', read(p))}
res['pet_count_claims_wrong'] = len(claimed - {len(set(pets))})
out = {'info': res_info, 'checks': res, 'examples': {'sitemap': bad[:5], 'links': broken[:5], 'jsonld': ld[:5]}}
json.dump(out, open('reports/release_checks.json', 'w'), indent=1)
print(json.dumps(out))
sys.exit(1 if any(res.values()) else 0)
