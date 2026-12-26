"""Serve a staged copy at :8794/NAMEATLAS/ first. Checks every sitemap URL answers and the home page reloads offline."""
import glob, json, re, sys, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright
root, B, L = sys.argv[1], 'https://sakibhtml323-source.github.io/NAMEATLAS/', 'http://127.0.0.1:8794/NAMEATLAS/'
U = [u for f in glob.glob(root + '/sitemap-*.xml') for u in re.findall(r'<loc>(.*?)</loc>', open(f).read())]
bad = 0
for u in U:
    try: urllib.request.urlopen(L + urllib.parse.quote(urllib.parse.unquote(u[len(B):])), timeout=10)
    except Exception: bad += 1
out = {'sitemap_urls': len(U), 'non_200': bad}
with sync_playwright() as p:
    g = p.chromium.launch().new_page(); e = []; g.on('pageerror', lambda x: e.append(str(x)))
    g.goto(L); g.wait_for_timeout(6000); g.reload(); g.wait_for_timeout(1500)
    out['sw_controls_page'] = g.evaluate('!!navigator.serviceWorker.controller')
    g.context.set_offline(True)
    try: g.reload(timeout=15000); out['offline_title'] = g.title()
    except Exception as x: out['offline_title'] = 'FAILED ' + str(x)[:80]
    out['page_errors'] = e
json.dump(out, open('reports/staging_checks.json', 'w'), indent=1)
print(out)
