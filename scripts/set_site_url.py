#!/usr/bin/env python3
"""Usage: python3 scripts/set_site_url.py https://USER.github.io/REPO/ [--dry-run]

Rewrites the public site URL (canonical, og:*, JSON-LD, sitemaps, robots.txt, llms.txt, security.txt, 404 base path) and refreshes the
CSP hash of 404.html. Touches ONLY the allow-listed site files below - never data/, tests/, scripts/, docs or reports.
GitHub Pages project URLs are CASE-SENSITIVE: use the repository name exactly as GitHub shows it (e.g. /NAMEATLAS/)."""
import sys, re, glob, subprocess, urllib.parse as U

ROOT_FILES = ['index.html', '404.html', 'offline.html', 'robots.txt', 'llms.txt', 'llms-full.txt', 'manifest.webmanifest', '.well-known/security.txt']
PAGE_DIRS = ['pages', 'name', 'pet-name', 'origins', 'meanings', 'letters', 'seo', 'pet-seo']

def targets():
    t = [f for f in ROOT_FILES]
    t += sorted(glob.glob('sitemap*.xml'))
    for d in PAGE_DIRS: t += sorted(glob.glob(d + '/**/*.html', recursive=True))
    return t

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1 or not re.fullmatch(r'https://[A-Za-z0-9.-]+(/[A-Za-z0-9._-]+)*/?', args[0]):
        sys.exit(__doc__)
    new = args[0].rstrip('/') + '/'; dry = '--dry-run' in sys.argv
    old = re.search(r'rel="canonical" href="([^"]*)', open('index.html', encoding='utf-8').read())[1]
    rx = re.compile(re.escape(old.rstrip('/')) + r'(?=/|"|\s|<|$)', re.I)   # also catches wrong-case spellings of the old URL
    changed = 0
    for p in targets():
        try: s = open(p, encoding='utf-8').read()
        except FileNotFoundError: continue
        t = rx.sub(new.rstrip('/'), s)
        if p == '404.html': t = re.sub(r"var p='[^']*'", lambda m: "var p='" + U.urlparse(new).path + "'", t)
        if t != s:
            changed += 1
            if not dry: open(p, 'w', encoding='utf-8').write(t)
    print(('would change' if dry else 'changed'), changed, 'files:', old, '->', new)
    if not dry:
        subprocess.check_call([sys.executable, 'scripts/csp_hashes.py'])
        exact = re.compile(re.escape(old.rstrip('/')) + r'(?=/|"|\s|<|$)')   # case-sensitive: the new URL may differ from the old one only by case
        left = [p for p in targets() if exact.search(open(p, encoding='utf-8').read())] if old != new else []
        print('files still containing the old URL:', left or 'none')
        return 1 if left else 0

if __name__ == '__main__': sys.exit(main() or 0)
