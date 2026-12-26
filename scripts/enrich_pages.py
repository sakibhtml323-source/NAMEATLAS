#!/usr/bin/env python3
"""Adds data-derived sections to curated name pages. Idempotent. States only what the shipped data records."""
import json, os, re, html
e = html.escape
rows = json.load(open('data/baby/names.json', encoding='utf-8'))
by_name = {}
for r in rows: by_name.setdefault(r['name'].lower(), []).append(r)
hist = {h['name'].lower(): h for h in json.load(open('data/statistics/history-index.json'))}
pages = set(os.listdir('name'))
done = 0
for slug in sorted(pages):
    p = f'name/{slug}/index.html'
    if not os.path.exists(p): continue
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'<!--enrich-->.*?<!--/enrich-->', '', s, flags=re.S)
    m = re.search(r'<h1 class="detail-name">(.*?)</h1>', s)
    name = html.unescape(m.group(1)); out = []
    h = hist.get(name.lower())
    if h and os.path.exists(h['file']):
        series = json.load(open(h['file'], encoding='utf-8'))
        out.append(f'<h2>{e(name)} in United States records</h2><p>US Social Security data records {h["total"]:,} births under the spelling {e(name)} between 1880 and 2023. The busiest year was {h["peak_year"]}. These counts describe the United States only and say nothing about how common the name is elsewhere. Very rare uses (fewer than five in a year) are not published by the source.</p>')
    near = sorted(x for x in pages if x[:1] == slug[:1] and x != slug)
    i = sum(x < slug for x in near)
    pick = near[max(0, i-4):i+4]
    if pick:
        links = ', '.join(f'<a href="../{x}/">{e(x.replace("-", " ").title())}</a>' for x in pick)
        out.append(f'<h2>Names listed near {e(name)}</h2><p>Alphabetical neighbours among our curated profiles: {links}.</p>')
    n = len(name)
    out.append(f'<h2>Checking {e(name)} before you choose it</h2><p>Say {e(name)} aloud with your surname and any middle name, and listen for run-together sounds. Write the initials out in order to spot unwanted abbreviations. At {n} letters, try it on the forms, email addresses and name tags your child will use. Ask a relative or friend who speaks each family language how the name sounds to them. Meanings and origins are often disputed, so confirm anything important with a dictionary of names or a native speaker before relying on it.</p>')
    block = '<!--enrich--><section class="section"><div class="container u-1d34c09">' + ''.join(out) + '</div></section><!--/enrich-->'
    k = s.find('<section class="section" data-na="faq">')
    if k < 0: k = s.find('</main>')
    open(p, 'w', encoding='utf-8').write(s[:k] + block + s[k:]); done += 1
print('enriched', done)
