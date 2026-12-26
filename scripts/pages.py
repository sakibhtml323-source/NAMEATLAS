#!/usr/bin/env python3
"""Idempotent: make sure every pet record has its own correct page (scripts/pet_pages.py), then add a WebPage JSON-LD block to pages that have none.
(v2.0.1: the old copy-the-apollo-dog-page stub creation was removed; pet pages now come from templates/pet-record.html.)"""
import json, re, glob, html, subprocess, sys
subprocess.check_call([sys.executable, 'scripts/pet_pages.py'])
ld = 0
for p in glob.glob('**/*.html', recursive=True):
    h = open(p, encoding='utf-8').read()
    if p in ('404.html', 'offline.html') or 'noindex' in h or 'application/ld+json' in h: continue
    c = re.search(r'rel="canonical" href="([^"]*)', h); t = re.search(r'<title>(.*?)</title>', h)
    if c and t:
        j = json.dumps({"@context": "https://schema.org", "@type": "WebPage", "name": html.unescape(t[1]), "url": c[1]}, ensure_ascii=False).replace('<', '\\u003c')
        open(p, 'w', encoding='utf-8', newline='\n').write(h.replace('</head>', f'<script type="application/ld+json">{j}</script></head>')); ld += 1
print('jsonld', ld)
