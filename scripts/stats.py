#!/usr/bin/env python3
"""The ONE authoritative statistics generator.

Every dataset figure is computed here from the real source files (shards, pets, statistics, pages). Nothing else may hard-code a changing total.
  python3 scripts/stats.py --write   regenerate catalog-stats / meta / dashboard / statistics manifest / RELEASE_MANIFEST and every documented figure
  python3 scripts/stats.py --check   recompute and fail (exit 1) if any generated file or documented figure disagrees
Run from the project root."""
import json, glob, re, os, sys, unicodedata as u, collections as C

rd = lambda p: json.load(open(p, encoding='utf-8'))
def wr(p, d): open(p, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
def key(s): return ' '.join(u.normalize('NFC', s).replace('’', "'").replace('‐', '-').casefold().split())
fmt = lambda n: f'{n:,}'

def compute():
    man = rd('data/shards/baby/manifest.json'); rows = []
    for L, info in sorted(man['letters'].items()):
        for f in (info.get('parts') or [info['file']]): rows += rd(f)
    pets = [r for a in ('dogs', 'cats', 'birds', 'other') for r in rd(f'data/pets/{a}.json')]
    P = C.defaultdict(set)
    for r in pets: P[key(r['name'])].add(r['animal'])
    obs = {s: sum(len(rd(f)['rows']) for f in glob.glob(f'data/statistics/{s}/*.json')) for s in ('ssa', 'insee')}
    years = sorted(int(os.path.basename(f)[:-5]) for f in glob.glob('data/statistics/ssa/*.json'))
    locs = sum(len(re.findall('<loc>', open(f, encoding='utf-8').read())) for f in glob.glob('sitemap-*.xml'))
    S = {'baby_rows': len(rows), 'unique_spellings': len({key(r['name']) for r in rows}),
         'name_gender': len({(key(r['name']), r.get('gender')) for r in rows}), 'gender': dict(C.Counter(r.get('gender') for r in rows)),
         'with_meaning': sum(bool(r.get('meaning')) for r in rows), 'with_origin': sum(bool(r.get('origin')) for r in rows),
         'missing_license': sorted(r['id'] for r in rows if not r.get('license')),
         'pet_records': len(pets), 'pet_names': len(P), 'multi_animal_names': sum(len(a) > 1 for a in P.values()),
         'pet_animal_types': len({r['animal'] for r in pets}),
         'pet_pages_updated': sum('data-animals' in open(p, encoding='utf-8').read() for p in glob.glob('pet-name/*/index.html')),
         'curated_profiles': len(rd('data/baby/names.json')), 'curated_seo_pages': len(rd('data/baby/names-curated.json')),
         'search_index_rows': sum(1 for l in open('data/index/search-names.tsv', encoding='utf-8').read().split('\n') if l),
         'ssa_observations': obs['ssa'], 'insee_observations': obs['insee'], 'observations': obs['ssa'] + obs['insee'],
         'ssa_year_range': [years[0], years[-1]], 'histories_precomputed': len(rd('data/statistics/history-index.json')),
         'html_pages': len(glob.glob('**/*.html', recursive=True)), 'sitemap_urls': locs}
    S['total_structured'] = S['unique_spellings'] + S['pet_records'] + S['observations']
    S['years_of_history'] = S['ssa_year_range'][1] - S['ssa_year_range'][0] + 1
    return S

# Documented figures: (file, regex with {N} standing for the number, value-key, formatter)
def docs(S):
    f = fmt
    return [
     ('index.html', r'<strong>{N}</strong><span>Given names', S['unique_spellings'], f),
     ('index.html', r'Search {N}\+ given names', S['unique_spellings'] // 1000 * 1000, f),
     ('index.html', r'given names and {N} pet names', S['pet_names'], f),
     ('index.html', r'<strong>{N}M</strong><span>Birth-record observations', round(S['observations'] / 1e6, 1), str),
     ('index.html', r'<strong>{N}\+</strong><span>Years of history', S['years_of_history'] // 10 * 10, str),
     ('llms.txt', r'{N} given-name spellings', S['unique_spellings'], f),
     ('llms.txt', r'spellings and {N} pet-name entries', S['pet_records'], f),
     ('llms.txt', r'entries \({N} unique names\)', S['pet_names'], f),
     ('llms.txt', r'{N} baby records carry curated meanings', S['with_meaning'], f),
     ('README.md', r'\| Baby names \(searchable catalog, unique spellings\) \| {N} \|', S['unique_spellings'], f),
     ('README.md', r'\| Baby name rows \(name \+ gender\) \| {N} \|', S['baby_rows'], f),
     ('README.md', r'\| Baby names \(curated profiles, `data/baby/names.json`\) \| {N} \|', S['curated_profiles'], f),
     ('README.md', r'\| Pet-name entries \| {N} \|', S['pet_records'], f),
     ('README.md', r'\| Unique pet names \| {N} \|', S['pet_names'], f),
     ('README.md', r'\| HTML pages \| {N} \|', S['html_pages'], f),
     ('README.md', r'\| Sitemap URLs \| {N} \|', S['sitemap_urls'], f),
     ('DATABASE_ARCHITECTURE.md', r'Count: \*\*{N}\*\* unique human spellings', S['unique_spellings'], f),
     ('DATABASE_ARCHITECTURE.md', r'Count: \*\*{N}\*\* pet-name entries', S['pet_records'], f),
     ('DATABASE_ARCHITECTURE.md', r'Count: \*\*{N}\*\* year-sex-name rows', S['observations'], f),
     ('DATA_SOURCES.md', r'\*\*Human names:\*\* {N} unique spellings', S['unique_spellings'], f),
     ('DATA_SOURCES.md', r'\*\*Pet names:\*\* {N} entries', S['pet_records'], f),
    ]

def apply(S, write):
    bad = []
    # generated JSON files
    gen = {}
    cs = {k: S[k] for k in ('baby_rows', 'unique_spellings', 'name_gender', 'gender', 'with_meaning', 'with_origin', 'missing_license', 'pet_records',
                            'pet_names', 'multi_animal_names', 'pet_animal_types', 'pet_pages_updated', 'curated_profiles', 'curated_seo_pages', 'search_index_rows')}
    gen['data/statistics/catalog-stats.json'] = cs
    m = rd('data/index/meta.json')
    m.update(unique_human_spellings=S['unique_spellings'], pet_records=S['pet_records'], statistical_observation_records=S['observations'],
             total_structured_records=S['total_structured'], gap_to_target=m['target'] - S['total_structured'], target_achieved=S['total_structured'] >= m['target'],
             honest_note=f"{fmt(S['unique_spellings'])} unique spellings + {S['pet_records']} pet records + {fmt(S['observations'])} observations.")
    gen['data/index/meta.json'] = m
    d = rd('data/statistics/dashboard.json')
    d.update(unique_human_spellings=S['unique_spellings'], pet_records=S['pet_records'], ssa_observations=S['ssa_observations'], insee_observations=S['insee_observations'],
             total_structured=S['total_structured'], ssa_year_range=S['ssa_year_range'], histories_precomputed=S['histories_precomputed'])
    gen['data/statistics/dashboard.json'] = d
    sm = rd('data/statistics/manifest.json')
    sm['metrics'].update(unique_human_name_spellings_catalog=S['unique_spellings'], pet_name_records=S['pet_records'], ssa_observation_rows=S['ssa_observations'],
                         insee_observation_rows=S['insee_observations'], total_statistical_observation_records=S['observations'],
                         total_catalog_plus_pets=S['unique_spellings'] + S['pet_records'], total_structured_records_stored=S['total_structured'])
    gen['data/statistics/manifest.json'] = sm
    rm = rd('RELEASE_MANIFEST.json')
    rm['stats'] = {k: S[k] for k in ('baby_rows', 'unique_spellings', 'name_gender', 'gender', 'with_meaning', 'with_origin', 'pet_records', 'pet_names', 'multi_animal_names', 'pet_pages_updated')}
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import checksums as C   # file counts come from the single definition of which files ship
    n = len(C.files())
    counts = {'files': n, 'checksum_entries': n, 'archive_entries': n + 1}
    rm.update(counts)
    gen['RELEASE_MANIFEST.json'] = rm
    fm = rd('FINAL_RELEASE_MANIFEST.json'); fm.update(counts); gen['FINAL_RELEASE_MANIFEST.json'] = fm
    for p, new in gen.items():
        old = rd(p)
        if old != new:
            bad.append(p)
            if write: wr(p, new)
    for fn, pat, val, fm in docs(S):
        s = open(fn, encoding='utf-8').read()
        rx = re.compile(pat.replace('{N}', r'([\d,\.]+)'))
        mt = rx.search(s)
        if not mt: bad.append(f'{fn}: pattern not found: {pat}'); continue
        if mt.group(1) != fm(val):
            bad.append(f'{fn}: says {mt.group(1)}, data says {fm(val)}  ({pat})')
            if write: open(fn, 'w', encoding='utf-8').write(s[:mt.start(1)] + fm(val) + s[mt.end(1):])
    return bad

if __name__ == '__main__':
    S = compute(); write = '--write' in sys.argv
    bad = apply(S, write)
    print({k: v for k, v in S.items() if k != 'missing_license'}, 'missing_license:', len(S['missing_license']))
    if bad: print(('UPDATED' if write else 'DISAGREE') + ':', *bad, sep='\n  ')
    else: print('all generated files and documented figures agree with the source data')
    sys.exit(1 if (bad and not write and '--check' in sys.argv) else 0)
