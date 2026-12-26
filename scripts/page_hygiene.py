#!/usr/bin/env python3
"""Idempotent page hygiene for every shipped page (run from the project root):
  1. Heading order: a heading that skips a level (h1 -> h3) becomes the next level (h2) and keeps its look through a .hN-style class.
  2. Header icon links (favorites / compare): accessible name + aria-hidden symbol.
  3. Open Graph: og:title / og:description / og:type are added to indexable pages that lack them (copied from <title> and meta description).
Usage: python3 scripts/page_hygiene.py [--check]"""
import re, glob, sys
HEAD = re.compile(r'<(h[1-6])(\s[^>]*)?>(.*?)</\1>', re.S)
def mask(h): return re.sub(r'(<script\b[^>]*>)(.*?)(</script>)', lambda m: m[1] + ' ' * len(m[2]) + m[3], h, flags=re.S)
def fix_headings(h):
    for _ in range(12):
        ms = list(HEAD.finditer(mask(h))); prev = 0
        for m in ms:
            lv = int(m[1][1])
            if prev and lv - prev > 1:
                new = f'h{prev + 1}'; attrs = m[2] or ''
                attrs = re.sub(r'class="([^"]*)"', lambda c: f'class="{c[1]} h{lv}-style"', attrs) if 'class="' in attrs else attrs + f' class="h{lv}-style"'
                h = h[:m.start()] + f'<{new}{attrs}>' + h[m.start(3):m.end(3)] + f'</{new}>' + h[m.end():]
                break
            prev = lv
        else: return h
    return h
def fix_og(h):
    if 'noindex' in h or '<title>' not in h: return h
    t = re.search(r'<title>(.*?)</title>', h, re.S); d = re.search(r'<meta name="description" content="([^"]*)"', h)
    add = ''
    if 'property="og:title"' not in h: add += f'<meta property="og:title" content="{t[1].strip()}">'
    if d and 'property="og:description"' not in h: add += f'<meta property="og:description" content="{d[1]}">'
    if 'property="og:type"' not in h: add += '<meta property="og:type" content="website">'
    return h.replace('</head>', add + '</head>', 1) if add else h
ICON = re.compile(r'<a href="([^"]*?(favorites|compare)\.html)" class="btn-icon"[^>]*>.*?(?=<span class="badge")', re.S)
def fix_icons(h):
    # Name comes from visible-in-DOM content ("Favorites" + the count badge): the symbol is drawn by CSS and the word is visually hidden, so label == content (WCAG 2.5.3)
    def f(m):
        fav = m[2] == 'favorites'
        return (f'<a href="{m[1]}" class="btn-icon" title="{"Favorites" if fav else "Compare names"}">'
                f'<span class="{"icon-fav" if fav else "icon-cmp"}" aria-hidden="true"></span><span class="sr-only">{"Favorites" if fav else "Compare"}</span>')
    return ICON.sub(f, h)
changed = []
for p in sorted(glob.glob('**/*.html', recursive=True)):
    s = open(p, encoding='utf-8').read(); t = fix_icons(fix_og(fix_headings(s)))
    if t != s:
        changed.append(p)
        if '--check' not in sys.argv: open(p, 'w', encoding='utf-8').write(t)
print(('would change' if '--check' in sys.argv else 'changed'), len(changed), 'page(s)', changed[:5], '...' if len(changed) > 5 else '')
sys.exit(1 if (changed and '--check' in sys.argv) else 0)
