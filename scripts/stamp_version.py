#!/usr/bin/env python3
"""Single source of truth for the release version: the VERSION file. Stamps it into sw.js (cache names) and RELEASE_MANIFEST.json.
  python3 scripts/stamp_version.py          write
  python3 scripts/stamp_version.py --check  exit 1 if anything is out of step"""
import re, sys, json
v = open('VERSION').read().strip()
assert re.fullmatch(r'\d+\.\d+\.\d+', v), 'VERSION must look like 1.3.3'
sw = open('sw.js', encoding='utf-8').read()
new = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{v}';", sw, count=1)
rm = json.load(open('RELEASE_MANIFEST.json', encoding='utf-8'))
ok = (new == sw) and rm.get('version') == v and rm.get('release') == v
if '--check' in sys.argv:
    print('version', v, 'consistent' if ok else 'OUT OF STEP (run scripts/stamp_version.py)'); sys.exit(0 if ok else 1)
open('sw.js', 'w', encoding='utf-8').write(new)
rm['version'] = v; rm['release'] = v
open('RELEASE_MANIFEST.json', 'w', encoding='utf-8').write(json.dumps(rm, ensure_ascii=False, separators=(',', ':')))
print('stamped', v)
