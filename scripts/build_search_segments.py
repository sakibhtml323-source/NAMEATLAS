#!/usr/bin/env python3
"""Splits the whole-catalog search index (data/index/search-names.tsv) into one small file per first letter, so a search can fetch only the segment it needs.

  python3 scripts/build_search_segments.py            write data/index/seg/<a-z|_>.tsv and data/index/seg/manifest.json
  python3 scripts/build_search_segments.py --check    exit 1 if the segments are missing / stale (union != search-names.tsv)

Segment key = first character of the search key of the name, computed exactly as js/core.js does it (fold: NFD, drop U+0300-036F, lower-case, collapse
whitespace; then drop apostrophes, hyphens and spaces). a-z -> that letter, anything else -> '_'. Rows keep their order and their 4 columns
(name, gender, id, origin); no row is dropped or changed. tests/data_tests.py and tests/unit.js verify the union and the key against the real core.js."""
import re, os, sys, json, unicodedata, hashlib
SRC = 'data/index/search-names.tsv'; DST = 'data/index/seg'
def fold(s):
    s = unicodedata.normalize('NFD', s); s = re.sub('[\u0300-\u036f]', '', s).lower()
    return re.sub(r'\s+', ' ', s).strip()
def norm(s): return re.sub(r"['\u2019\-\s]", '', fold(s))
def key(name):
    k = norm(name); return k[0] if k and 'a' <= k[0] <= 'z' else '_'
def build():
    raw = open(SRC, encoding='utf-8').read(); segs = {}
    for line in raw.split('\n'):
        if not line: continue
        segs.setdefault(key(line.split('\t')[0]), []).append(line)
    return raw, segs
def main(check):
    raw, segs = build(); man = {'version': 1, 'source': SRC, 'rows': sum(len(v) for v in segs.values()), 'source_sha256': hashlib.sha256(raw.encode('utf-8')).hexdigest(), 'segments': {}}
    files = {}
    for k in sorted(segs):
        body = '\n'.join(segs[k]); files[f'{DST}/{k}.tsv'] = body
        man['segments'][k] = {'rows': len(segs[k]), 'bytes': len(body.encode('utf-8'))}
    files[f'{DST}/manifest.json'] = json.dumps(man, ensure_ascii=False, separators=(',', ':'))
    if check:
        bad = [p for p, b in files.items() if not os.path.exists(p) or open(p, encoding='utf-8').read() != b]
        extra = [f for f in os.listdir(DST) if f'{DST}/{f}' not in files] if os.path.isdir(DST) else []
        print('segments', 'OK' if not bad and not extra else f'STALE: {bad[:3]} extra {extra[:3]}', f'({man["rows"]} rows in {len(segs)} files)'); return 1 if (bad or extra) else 0
    os.makedirs(DST, exist_ok=True)
    for f in os.listdir(DST):
        if f'{DST}/{f}' not in files: os.remove(f'{DST}/{f}')
    for p, b in files.items(): open(p, 'w', encoding='utf-8', newline='\n').write(b)
    print('wrote', len(segs), 'segments,', man['rows'], 'rows; largest', max(v['bytes'] for v in man['segments'].values()), 'bytes'); return 0
if __name__ == '__main__': sys.exit(main('--check' in sys.argv))
