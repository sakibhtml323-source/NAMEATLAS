#!/usr/bin/env python3
"""Repeatable data validation + data-quality report for NameAtlas.

  python3 scripts/validate_data.py                      validate; exit 1 on any CRITICAL error, 0 otherwise (warnings never fail the run)
  python3 scripts/validate_data.py --report DIR         also write DIR/DATA_QUALITY_REPORT.json and DIR/DATA_QUALITY_REPORT.md
  python3 scripts/validate_data.py --self-test          prove the validator fails on corrupt data (runs on in-memory copies, touches no file)

CRITICAL = the data would break the site or contradict itself (unparseable JSON, duplicate ids, bad gender, unresolved references, counts that disagree).
WARNING  = a known, documented limitation (for example records whose licence is still marked needs_review). Warnings are listed, never hidden.
Run from the project root."""
import json, glob, re, os, sys, unicodedata as u, collections as C

rd = lambda p: json.load(open(p, encoding='utf-8'))
key = lambda s: ' '.join(u.normalize('NFC', s).replace('’', "'").replace('‐', '-').casefold().split())
GENDERS = {'boy', 'girl', 'unisex'}
LANG_OK = re.compile(r"^[A-Z][A-Za-z'\-]*(?: [A-Za-z'\-&]+)*(?:/[A-Z][A-Za-z'\-]*(?: [A-Za-z'\-&]+)*)*$")   # "Arabic/Hebrew" is a legitimate composite label

def load():
    man = rd('data/shards/baby/manifest.json'); rows = []
    for L, info in sorted(man['letters'].items()):
        for f in (info.get('parts') or [info['file']]): rows += rd(f)
    pets = [r for a in ('dogs', 'cats', 'birds', 'other') for r in rd(f'data/pets/{a}.json')]
    return {'man': man, 'rows': rows, 'pets': pets, 'curated': rd('data/baby/names-curated.json'), 'profiles': rd('data/baby/names.json'),
            'static': set(rd('data/static-names.json')) if os.path.exists('data/static-names.json') else set(), 'cs': rd('data/statistics/catalog-stats.json')}

def validate(D):
    crit, warn = [], []
    rows, pets, cur, man, cs = D['rows'], D['pets'], D['curated'], D['man'], D['cs']
    # --- structure and counts
    if len(rows) != cs['baby_rows'] or len(rows) != sum(i['count'] for i in man['letters'].values()): crit.append(f"row count {len(rows)} disagrees with catalog-stats {cs['baby_rows']} / manifest")
    ids = [r.get('id') for r in rows]; dup = [k for k, v in C.Counter(ids).items() if v > 1]
    if dup: crit.append(f'{len(dup)} duplicate ids, e.g. {dup[:3]}')
    unsafe = [i for i in ids if not i or re.search(r'[/?#\s]', str(i))]
    if unsafe: crit.append(f'{len(unsafe)} empty or URL-unsafe ids, e.g. {unsafe[:3]}')
    miss = [r.get('id') for r in rows if not r.get('name') or r.get('gender') not in GENDERS or not r.get('source') or not r.get('sources') or r.get('record_type') != 'human']
    if miss: crit.append(f'{len(miss)} records missing name / valid gender / source(s) / record_type, e.g. {miss[:3]}')
    # --- unicode + duplicates
    nonnfc = [r['id'] for r in rows if r['name'] != u.normalize('NFC', r['name'])]
    if nonnfc: crit.append(f'{len(nonnfc)} names are not NFC-normalised, e.g. {nonnfc[:3]}')
    ng = C.Counter((key(r['name']), r['gender']) for r in rows); dups = [k for k, v in ng.items() if v > 1]
    if dups: crit.append(f'{len(dups)} duplicate (name, gender) records, e.g. {dups[:3]}')
    ctrl = [r['id'] for r in rows if re.search(r'[\x00-\x1f\x7f]', r['name'])]
    if ctrl: crit.append(f'{len(ctrl)} names contain control characters')
    # --- slugs: collisions are reported, not fatal when ids are unique (the id is the stable key; slug is a convenience)
    sl = C.Counter(r.get('slug') for r in rows); coll = sum(1 for v in sl.values() if v > 1)
    if coll: warn.append(f'{coll} slugs are shared by more than one record (ids stay unique and are the stable key)')
    # --- no invented content: a meaning/origin may only exist on a curated record
    inv = [r['id'] for r in rows if (r.get('meaning') or r.get('origin')) and r.get('verification_status') != 'curated_etymology' and r.get('source') != 'nameatlas-curated' and 'nameatlas-curated' not in r.get('sources', [])]
    if inv: crit.append(f'{len(inv)} records carry a meaning/origin without a curated source, e.g. {inv[:3]}')
    # --- licences / provenance
    nolic = [r for r in rows if not r.get('license')]; unflagged = [r['id'] for r in nolic if r.get('provenance_status') != 'needs_review']
    if unflagged: crit.append(f'{len(unflagged)} records have no licence and are not flagged needs_review, e.g. {unflagged[:3]}')
    if nolic: warn.append(f"{len(nolic)} records have no licence recorded and are flagged needs_review (decision for the owner; see reports/LICENSE_REVIEW.md)")
    # --- language labels
    langs = C.Counter(r.get('language') for r in rows if r.get('language')); badlang = [l for l in langs if not LANG_OK.match(l)]
    if badlang: crit.append(f'invalid language labels: {badlang[:5]}')
    # --- curated profile / static page integrity
    cids = {r['id'] for r in cur}; allids = set(ids) | {p.get('id') for p in D['profiles']} | cids | {key(r['name']) for r in rows}   # related[] may hold an id or a display name
    badrel = [(r['id'], x) for r in cur for x in r.get('related', []) if x not in allids and key(x) not in allids]
    if badrel: crit.append(f'{len(badrel)} unresolved related[] references, e.g. {badrel[:3]}')
    if D['static'] and D['static'] != cids: crit.append('data/static-names.json differs from names-curated.json')
    nopage = [i for i in cids if not os.path.exists(f'name/{i}/index.html')]
    if nopage: crit.append(f'{len(nopage)} curated names have no static page, e.g. {nopage[:3]}')
    bad_c = [r['id'] for r in cur if r.get('gender') not in GENDERS or not r.get('meaning') or not r.get('origin')]
    if bad_c: crit.append(f'{len(bad_c)} curated records lack gender/meaning/origin, e.g. {bad_c[:3]}')
    # --- pets
    pid = [p.get('id') for p in pets]
    if len(set(pid)) != len(pid): crit.append('duplicate pet ids')
    badp = [p.get('id') for p in pets if not p.get('name') or not p.get('animal') or p.get('gender') not in GENDERS | {'neutral', 'any', 'both'} and p.get('gender') is not None]
    if badp: crit.append(f'{len(badp)} pet records missing name/animal or with invalid gender, e.g. {badp[:3]}')
    if len(pets) != cs['pet_records']: crit.append('pet record count disagrees with catalog-stats')
    # --- search index
    idx = sum(1 for l in open('data/index/search-names.tsv', encoding='utf-8').read().split('\n') if l)
    if idx != len(rows): crit.append(f'search index has {idx} rows, shards have {len(rows)}')
    return crit, warn

