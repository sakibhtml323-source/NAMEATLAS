#!/usr/bin/env python3
"""Check every JSON-LD block against the schema.org vocabulary file (types exist, properties exist and fit the type).
Usage: python3 tests/schema_check.py schemaorg-current-https.jsonld"""
import json, re, sys, glob, os, collections
if len(sys.argv) < 2: sys.exit('usage: python3 tests/schema_check.py schemaorg-current-https.jsonld')
g = json.load(open(sys.argv[1]))['@graph']
ids = lambda v: [x['@id'].split(':')[-1] for x in (v if isinstance(v, list) else [v])] if v else []
parents, dom = {}, {}
for n in g:
    k = n['@id'].split(':')[-1]
    if n.get('@type') == 'rdf:Property': dom[k] = set(ids(n.get('schema:domainIncludes')))
    else: parents[k] = ids(n.get('rdfs:subClassOf'))
def anc(t): 
    s = {t}
    for p in parents.get(t, []): s |= anc(p)
    return s
bad = collections.Counter(); blocks = 0
def walk(o, f):
    if isinstance(o, list): return [walk(x, f) for x in o]
    if not isinstance(o, dict): return
    types = o.get('@type'); types = types if isinstance(types, list) else [types] if types else []
    for t in types:
        if t not in parents: bad[f'unknown type {t}'] += 1
    for k, v in o.items():
        if not k.startswith('@') and types:
            if k == 'query-input': continue  # Google's documented SearchAction annotation, not in the vocabulary
            if k not in dom: bad[f'unknown property {k}'] += 1
            elif not any(dom[k] & anc(t) for t in types): bad[f'{k} not valid on {"/".join(types)}'] += 1
        walk(v, f)
for f in glob.glob('**/*.html', recursive=True):
    for b in re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', open(f, encoding='utf-8').read(), re.S):
        blocks += 1
        try: walk(json.loads(b), f)
        except ValueError: bad['invalid JSON in ' + f] += 1
print('JSON-LD blocks', blocks, 'problems', dict(bad)); sys.exit(1 if bad or not blocks else 0)
