#!/usr/bin/env python3
"""Adds data-derived lists to hub and pet pages, and notes to short guides. Idempotent."""
import json, glob, re, os, html
e = html.escape
rd = lambda p: json.load(open(p, encoding='utf-8'))
cur = rd('data/baby/names-curated.json')
pets = [r for f in sorted(glob.glob('data/pets/*.json')) if '/_' not in f and isinstance(rd(f), list) for r in rd(f) if isinstance(r, dict) and 'animal' in r]
def put(p, body):
    s = open(p, encoding='utf-8').read()
    block = '<!--hub--><section class="section"><div class="container">' + body + '</div></section><!--/hub-->' if body else ''
    new, n = re.subn(r'<!--hub-->.*?<!--/hub-->', lambda m: block, s, count=1, flags=re.S)   # replace in place so re-runs do not move the block
    if not n:
        i = s.rfind('</main>')
        if i < 0 or not body: return 0
        new = s[:i] + block + s[i:]
    open(p, 'w', encoding='utf-8').write(new); return 1
def baby(rows, title):
    items = []
    for r in sorted(rows, key=lambda r: r['name'])[:80]:
        if not os.path.exists(f"name/{r['id']}/index.html"): continue
        say = f" Said {e(r['pronunciation'])}." if r.get('pronunciation') else ''
        items.append(f'<dt><a href="../name/{r["id"]}/">{e(r["name"])}</a></dt><dd>{e(r["gender"].title())} name, {e(r["origin"])}. Meaning: {e(r["meaning"])}.{say}</dd>')
    return f'<h2>{title}: meanings and pronunciation</h2><dl>{"".join(items)}</dl>' if items else ''
def petlist(rows, title):
    items = [f'<dt>{e(r["name"])}</dt><dd>{e(r["meaning"])}. Often chosen for a {e(", ".join(r.get("personality") or ["friendly"]))} {e(r["animal"])}.</dd>' for r in rows if r.get('meaning')]
    return f'<h2>{title}</h2><dl>{"".join(items)}</dl>' if items else ''
n = 0
for p in glob.glob('letters/?.html'):
    c = p[-6].upper(); n += put(p, baby([r for r in cur if r['name'].upper().startswith(c)], f'Curated names starting with {c}'))
for p in glob.glob('origins/*.html'):
    k = os.path.basename(p)[:-5]
    if k != 'index': n += put(p, baby([r for r in cur if k in r['origin'].lower()], 'Curated names in this group'))
for p in glob.glob('meanings/*.html'):
    k = os.path.basename(p)[:-5]
    if k != 'index': n += put(p, baby([r for r in cur if k in r.get('themes', []) or k in r['meaning'].lower()], f'Names linked with {k}'))
for p in glob.glob('pet-seo/*-names.html'):
    a = os.path.basename(p)[:-11]; n += put(p, petlist([r for r in pets if r['animal'] == a][:60], f'What these {a} names mean'))
for p in glob.glob('pet-name/*/index.html'):
    s = open(p, encoding='utf-8').read(); slug = p.split('/')[1]
    me = next((r for r in pets if r['id'] == slug), None) or next((r for r in pets if r['id'].startswith(slug + '-')), None)
    if not me: continue
    same = [r for r in pets if r['animal'] == me['animal'] and r['name'] != me['name']]
    same.sort(key=lambda r: (r['name'][0] != me['name'][0], abs(len(r['name']) - len(me['name'])), r['name']))
    nm = e(me['name'])
    n += put(p, petlist(same[:8], f'Other {e(me["animal"])} names to compare with {nm}') + f'<h2>Trying out {nm}</h2><p>Call {nm} in a calm, cheerful voice for a few days before deciding. Check that everyone at home can say it the same way and that it does not sound like a command or another pet’s name.</p>')
G = {
 'checking-name-meanings': ('Compare independent sources', 'Look for the same meaning in at least two references that do not copy each other. Note the language of origin, the older root form and any disagreement. Where sources differ, treat the meaning as uncertain.'),
 'choosing-a-baby-name': ('Make a short list', 'Pick five names and live with them for a week. Say each with the surname, write it by hand and ask how each parent feels on hearing it. Drop names that need constant explanation if that would bother you.'),
 'country-statistics': ('What counts can and cannot show', 'National statistics record registrations in one country. A name missing from a table may be rare, suppressed for privacy or spelled differently. Do not read absence as proof that nobody has the name.'),
 'cultural-naming-practices': ('Ask before borrowing', 'Some names carry religious, family or community meaning. If a name comes from a tradition that is not yours, ask people who belong to it how it is used and whether there are customs about giving it.'),
 'international-naming': ('Test it in each language', 'Ask a speaker of each family language to read the spelling aloud. Check for unwanted meanings and for letters that official systems may not accept, such as accents or apostrophes.'),
 'pet-name-selection': ('Keep it usable', 'Short names are easy to repeat. Avoid anything you would be embarrassed to call in public, and check that it differs clearly from the names of people and other animals at home.'),
 'pet-names-by-personality': ('Personality can change', 'Young animals often behave differently as they mature. A name based on colour, a family memory or simply a pleasing sound may last better than one based on an early habit.'),
 'popularity-trends': ('Trend or lasting name', 'Look at several decades, not one year. A steep recent rise suggests a name may be common among children of one age, while a flat line suggests steady use.'),
 'transliteration-and-pronunciation': ('One name, several spellings', 'Names moved from Bengali, Arabic or other scripts into Latin letters can be spelled in more than one way. Choose one spelling for official records and use it consistently on every document.'),
}
for k, (h, t) in G.items():
    p = f'pages/guide-{k}.html'
    if os.path.exists(p): n += put(p, f'<h2>{h}</h2><p>{t}</p>')
print('updated', n)
