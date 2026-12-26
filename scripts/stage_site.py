#!/usr/bin/env python3
"""Stage the lean site that GitHub Pages should publish (code review S-04): everything a visitor can fetch, nothing else.

  python3 scripts/stage_site.py [--out DIR]     copy the runtime files to DIR (default _site), then verify the copy
  python3 scripts/stage_site.py --verify DIR    only verify an existing staged folder

Left out: tests, reports, scripts, templates, deploy notes, workflows, the Markdown documents, the raw per-year source statistics
(data/statistics/ssa and data/statistics/insee, about 50 MB, never fetched by a page).
They stay in the repository; the published site is smaller. Verification: every local file that a page, the stylesheet, the service worker or the script
names must exist in the staged copy, and the three dynamic data folders must be non-empty. Exit 1 on any missing file."""
import os, re, sys, shutil, glob, json
EXCLUDE_TOP = {'tests', 'reports', 'scripts', 'templates', 'deploy', '.github', 'node_modules', 'dist', '_site', '.git', '__pycache__',
               'SHA256SUMS.txt', 'RELEASE_MANIFEST.json', 'TEST_RESULTS.json', 'VERSION', '.gitattributes', '.gitignore',
               'FINAL-TEST-REPORT.json', 'FINAL_RELEASE_MANIFEST.json', 'CHANGED_FILES.txt'}
EXCLUDE_PATHS = {'data/statistics/ssa', 'data/statistics/insee',
                 # build records that no page or script fetches
                 'data/index/letters', 'data/index/origins', 'data/index/meta.json', 'data/statistics/id-changes.json',
                 'data/statistics/duplicate-resolution.json', 'data/statistics/manifest.json'}
def keep(rel):
    top = rel.split('/')[0]
    if top in EXCLUDE_TOP or (top.endswith('.md') and '/' not in rel) or rel in EXCLUDE_PATHS or any(rel.startswith(x + '/') for x in EXCLUDE_PATHS) or rel.endswith('.pyc'): return False
    return True
def stage(out):
    if os.path.exists(out): shutil.rmtree(out)
    n = size = 0
    for root, dirs, files in os.walk('.'):
        rel_root = os.path.relpath(root, '.').replace('\\', '/'); rel_root = '' if rel_root == '.' else rel_root
        dirs[:] = [d for d in dirs if keep((rel_root + '/' + d).lstrip('/'))]
        for f in files:
            rel = (rel_root + '/' + f).lstrip('/')
            if not keep(rel): continue
            dst = os.path.join(out, rel); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(os.path.join(root, f), dst); n += 1; size += os.path.getsize(dst)
    return n, size
REF_HTML = re.compile(r'(?:href|src)="([^"#?]+)')
def local(ref, base_dir, out):
    if re.match(r'^(?:[a-z][a-z0-9+.-]*:|//|mailto:|tel:|data:)', ref, re.I): return None
    p = os.path.normpath(os.path.join(out, ref.lstrip('/')) if ref.startswith('/') else os.path.join(base_dir, ref))
    return p
def verify(out):
    missing = []; seen = 0
    for p in glob.glob(os.path.join(out, '**', '*.html'), recursive=True):
        h = open(p, encoding='utf-8').read(); d = os.path.dirname(p)
        for ref in REF_HTML.findall(h):
            if '${' in ref or '{{' in ref: continue            # a template literal inside an inline script, not a file name
            t = local(ref, d, out)
            if t is None: continue
            seen += 1
            if not (os.path.exists(t) or os.path.exists(os.path.join(t, 'index.html'))): missing.append((os.path.relpath(p, out), ref))
    css = open(os.path.join(out, 'css/styles.css'), encoding='utf-8').read()
    for u in re.findall(r'url\(([^)]+)\)', css):
        u = u.strip('\'"')
        t = local(u, os.path.join(out, 'css'), out)
        if t and not u.startswith('data:') and not os.path.exists(t): missing.append(('css/styles.css', u))
    for f in ['sw.js', 'js/core.js'] + [os.path.relpath(x, out).replace(os.sep, '/') for x in glob.glob(os.path.join(out, 'pages', '*.html'))]:
        s = open(os.path.join(out, f), encoding='utf-8').read()
        refs = set(re.findall(r"""['"]\.?/?((?:data|css|js|fonts|icons)/[A-Za-z0-9_./-]+\.(?:json|tsv|css|js|woff2|png|svg))['"]""", s)) | set(re.findall(r"""['"]\./([A-Za-z0-9_.-]+\.(?:html|json|webmanifest))['"]""", s))
        for r in refs:
            seen += 1
            if not os.path.exists(os.path.join(out, r)): missing.append((f, r))
    for d in ('data/shards', 'data/index/seg', 'data/pets', 'data/statistics', 'fonts', 'icons'):
        if not glob.glob(os.path.join(out, d, '*')): missing.append(('(folder)', d))
    man = json.load(open(os.path.join(out, 'manifest.webmanifest'), encoding='utf-8'))
    for i in man['icons']: seen += 1; os.path.exists(os.path.join(out, i['src'])) or missing.append(('manifest', i['src']))
    return seen, missing
def main():
    a = sys.argv[1:]
    if '--verify' in a: out = a[a.index('--verify') + 1]; n = size = None
    else:
        out = a[a.index('--out') + 1] if '--out' in a else '_site'; n, size = stage(out)
    seen, missing = verify(out)
    if n is not None:
        full = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk('.') for f in fs if not r.startswith(('./' + out.strip('./'), './.git')))
        print(f'staged {n} files, {size/1048576:.1f} MB (the repository folder is {full/1048576:.1f} MB); {seen} references checked')
    print('MISSING: ' + ', '.join(f'{a}->{b}' for a, b in missing[:8]) if missing else 'all referenced files are present in the staged site')
    return 1 if missing else 0
if __name__ == '__main__': sys.exit(main())
