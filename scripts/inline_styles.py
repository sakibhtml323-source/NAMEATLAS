#!/usr/bin/env python3
"""Moves every static inline style="..." attribute into a generated utility class so the CSP can drop 'unsafe-inline' from style-src.

  python3 scripts/inline_styles.py          convert (idempotent) and regenerate the utility block at the end of css/styles.css
  python3 scripts/inline_styles.py --check  exit 1 if any style="..." attribute remains in a page or in js/core.js

Rules: the class name is a hash of the declaration list; declarations are !important (an inline style beat every normal rule, the class must too)
EXCEPT display, which stays overridable by element.style.display (the pages toggle badges/panels that way) and instead gets triple-class specificity.
Values that need run-time numbers (style="height:${h}px") are not converted; set them with element.style in script instead."""
import re, glob, hashlib, sys, os
TAG = re.compile(r'<[a-zA-Z][^<>]*>')
STYLE = re.compile(r'\sstyle="([^"<>$]*)"')
CLS = re.compile(r'\sclass="([^"]*)"')
S, E = '/* BEGIN generated utilities (scripts/inline_styles.py) */', '/* END generated utilities */'
rules = {}
def norm(v): return ';'.join(x.strip() for x in re.sub(r'\s+', ' ', v.strip()).split(';') if x.strip())
def cname(v): return 'u-' + hashlib.sha1(v.encode()).hexdigest()[:7]
def convert_tag(m):
    t = m.group(0); sm = STYLE.search(t)
    if not sm: return t
    v = norm(sm.group(1)); c = cname(v); rules[c] = v
    t = t[:sm.start()] + t[sm.end():]
    cm = CLS.search(t)
    if cm: return t[:cm.start()] + f' class="{cm.group(1)} {c}"' + t[cm.end():]
    mm = re.match(r'<[a-zA-Z][a-zA-Z0-9-]*', t); return t[:mm.end()] + f' class="{c}"' + t[mm.end():]
def css_for(c, v):
    decls = [d.split(':', 1) for d in v.split(';')]
    sel = f'.{c}.{c}.{c}'
    return f'{sel}{{' + ';'.join(f'{p.strip()}:{val.strip()}' + ('' if p.strip() == 'display' else ' !important') for p, val in decls) + '}'
def main(check):
    files = sorted(glob.glob('**/*.html', recursive=True)) + ['js/core.js']; left = []; changed = 0
    for p in files:
        s = open(p, encoding='utf-8').read(); t = TAG.sub(convert_tag, s) if not check else s
        if STYLE.search(t) or re.search(r'\sstyle="[^"]*\$\{', t): left.append(p)
        if not check and t != s: open(p, 'w', encoding='utf-8').write(t); changed += 1
    if check:
        print('inline style attributes remain in:', left[:8] if left else 'none'); return 1 if left else 0
    css = open('css/styles.css', encoding='utf-8').read()
    old = {}
    if S in css:
        for line in css[css.index(S):css.index(E)].splitlines(): 
            m = re.match(r'\.(u-[0-9a-f]{7})\.', line)
            if m: old[m[1]] = line
        after = css[css.index(E) + len(E):].lstrip('\n')       # v2.0.1: keep everything that follows the block (v2.0.0 silently deleted it)
        css = css[:css.index(S)].rstrip() + '\n'
    else: after = ''
    block = dict(old); block.update({c: css_for(c, v) for c, v in rules.items()})
    css += '\n' + S + '\n' + '\n'.join(block[c] for c in sorted(block)) + '\n' + E + '\n' + ('\n' + after if after else '')
    open('css/styles.css', 'w', encoding='utf-8').write(css)
    print(f'converted {changed} file(s); {len(block)} utility classes; remaining dynamic/unconverted style attributes in:', left or 'none'); return 0
sys.exit(main('--check' in sys.argv))