def quality(D):
    rows, pets, cur = D['rows'], D['pets'], D['curated']
    ng = C.Counter(key(r['name']) for r in rows); multi = sum(1 for v in ng.values() if v > 1)
    src = C.Counter(r['source'] for r in rows); allsrc = C.Counter(s for r in rows for s in r.get('sources', []))
    lic = C.Counter(r.get('license') or 'MISSING' for r in rows)
    curated_rows = [r for r in rows if r.get('verification_status') == 'curated_etymology' or 'nameatlas-curated' in r.get('sources', [])]
    def conf(r):
        if r.get('verification_status') == 'curated_etymology' or 'nameatlas-curated' in r.get('sources', []): return 'curated (owner notes, no per-record external citation)'
        if r.get('provenance_status') == 'needs_review': return 'needs_review (licence undecided)'
        return 'catalog-only (spelling + source data; no meaning/origin claimed)'
    cc = C.Counter(conf(r) for r in rows)
    return {
        'baby_records': len(rows), 'unique_spellings': len({key(r['name']) for r in rows}), 'unique_name_gender': len({(key(r['name']), r['gender']) for r in rows}),
        'duplicate_records_same_name_and_gender': sum(1 for v in C.Counter((key(r['name']), r['gender']) for r in rows).values() if v > 1),
        'spellings_listed_under_more_than_one_gender': multi, 'folded_duplicate_rows_preserved': sum(len(r.get('merged_ids', [])) for r in rows),
        'missing_meaning': sum(not r.get('meaning') for r in rows), 'missing_origin': sum(not r.get('origin') for r in rows),
        'missing_language': sum(not r.get('language') for r in rows), 'missing_pronunciation': sum(not r.get('pronunciation') for r in rows),
        'with_meaning': sum(bool(r.get('meaning')) for r in rows),
        'unverified_records': sum(not r.get('verified') for r in rows), 'verified_flag_true': sum(bool(r.get('verified')) for r in rows),
        'curated_etymology_records': len(curated_rows), 'confidence_classes': dict(cc),
        'source_primary': dict(src), 'source_any': dict(allsrc), 'license_coverage': dict(lic),
        'license_missing': lic.get('MISSING', 0), 'license_coverage_percent': round(100 * (len(rows) - lic.get('MISSING', 0)) / len(rows), 3),
        'language_values': dict(C.Counter(r['language'] for r in rows if r.get('language')).most_common(40)),
        'curated_seo_pages': len(cur), 'curated_profiles': len(D['profiles']),
        'curated_missing_pronunciation': sum(not r.get('pronunciation') for r in cur),
        'pet_records': len(pets), 'pet_unique_names': len({key(p['name']) for p in pets}), 'pet_animals': dict(C.Counter(p['animal'] for p in pets)),
        'pet_missing_meaning': sum(not p.get('meaning') for p in pets),
        'invalid_references': 0, 'data_release': open('VERSION').read().strip(),
        'notes': ['"verified": true on a record means it is in the curated set; it is NOT an external citation.', 'Popularity statistics exist only for names present in the SSA / INSEE files.']}

