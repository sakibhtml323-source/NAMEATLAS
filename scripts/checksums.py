#!/usr/bin/env python3
"""SHA256SUMS.txt for every shipped file.  python3 scripts/checksums.py [--check]   (run from the project root, after everything else)
Excluded: .git/, tests/out/ (generated), caches, release archives and SHA256SUMS.txt itself."""
import os, sys, hashlib
SKIP_DIRS = {'.git', '__pycache__', 'node_modules', 'out'}
def files():
    out = []
    for dp, dn, fn in os.walk('.'):
        rel = os.path.relpath(dp, '.')
        dn[:] = sorted(d for d in dn if d not in SKIP_DIRS or (d == 'out' and not rel.startswith('tests')))
        for f in sorted(fn):
            p = os.path.normpath(os.path.join(dp, f))
            if p == 'SHA256SUMS.txt' or (p.startswith('NAMEATLAS-') and p.endswith(('.zip', '.sha256'))): continue
            if p.replace(os.sep, '/') in ('TEST_RESULTS.json', 'reports/TEST_RESULTS.json'): continue   # written by tests/run_all.py, not part of the release
            out.append(p)
    return sorted(out)
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
def main():
    if '--check' in sys.argv:
        want = dict(l.split('  ', 1)[::-1] for l in open('SHA256SUMS.txt', encoding='utf-8').read().splitlines())
        have = files(); bad = [p for p in have if want.get(p) != sha(p)]; missing = [p for p in want if p not in set(have) and not os.path.exists(p)]
        extra = [p for p in have if p not in want]
        print('checksums:', 'OK' if not (bad or missing or extra) else f'MISMATCH changed={bad[:5]} missing={missing[:5]} unlisted={extra[:5]}', f'({len(have)} files)'); sys.exit(1 if (bad or missing or extra) else 0)
    fl = files(); open('SHA256SUMS.txt', 'w', encoding='utf-8').write(''.join(f'{sha(p)}  {p}\n' for p in fl)); print('wrote SHA256SUMS.txt for', len(fl), 'files')

if __name__ == '__main__': main()
