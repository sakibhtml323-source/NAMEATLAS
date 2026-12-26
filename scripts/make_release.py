#!/usr/bin/env python3
"""Builds the release archive deterministically (sorted entries, fixed timestamps, fixed permissions): the same files always give the same ZIP bytes.
  python3 scripts/make_release.py [--out DIR]     ->  NAMEATLAS-v<VERSION>-RELEASE.zip and .sha256
The project root is the archive root (no wrapper folder). Excludes .git, tests/out, caches and any release archive."""
import os, sys, zipfile, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import checksums as C   # noqa: E402  (re-uses the single definition of which files ship)
if __name__ == '__main__':
    v = open('VERSION').read().strip(); out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else '..'
    name = f'NAMEATLAS-v{v}-RELEASE.zip'; path = os.path.join(out, name); files = C.files() + ['SHA256SUMS.txt']
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(set(files)):
            zi = zipfile.ZipInfo(p.replace(os.sep, '/'), date_time=(2026, 12, 20, 0, 0, 0)); zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16
            z.writestr(zi, open(p, 'rb').read(), compresslevel=9)
    with zipfile.ZipFile(path) as z:   # accented names must carry the UTF-8 flag, or some extractors rename the folders
        bad = [i.filename for i in z.infolist() if not i.filename.isascii() and not i.flag_bits & 0x800]
    assert not bad, f'entries without UTF-8 flag: {bad}'
    h = hashlib.sha256(open(path, 'rb').read()).hexdigest(); open(os.path.join(out, name[:-4] + '.sha256'), 'w').write(f'{h}  {name}\n')
    print(name, os.path.getsize(path), 'bytes', 'sha256', h, '|', len(set(files)), 'files')
