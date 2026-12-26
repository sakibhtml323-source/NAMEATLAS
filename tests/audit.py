import sys
import os,re,json,glob,html,base64,hashlib,urllib.parse as U,collections as C
pages=[p for p in glob.glob('**/*.html',recursive=True)]
R=C.defaultdict(list)
for p in pages:
    h=open(p,encoding='utf-8').read(); noidx=bool(re.search(r'name="robots"[^>]*noindex',h))
    code=re.sub(r'<script\b[^>]*>.*?</script>','',h,flags=re.S)
    for a in re.findall(r'\s(?:href|src)="([^"]*)"',code):
        if re.match(r'(https?:|mailto:|data:|#|$)',a): continue
        path=U.unquote(a.split('#')[0].split('?')[0])
        if not path: continue
        t=os.path.normpath(path[1:] if path.startswith('/') else os.path.join(os.path.dirname(p),path))
        if path.startswith('/'): R['root_absolute'].append((p,a))
        if os.path.isdir(t): t=os.path.join(t,'index.html')
        if not os.path.exists(t): R['broken_link'].append((p,a))
    if not noidx and p not in('404.html','offline.html'):
        for n,rx in [('no_title','<title>[^<]+'),('no_desc','name="description"'),('no_canonical','rel="canonical"'),('no_jsonld','application/ld\\+json'),('no_h1','<h1'),('no_lang','<html[^>]*lang=')]:
            if not re.search(rx,h): R[n].append(p)
    for i in re.findall(r'<img\b[^>]*>',code):
        if 'alt=' not in i: R['img_no_alt'].append(p)
    for j in re.findall(r'<script type="application/ld\+json">(.*?)</script>',h,re.S):
        try: json.loads(j)
        except Exception: R['bad_jsonld'].append(p)
    csp=re.search(r'Content-Security-Policy" content="([^"]*)',h)
    if not csp: R['no_csp'].append(p)
    else:
        for s in re.findall(r'<script(?![^>]*src)(?![^>]*ld\+json)[^>]*>(.*?)</script>',h,re.S):
            d='sha256-'+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()
            if d not in csp[1] and "'unsafe-inline'" not in csp[1].split('script-src')[-1].split(';')[0]: R['csp_hash'].append(p)
locs=[l for f in glob.glob('sitemap*.xml') for l in re.findall('<loc>(.*?)</loc>',open(f).read())]
base=re.search(r'rel="canonical" href="([^"]*)',open('index.html').read())[1]
for l in locs:
    if l.endswith('.xml'):continue
    t=U.unquote(l.replace(base,'').split('?')[0])
    if t=='' or t.endswith('/'): t+='index.html'
    if not os.path.exists(t): R['sitemap_missing'].append(l)
print('pages',len(pages),'locs',len(locs),'base',base)
for k,v in R.items(): print(k,len(v),v[:3])

sys.exit(1 if any(R.values()) else 0)   # CI must go red when the audit finds something
