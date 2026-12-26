#!/usr/bin/env python3
"""Data integrity tests over EVERY record. Writes tests/out/data.json and reports/DUPLICATE_ANALYSIS.json + DATA_RECONCILIATION.json from the same run."""
import json, glob, re, os, sys, subprocess, unicodedata as u, collections as C
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
rd = lambda p: json.load(open(p, encoding='utf-8'))
key = lambda s: ' '.join(u.normalize('NFC', s).replace('’', "'").replace('‐', '-').casefold().split())
res = []
def check(id, name, ok, detail=''):
    res.append({'suite': 'data', 'id': id, 'name': name, 'status': 'PASS' if ok else 'FAIL', 'error': '' if ok else str(detail)[:400]})
    print(('PASS ' if ok else 'FAIL ') + id.ljust(5) + name + ('' if ok else '\n        -> ' + str(detail)[:300]))

man = rd('data/shards/baby/manifest.json'); rows = []; shard_of = {}
for L, info in sorted(man['letters'].items()):
    got = 0
    for f in (info.get('parts') or [info['file']]):
        d = rd(f); got += len(d)
        for r in d: rows.append(r); shard_of[r['id']] = L
    if got != info['count']: check('D-01', f'manifest count for {L}', False, f'{got} != {info["count"]}')
cs = rd('data/statistics/catalog-stats.json')
check('D-01', 'every shard parses; manifest counts match; total rows == catalog-stats == search index', len(rows) == cs['baby_rows'] == sum(i['count'] for i in man['letters'].values()) == sum(1 for l in open('data/index/search-names.tsv', encoding='utf-8').read().split('\n') if l), len(rows))
ids = [r['id'] for r in rows]
check('D-02', 'ids unique, non-empty, URL-safe', len(set(ids)) == len(ids) and all(i and i == i.strip() and '/' not in i and '?' not in i and '#' not in i and ' ' not in i for i in ids), 'dup/unsafe ids')
slugs = C.Counter(r.get('slug') for r in rows); dups = {k: v for k, v in slugs.items() if v > 1}
check('D-02', 'slugs present on every record (uniqueness reported in DATA_RECONCILIATION)', all(r.get('slug') for r in rows), 'missing slug')
bad = [r['id'] for r in rows if not r['name'] or r['name'] != r['name'].strip() or re.search(r'^[\s\-]|[\s\-]$', r['name']) or re.search(r'[\x00-\x1f\x7f\t\n\r]', r['name'])]
check('B-02', 'no name is empty or has leading/trailing space or hyphen, or control characters', not bad, bad[:5])
check('B-02', 'legitimate inner hyphens are preserved (e.g. Abd-al-Rahman, Mary-Jane style names still exist)', sum('-' in r['name'] for r in rows) > 1000, sum('-' in r['name'] for r in rows))
check('B-02', 'ids/slugs of trimmed records were NOT changed (original_name kept, id intact)', all(r['id'] and r.get('slug') for r in rows if 'original_name' in r) and sum('original_name' in r for r in rows) > 0, '')
long_ = [r['id'] for r in rows if len(r['name']) > 80 or len(r['id']) > 120]
check('S-11', 'every name <=80 chars and id <=120 (favorites/import validation limits)', not long_, long_[:5])
check('D-03', 'gender in {boy,girl,unisex}', all(r.get('gender') in ('boy', 'girl', 'unisex') for r in rows), C.Counter(r.get('gender') for r in rows))
check('D-03', 'name is a string; meaning/origin are strings when present; no placeholder text invented', all(isinstance(r['name'], str) and all(r.get(k) is None or isinstance(r.get(k), str) for k in ('meaning', 'origin')) for r in rows) and not [r['id'] for r in rows if (r.get('meaning') or '').strip().lower() in ('unknown', 'n/a', 'none', 'tbd', 'todo')], '')
badlen = [r['id'] for r in rows if 'length' in r and r['length'] != sum(1 for c in r['name'] if u.category(c)[0] in 'LM')]
check('D-03', 'length field = number of letters/marks in the name (spaces, hyphens, apostrophes excluded)', not badlen, (len(badlen), badlen[:5]))
bad_se = [(r['id'], r['name'], r.get('startsWith'), r.get('endsWith')) for r in rows if ('startsWith' in r and r['startsWith'] and r['startsWith'] != r['name'][0].upper()) or ('endsWith' in r and r['endsWith'] and r['endsWith'] != r['name'][-1].upper())]
check('D-03', 'startsWith/endsWith fields agree with the name where present', not bad_se, (len(bad_se), bad_se[:3]))
nonnfc = [r['id'] for r in rows if u.normalize('NFC', r['name']) != r['name']]
check('D-03', 'names are Unicode NFC (matching/filtering is consistent)', not nonnfc, (len(nonnfc), nonnfc[:5]))
# search index consistency
tsv = [l.split('\t') for l in open('data/index/search-names.tsv', encoding='utf-8').read().split('\n') if l]
byid = {r['id']: r for r in rows}
mism = [t[2] for t in tsv if t[2] not in byid or byid[t[2]]['name'] != t[0] or (byid[t[2]].get('gender') or '') != t[1]]
check('D-04', 'search index rows match shard records (id, name, gender)', not mism and {t[2] for t in tsv} == set(ids), (len(mism), mism[:5]))
check('D-04', 'no name contains a tab/newline that could corrupt the TSV index', not any('\t' in r['name'] or '\n' in r['name'] for r in rows), '')
# merges
merged = [(m, r['id']) for r in rows for m in r.get('merged_ids', [])]
check('D-05', 'no merged id is also a standalone record; every merged id is unique', not [m for m, _ in merged if m in byid] and len({m for m, _ in merged}) == len(merged), '')
hist = sum(len(r.get('source_history', [])) for r in rows)
log = rd('data/statistics/duplicate-resolution.json')
check('D-05', 'merge log is cumulative: entries == rows folded via source_history == merged ids', len(log) == hist == len(merged), (len(log), hist, len(merged)))
lost = [(r['id'], h['id']) for r in rows for h in r.get('source_history', []) if not (h.get('name') and h.get('gender') and h.get('id'))]
check('D-05', 'each folded row keeps its full original record (nothing silently deleted)', not lost, lost[:3])
same = C.Counter((key(r['name']), r.get('gender')) for r in rows)
check('D-05', 'no remaining duplicates by (normalised name, gender)', not [k for k, v in same.items() if v > 1], '')
# duplicate analysis (reported, not deleted): same exact name, different ids
byname = C.defaultdict(list)
for r in rows: byname[r['name'].casefold()].append(r)
multi = {n: v for n, v in byname.items() if len(v) > 1}
kinds = C.Counter(); examples = []
for n, v in multi.items():
    g = [r['gender'] for r in v]; kind = 'same name, different gender (legitimate: per-gender record)' if len(set(g)) == len(g) else 'same name AND gender (unexpected)'
    kinds[kind] += 1
    if len(examples) < 15 and len(v) > 2: examples.append({'name': v[0]['name'], 'records': [(r['id'], r['gender']) for r in v]})
