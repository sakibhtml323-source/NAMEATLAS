#!/usr/bin/env python3
"""Idempotent: every page loads its fonts from the site itself (fonts/, @font-face at the top of css/styles.css) and never from a third-party server.

  python3 scripts/selfhost_fonts.py           rewrite pages
  python3 scripts/selfhost_fonts.py --check   exit 1 if any page still references a third-party font host or lacks the Inter preload

What it does to each HTML page:
  1. removes the fonts.googleapis.com / fonts.gstatic.com <link> tags (preconnect + stylesheet);
  2. adds one <link rel="preload" as="font"> for the body font (Inter, latin subset) next to the page's own stylesheet link, with the path
     taken from that stylesheet's href, so it is correct at every folder depth and under the GitHub Pages project path.
Run from the project root. The CSP (style-src / font-src) is kept in step by scripts/csp_hashes.py."""
import re, sys, glob
GFONT = re.compile(r'[ \t]*<link\b[^>]*\bhref="https://fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>[ \t]*\n?')
CSS = re.compile(r'(<link rel="stylesheet" href="((?:\.\./)*|)css/styles\.css">)')
PRELOAD_FILE = 'fonts/inter-latin-wght-normal.woff2'
def fix(h):
    h = GFONT.sub('', h)
    m = CSS.search(h)
    if m and PRELOAD_FILE not in h:
        tag = f'<link rel="preload" href="{m.group(2)}{PRELOAD_FILE}" as="font" type="font/woff2" crossorigin>'
        h = h[:m.end()] + '\n  ' + tag + h[m.end():]
    return h
def main(check):
    changed = []
    for p in sorted(glob.glob('**/*.html', recursive=True)):
        s = open(p, encoding='utf-8').read(); t = fix(s)
        if t != s:
            changed.append(p)
            if not check: open(p, 'w', encoding='utf-8').write(t)
    print(('would change' if check else 'changed'), len(changed), 'page(s)', changed[:4], '...' if len(changed) > 4 else '')
    return 1 if (check and changed) else 0
if __name__ == '__main__': sys.exit(main('--check' in sys.argv))
