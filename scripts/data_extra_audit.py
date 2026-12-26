#!/usr/bin/env python3
"""Read-only extra data checks for the v2.0.0 data-quality report (nothing is changed). Writes reports/DATA_EXTRA_AUDIT.json and prints it.
  python3 scripts/data_extra_audit.py"""
import json, re, unicodedata, collections, sys
def norm(s):
    s = re.sub('[\u0300-\u036f]', '', unicodedata.normalize('NFD', s)).lower(); return re.sub(r"['\u2019\-\s]", '', re.sub(r'\s+', ' ', s).strip())
rows = [l.split('\t') for l in open('data/index/search-names.tsv', encoding='utf-8').read().split('\n') if l]
R = {'index_rows': len(rows)}
R['not_nfc'] = sum(1 for r in rows if unicodedata.normalize('NFC', r[0]) != r[0])
R['leading_trailing_or_double_space'] = sum(1 for r in rows if r[0] != r[0].strip() or '  ' in r[0])
R['control_characters'] = sum(1 for r in rows if re.search(r'[\x00-\x1f\x7f]', r[0]))
R['contains_digit'] = sum(1 for r in rows if re.search(r'\d', r[0]))
R['characters_outside_letters_marks_apostrophe_hyphen_space_dot'] = sum(1 for r in rows if re.search(r"[^\w'\u2019\-. ]", r[0]))
R['all_lowercase_longer_than_3'] = sum(1 for r in rows if len(r[0]) > 3 and r[0] == r[0].lower())
R['all_uppercase_longer_than_3'] = sum(1 for r in rows if len(r[0]) > 3 and r[0] == r[0].upper() and r[0] != r[0].lower())
R['gender_values'] = dict(collections.Counter(r[1] for r in rows))
byk = collections.defaultdict(set)
for r in rows: byk[(norm(r[0]), r[1])].add(r[0])
multi = {k: v for k, v in byk.items() if len(v) > 1}
R['search_key_shared_by_different_spellings'] = {'groups': len(multi), 'rows_in_groups': sum(len(v) for v in multi.values()), 'examples': sorted(sorted(v) for v in multi.values())[:5], 'treatment': 'kept: punctuation/spacing variants of one name are valid alternative spellings, not duplicates'}
names = json.load(open('data/baby/names.json', encoding='utf-8')); cur = json.load(open('data/baby/names-curated.json', encoding='utf-8'))
idx = {norm(r[0]) for r in rows}
for label, data in (('profiles_3310', names), ('curated_574', cur)):
    c = {'records': len(data)}
    ids = collections.Counter(d['id'] for d in data); c['duplicate_ids'] = sum(1 for v in ids.values() if v > 1)
    ng = collections.Counter((d['name'], d['gender']) for d in data); c['duplicate_name_gender'] = sum(1 for v in ng.values() if v > 1)
    c['length_or_first_last_letter_inconsistent'] = sum(1 for d in data if d.get('length') != sum(unicodedata.category(ch)[0] in 'LM' for ch in d['name']) or d.get('startsWith') != d['name'][0].upper() or d.get('endsWith') != d['name'][-1].upper())
    c['verified_true_without_meaning_or_origin'] = sum(1 for d in data if d.get('verified') and not (d.get('meaning') and d.get('origin')))
    c['meaning_without_origin'] = sum(1 for d in data if d.get('meaning') and not d.get('origin'))
    c['language_differs_from_origin'] = sum(1 for d in data if d.get('language') and d.get('origin') and d['language'] != d['origin'])
    c['negative_or_non_integer_popularity'] = sum(1 for d in data if 'ssa_count' in d and (not isinstance(d['ssa_count'], int) or d['ssa_count'] < 0))
    c['related_names_not_in_catalog'] = sum(1 for d in data for n in d.get('related', []) if norm(n) not in idx)
    c['variants_not_in_catalog'] = sum(1 for d in data for n in d.get('variants', []) if norm(n) not in idx)
    R[label] = c
json.dump(R, open('reports/DATA_EXTRA_AUDIT.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False); print(json.dumps(R, indent=1, ensure_ascii=False)[:3500])