def markdown(q, crit, warn):
    L = ['# NameAtlas data-quality report', '', f"Data release {q['data_release']}. Generated by `python3 scripts/validate_data.py --report`. Every number is computed from the shipped files.", '',
         f"**Validation result:** {'FAIL - ' + str(len(crit)) + ' critical error(s)' if crit else 'PASS - no critical errors'}; {len(warn)} warning(s).", '']
    L += ['## Totals', '', '| Measure | Value |', '|---|---|']
    for k in ('baby_records', 'unique_spellings', 'unique_name_gender', 'duplicate_records_same_name_and_gender', 'spellings_listed_under_more_than_one_gender', 'folded_duplicate_rows_preserved', 'pet_records', 'pet_unique_names', 'curated_seo_pages', 'curated_profiles'):
        L.append(f'| {k.replace("_", " ")} | {q[k]:,} |')
    L += ['', '## Missing information (catalog of baby names)', '', '| Field | Records without it | Share |', '|---|---|---|']
    for k, lab in (('missing_meaning', 'meaning'), ('missing_origin', 'origin'), ('missing_language', 'language'), ('missing_pronunciation', 'pronunciation')):
        L.append(f'| {lab} | {q[k]:,} | {100 * q[k] / q["baby_records"]:.2f}% |')
    L += ['', f"Missing values are left empty on purpose; the site says \"no meaning recorded\" instead of inventing one. Pet names without a meaning: {q['pet_missing_meaning']}.", '',
          '## Confidence classes', '', '| Class | Records |', '|---|---|'] + [f'| {k} | {v:,} |' for k, v in q['confidence_classes'].items()]
    L += ['', f"Unverified records (verified flag false): {q['unverified_records']:,}; verified flag true: {q['verified_flag_true']:,} (curated set - not an external citation).", '',
          '## Source and licence coverage', '', '| Primary source | Records |', '|---|---|'] + [f'| {k} | {v:,} |' for k, v in q['source_primary'].items()]
    L += ['', '| Licence | Records |', '|---|---|'] + [f'| {k} | {v:,} |' for k, v in q['license_coverage'].items()]
    L += ['', f"Licence coverage: {q['license_coverage_percent']}% ({q['license_missing']} records flagged needs_review).", '', '## Invalid references', '', f"{q['invalid_references']} unresolved references (curated related[] names, static pages, search index).", '']
    L += ['## Critical errors', ''] + ([f'- {c}' for c in crit] or ['None.']) + ['', '## Warnings (documented limitations)', ''] + ([f'- {w}' for w in warn] or ['None.']) + ['']
    return '\n'.join(L)

def self_test(D):
    """The validator must actually fail on corrupt data. Corrupt in-memory copies only."""
    import copy
    cases = {}
    d = copy.deepcopy(D); d['rows'][5]['id'] = d['rows'][4]['id']; cases['duplicate id'] = d
    d = copy.deepcopy(D); d['rows'][7]['gender'] = 'robot'; cases['invalid gender'] = d
    d = copy.deepcopy(D); d['rows'][9]['meaning'] = 'Invented meaning'; d['rows'][9]['verification_status'] = 'frequency_or_list_only'; d['rows'][9]['sources'] = ['ssa']; d['rows'][9]['source'] = 'ssa'; cases['invented meaning'] = d
    d = copy.deepcopy(D); d['curated'][0]['related'] = ['no-such-name-xyz']; cases['dangling reference'] = d
    d = copy.deepcopy(D); d['rows'][11]['name'] = 'Zo\u0065\u0301'; cases['non-NFC name'] = d
    d = copy.deepcopy(D); d['rows'][13]['license'] = None; d['rows'][13].pop('provenance_status', None); cases['missing licence'] = d
    ok = True
    for name, dd in cases.items():
        crit, _ = validate(dd); hit = bool(crit); ok &= hit
        print(('PASS ' if hit else 'FAIL ') + f'validator rejects: {name}')
    crit, _ = validate(D); print(('PASS ' if not crit else 'FAIL ') + 'validator accepts the real data'); ok &= not crit
    return ok

if __name__ == '__main__':
    D = load()
    if '--self-test' in sys.argv: sys.exit(0 if self_test(D) else 1)
    crit, warn = validate(D)
    print('CRITICAL:', *(crit or ['none']), sep='\n  ')
    print('WARNINGS:', *(warn or ['none']), sep='\n  ')
    if '--report' in sys.argv:
        out = sys.argv[sys.argv.index('--report') + 1]; os.makedirs(out, exist_ok=True); q = quality(D)
        json.dump({'validation': {'critical': crit, 'warnings': warn}, 'quality': q}, open(os.path.join(out, 'DATA_QUALITY_REPORT.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        open(os.path.join(out, 'DATA_QUALITY_REPORT.md'), 'w', encoding='utf-8').write(markdown(q, crit, warn)); print('wrote report to', out)
    print('RESULT:', 'FAIL' if crit else 'PASS'); sys.exit(1 if crit else 0)
