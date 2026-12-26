#!/usr/bin/env python3
"""Idempotent: merge same name+gender, rebuild the search index and pet associations, then regenerate every figure via scripts/stats.py.
Run from the project root:  python3 scripts/build.py"""
import json,glob,re,unicodedata as u,collections as C
def rd(p): return json.load(open(p,encoding='utf-8'))
def wr(p,d): open(p,'w',encoding='utf-8').write(json.dumps(d,ensure_ascii=False,separators=(',',':')))
def letters(n): return sum(1 for c in n if u.category(c)[0] in 'LM')   # "length" = letters and combining marks; spaces, hyphens, apostrophes do not count
def key(s): return ' '.join(u.normalize('NFC',s).replace('’',"'").replace('‐','-').casefold().split())
man=rd('data/shards/baby/manifest.json'); idx=[]; rows=[]; log=[]
for L,info in sorted(man['letters'].items()):
    files=info.get('parts') or [info['file']]; G={}; size=0
    old=[(f,rd(f)) for f in files]
    for f,d in old:
        out=[]
        for r in d:
            n=re.sub(r'^[\s\-]+|[\s\-]+$','',r['name'])
            if n and n!=r['name']: r['original_name']=r['name']; r['name']=n; r['startsWith']=n[0].upper(); r['endsWith']=n[-1].upper(); r['length']=letters(n)
            for fld,val in (('startsWith',r['name'][:1].upper()),('endsWith',r['name'][-1:].upper()),('length',letters(r['name']))):
                if fld in r and r[fld]!=val: r[fld]=val   # derived fields always follow the (trimmed) name
            k=(key(r['name']),r.get('gender'))
            if k not in G: G[k]=r; out.append(r); continue
            a=G[k]; a.setdefault('source_history',[]).append(r)
            a['merged_ids']=sorted(set(a.get('merged_ids',[])+[r['id']]+r.get('merged_ids',[]))-{a['id']})
            a['sources']=sorted(set(a.get('sources') or [])|set(r.get('sources') or [])|{x for x in (a.get('source'),r.get('source')) if x})
            for f2 in ('meaning','origin'):
                if not a.get(f2) and r.get(f2): a[f2]=r[f2]
            log.append({'name':r['name'],'gender':r.get('gender'),'kept':a['id'],'merged':r['id']})
        for r in out:
            if not r.get('license'): r['provenance_status']='needs_review'
        rows+=out; size+=len(out); idx+=['\t'.join((r['name'],r.get('gender') or '',r['id'],r.get('origin') or '')) for r in out]
        old_d=out; wr(f,old_d)
    info['count']=size
wr('data/shards/baby/manifest.json',man)
open('data/index/search-names.tsv','w',encoding='utf-8').write('\n'.join(idx))
# Cumulative and derived from the data itself, so a re-run (which merges nothing new) never shrinks the log
wr('data/statistics/duplicate-resolution.json',[{'name':r['name'],'gender':r.get('gender'),'kept':r['id'],'merged':h['id']} for r in rows for h in r.get('source_history',[])])
pets=[r for a in ('dogs','cats','birds','other') for r in rd(f'data/pets/{a}.json')]
P=C.defaultdict(set)
for r in pets: P[key(r['name'])].add(r['animal'])
pages=0
for name,an in P.items():
    p='pet-name/'+re.sub('[^a-z0-9]+','-',name).strip('-')+'/index.html'
    try: h=open(p,encoding='utf-8').read()
    except FileNotFoundError: continue
    h=re.sub(r'<p data-animals>.*?</p>','',h)
    if len(an)>1: h=h.replace('</h1>','</h1><p data-animals>Listed for: '+', '.join(sorted(an))+'.</p>',1); pages+=1
    open(p,'w',encoding='utf-8').write(h)
import subprocess,sys
subprocess.check_call([sys.executable,'scripts/stats.py','--write'])   # the only place figures are computed
print('merged this run',len(log),'| pet pages with multi-animal note',pages)
