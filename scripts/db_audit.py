#!/usr/bin/env python3
"""Read-only, reproducible integrity check of the name data. Writes reports/DATABASE_INTEGRITY.json. Exit 1 on a structural error."""
import json, glob, collections, unicodedata, os, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
J = lambda p: json.load(open(p, encoding='utf-8'))
rows = []
for f in sorted(glob.glob('data/shards/baby/?.json') + glob.glob('data/shards/baby/other.json')):
    j = J(f); rows += j if isinstance(j, list) else j.get('records', j.get('names', []))
C = collections.Counter
dup = lambda xs: sorted(k for k, v in C(xs).items() if v > 1)
letters = lambda s: sum(unicodedata.category(c)[0] in 'LM' for c in s)
bad = {
 'duplicate_id': dup(r['id'] for r in rows),
 'duplicate_name_gender': ['|'.join(k) for k in dup((r['name'], r['gender']) for r in rows)],
 'missing_required': [r.get('id') for r in rows if not all(r.get(k) for k in ('id', 'name', 'gender', 'source', 'license'))],
 'bad_gender': [r['id'] for r in rows if r['gender'] not in ('boy', 'girl', 'unisex')],
 'untrimmed_or_control_chars': [r['id'] for r in rows if r['name'] != r['name'].strip() or any(unicodedata.category(c)[0] == 'C' for c in r['name'])],
 'replacement_char': [r['id'] for r in rows if '\ufffd' in r['name']],
 'wrong_length': [r['id'] for r in rows if r.get('length') != letters(r['name'])],
}
obs = {s: sum(len(J(f)['rows']) for f in glob.glob(f'data/statistics/{s}/*.json')) for s in ('ssa', 'insee')}
neg = [f for s in obs for f in glob.glob(f'data/statistics/{s}/*.json') for x in J(f)['rows'] if not isinstance(x[-1], int) or x[-1] <= 0]
idx = sum(sum(1 for line in open(f, encoding='utf-8') if line.strip()) for f in glob.glob('data/index/seg/*.tsv'))
pets = [r for f in glob.glob('data/pets/*.json') if '/_' not in f and not f.endswith('pages.json') for r in J(f)]
counts = {'name_gender_rows': len(rows), 'unique_spellings': len({r['name'] for r in rows}), 'with_meaning': sum(bool(r.get('meaning')) for r in rows),
  'with_origin': sum(bool(r.get('origin')) for r in rows), 'ssa_observations': obs['ssa'], 'insee_observations': obs['insee'], 'observations': sum(obs.values()),
  'search_index_lines': idx, 'pet_records': len(pets), 'by_source': dict(C(r['source'] for r in rows)), 'by_licence': dict(C(r['license'] for r in rows))}
bad['non_positive_observation'] = sorted(set(neg))
report = {'counts': counts, 'problems': {k: {'count': len(v), 'examples': v[:10]} for k, v in bad.items()},
  'not_checked': 'Meanings and origins are not compared with external references; no per-record citation is stored.'}
json.dump(report, open('reports/DATABASE_INTEGRITY.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(report, ensure_ascii=False, indent=1))

# --- cross-file consistency (added in 2.0.17) -----------------------------------------------------
def cross_checks():
    raw = collections.defaultdict(collections.Counter)
    for f in glob.glob('data/statistics/ssa/*.json'):
        j = J(f)
        for n, g, c in j['rows']: raw[(n.lower(), g)][j['year']] += c
    wrong = []
    for f in glob.glob('data/statistics/histories/**/*.json', recursive=True):
        h = J(f); key = h['name'].lower()
        gs = ['M', 'F']   # a history series is the total for the spelling; gender_stat is only the majority sex
        s = collections.Counter()
        for g in gs: s += raw[(key, g)]
        if dict(s) != {y: c for y, c in h['series']} or h['total'] != sum(s.values()): wrong.append(f)
    cur = J('data/baby/names.json'); known = {(r['name'].lower(), r['gender']) for r in rows}
    return {'history_files_checked': len(glob.glob('data/statistics/histories/**/*.json', recursive=True)),
            'history_files_not_matching_raw_years': wrong[:20], 'history_mismatch_count': len(wrong),
            'curated_profiles': len(cur), 'curated_name_gender_not_in_catalog': [r['name'] for r in cur if (r['name'].lower(), r['gender']) not in known],
            'non_nfc_names': sum(unicodedata.normalize('NFC', r['name']) != r['name'] for r in rows),
            'case_only_pairs': [sorted(v) for v in (lambda d: [d[k] for k in d if len(d[k]) > 1])(_by_fold())]}
def _by_fold():
    d = collections.defaultdict(set)
    for r in rows: d[r['name'].casefold()].add(r['name'])
    return d
x = cross_checks(); report['cross_checks'] = x
json.dump(report, open('reports/DATABASE_INTEGRITY.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(json.dumps(x, ensure_ascii=False)[:1500])
sys.exit(1 if x['history_mismatch_count'] or any(bad[k] for k in ('duplicate_id', 'duplicate_name_gender', 'missing_required', 'bad_gender', 'non_positive_observation')) else 0)
