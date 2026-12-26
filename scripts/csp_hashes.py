#!/usr/bin/env python3
"""Keep every page's meta CSP script hashes equal to the page's real inline scripts.

  python3 scripts/csp_hashes.py --check   exit 1 and list pages whose CSP does not match
  python3 scripts/csp_hashes.py           rewrite the CSP of those pages

Inline <script> and <style> blocks must be hashed (the CSP forbids 'unsafe-inline' for both); JSON-LD blocks are data, not executed, and need no hash.
Run it after editing any inline script. Run from the project root."""
import re, sys, glob, base64, hashlib

INLINE = re.compile(r'<script(?![^>]*\bsrc=)(?![^>]*type="application/ld\+json")[^>]*>(.*?)</script>', re.S)
STYLEBLOCK = re.compile(r'<style[^>]*>(.*?)</style>', re.S)
FONTCSP = re.compile(r"(http-equiv=\"Content-Security-Policy\" content=\"[^\"]*?font-src )([^;\"]*)(;)")
STYLECSP = re.compile(r"(http-equiv=\"Content-Security-Policy\" content=\"[^\"]*?style-src )([^;\"]*)(;)")
CSP = re.compile(r"(http-equiv=\"Content-Security-Policy\" content=\"[^\"]*?script-src )([^;\"]*)(;)")

def want(html):
    hs = []
    for body in INLINE.findall(html):
        h = "'sha256-" + base64.b64encode(hashlib.sha256(body.encode('utf-8')).digest()).decode() + "'"
        if h not in hs: hs.append(h)
    return "'self'" + ''.join(' ' + h for h in hs)

def want_style(html):
    hs = []
    for body in STYLEBLOCK.findall(html):
        h = "'sha256-" + base64.b64encode(hashlib.sha256(body.encode('utf-8')).digest()).decode() + "'"
        if h not in hs: hs.append(h)
    return "'self'" + ''.join(' ' + h for h in hs)   # no 'unsafe-inline' and no third-party host: styles and fonts are self-hosted, <style> blocks are hashed

def main(check):
    bad = []
    for p in sorted(glob.glob('**/*.html', recursive=True)):
        s = open(p, encoding='utf-8').read()
        m = CSP.search(s)
        if not m: continue
        w = want(s); t = s
        if m.group(2).split() != w.split(): t = t[:m.start(2)] + w + t[m.end(2):]
        sm = STYLECSP.search(t); ws = want_style(t)
        if sm and sm.group(2).split() != ws.split(): t = t[:sm.start(2)] + ws + t[sm.end(2):]
        fm = FONTCSP.search(t)
        if fm and fm.group(2).split() != ["'self'"]: t = t[:fm.start(2)] + "'self'" + t[fm.end(2):]   # fonts come from fonts/ on this origin only
        if t != s:
            bad.append(p)
            if not check: open(p, 'w', encoding='utf-8').write(t)
    if bad:
        print(('MISMATCH' if check else 'REWRITTEN'), len(bad), 'page(s):', *bad[:12], '...' if len(bad) > 12 else '')
    else:
        print('CSP script hashes match inline scripts on every page')
    return 1 if (bad and check) else 0

if __name__ == '__main__':
    sys.exit(main('--check' in sys.argv))