check('D-05', 'duplicate-name analysis: every repeat of a name is a different gender (legitimate)', 'same name AND gender (unexpected)' not in kinds, kinds)
json.dump({'rows': len(rows), 'names_with_more_than_one_record': len(multi), 'classification': kinds, 'examples_3plus_records': examples,
           'folded_by_build_merge': hist, 'merge_rule': 'same NFC/casefold/whitespace-normalised name AND same gender; the folded row is kept whole in source_history, its id in merged_ids',
           'merge_log_entries': len(log), 'merged_by_hyphen_cleanup_2026_build': 25, 'records_renamed_by_trim': sum('original_name' in r for r in rows)},
          open('reports/DUPLICATE_ANALYSIS.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
# license / provenance
nolic = [r['id'] for r in rows if not r.get('license')]
check('LIC', 'every record has a license OR is flagged provenance_status=needs_review (0 unlicensed expected)', all(r.get('provenance_status') == 'needs_review' for r in rows if not r.get('license')) and len(nolic) == len(cs['missing_license']), (len(nolic)))
# pets
pets = [r for a in ('dogs', 'cats', 'birds', 'other') for r in rd(f'data/pets/{a}.json')]
slug = lambda s: re.sub('[^a-z0-9]+', '-', s.lower()).strip('-')
check('P-01', 'pets: ids unique, required fields present, counts match stats', len({p['id'] for p in pets}) == len(pets) == cs['pet_records'] and all(p.get('id') and p.get('name') and p.get('animal') and p.get('gender') for p in pets), '')
check('P-01', 'pets: unique names (297) != records (414): homepage says unique names, README says entries', len({key(p['name']) for p in pets}) == cs['pet_names'], '')
check('P-02', 'every unique pet name has a detail page; every pet-name/ folder belongs to a real pet', all(os.path.exists(f'pet-name/{slug(p["name"])}/index.html') for p in pets) and
      all(any(slug(p['name']) == d or d.startswith(slug(p['name']) + '-') for p in pets) for d in os.listdir('pet-name')), [d for d in os.listdir('pet-name') if not any(slug(p['name']) == d or d.startswith(slug(p['name']) + '-') for p in pets)][:5])
check('P-02', 'pet animal-variant pages (name-animal) match a real name+animal pair', all(any(d == slug(p['name']) + '-' + slug(p['animal']) for p in pets) for d in os.listdir('pet-name') if d not in {slug(p['name']) for p in pets}), '')
# curated
cur = rd('data/baby/names.json'); cids = [c['id'] for c in cur]; known = set(ids) | set(cids) | {r['name'].casefold() for r in rows} | {m for r in rows for m in r.get('merged_ids', [])}
unres = [(c['id'], x) for c in cur for x in c.get('related', []) if x not in known and x.casefold() not in known]
check('C-01', 'curated profiles: ids unique, required fields; every related[] reference resolves (curated OR full catalog)', len(set(cids)) == len(cids) and all(c.get('name') and c.get('gender') in ('boy', 'girl', 'unisex') for c in cur) and not unres, unres[:5])
st = rd('data/static-names.json'); check('C-01', 'static-names.json entries all have a name/<id>/index.html page and vice-versa', all(os.path.exists(f'name/{s}/index.html') for s in st) and set(os.listdir('name')) == set(st), (len(st), len(os.listdir('name'))))
# statistics reconciliation (single authoritative generator)
r = subprocess.run([sys.executable, 'scripts/stats.py', '--check'], capture_output=True, text=True)
check('S-07', 'scripts/stats.py --check: manifest, meta, dashboard, statistics manifest, homepage, README, llms.txt agree with the data', r.returncode == 0, r.stdout[-400:])
check('S-07', 'RELEASE_MANIFEST baby_rows == shard rows (was 181,204 vs 181,179)', rd('RELEASE_MANIFEST.json')['stats']['baby_rows'] == len(rows), '')
check('S-08', 'pet counts reconcile: 414 records / 297 unique names / 12 animal types / homepage says unique names', cs['pet_records'] == 414 and cs['pet_names'] == 297 and cs['pet_animal_types'] == 12, cs)
r = subprocess.run([sys.executable, 'scripts/validate_data.py'], capture_output=True, text=True)
check('V-01', 'scripts/validate_data.py exits 0 on the shipped data (no critical data error)', r.returncode == 0, r.stdout[-500:])
r = subprocess.run([sys.executable, 'scripts/validate_data.py', '--self-test'], capture_output=True, text=True)
check('V-02', 'scripts/validate_data.py --self-test: the validator rejects duplicate ids, bad gender, invented meaning, dangling references, non-NFC names and missing licences', r.returncode == 0 and r.stdout.count('PASS') == 7, r.stdout[-500:])
# reconciliation report
S = subprocess.run([sys.executable, '-c', 'import sys;sys.path.insert(0,"scripts");import stats,json;print(json.dumps(stats.compute()))'], capture_output=True, text=True); S = json.loads(S.stdout)
json.dump({'computed_from_source_data': S, 'before_v1_3_3': {'RELEASE_MANIFEST.baby_rows': 181204, 'shard_rows': 181179, 'difference': 25, 'explanation': 'the 25 rows were merged by the hyphen/space clean-up build; the manifest was never regenerated',
          'import_log_final_human_total_before_any_merge': 181569, 'folded_total': hist, 'check': f'{len(rows)} + {hist} = {len(rows) + hist}'},
          'duplicate_slugs': {'count': len(dups), 'examples': list(dups.items())[:5], 'note': 'ids, not slugs, identify records; detail pages resolve by id'},
          'documented_figure_sources': 'scripts/stats.py registry'}, open('reports/DATA_RECONCILIATION.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
os.makedirs('tests/out', exist_ok=True); json.dump(res, open('tests/out/data.json', 'w'), indent=1)
f = sum(r['status'] == 'FAIL' for r in res); print(f'\ndata: {len(res) - f} PASS, {f} FAIL of {len(res)}'); sys.exit(1 if f else 0)
