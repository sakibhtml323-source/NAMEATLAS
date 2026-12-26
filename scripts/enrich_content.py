#!/usr/bin/env python3
"""Adds page content between <!--enrich--> markers. Safe to re-run; --check fails if a page is out of step.
Name pages: figures computed from data/statistics/histories (US SSA). Tool and hub pages: hand-written guidance."""
import glob, json, os, re, sys, html
G = {}
def g(path, title, *paras): G[path] = (title, paras)
g('pages/finder.html', 'Getting a shorter list from the finder',
  'Start loose. One or two filters, such as a first letter and a gender, usually leave enough names to browse. If you add five at once you can easily filter out the name you would have loved.',
  'When a search comes back empty, remove the meaning or origin filter first. Only a small part of the catalog has those details recorded, so they narrow the results far more than you might expect.',
  'Save anything that makes you pause. You do not need to decide today, and a list of eight candidates is much easier to judge than a feeling that there was a good one somewhere.')
g('pages/generator.html', 'How to use random suggestions well',
  'A generator is good for breaking a rut. Run it a few times and notice which names you skip instantly and which ones you read twice. That reaction tells you more about your taste than any filter.',
  'Treat each result as a starting point. Open the name, check what is actually recorded about it, and ask a family member who speaks the relevant language before relying on a meaning.')
g('pages/pet-generator.html', 'Finding a name your pet will answer to',
  'Short names with a clear first sound tend to be easier to call across a park. Try saying each suggestion in the voice you would use when the door is open and your dog has spotted a squirrel.',
  'Avoid names that sound close to words you use for training, such as sit, stay or no. Then live with your top choice for a day before putting it on a tag.')
g('pages/pairing.html', 'Judging a pairing',
  'Read the pair aloud with your surname. Watch for a repeated sound where one word ends and the next begins, and for initials that spell something you would rather not see on a school bag.',
  'Sibling names do not have to match. A shared mood is often enough: two short names, two old names, or two names your relatives can pronounce without help.')
g('pages/compare.html', 'What to look at when comparing',
  'Length and first letter are easy to see, but they rarely settle a decision. Say the names one after another, imagine them on a job application, and think about the nickname each one is likely to collect.',
  'A blank field means the catalog has no sourced information for it. It does not mean the name lacks a meaning or a history.')
g('pages/favorites.html', 'Keeping your shortlist',
  'Favorites are stored in this browser on this device. They are not sent to an account, so clearing site data or switching phones will remove them. Use the export option if you want a copy.',
  'When two people are choosing, try making separate lists first. The names that show up on both are a calm place to begin the conversation.')
g('pages/collections.html', 'About these collections',
  'A collection gathers names around one idea so you can browse without knowing what to type. They are a way in, not a ranking, and a name can belong to several of them.',
  'If a theme matters a lot to you, check the individual name page as well, because the detail recorded differs from name to name.')
g('pages/trends.html', 'Reading a popularity curve',
  'A falling line does not make a name a poor choice. Some people want a name their child will not share with three classmates, and others like one that everybody recognises.',
  'These figures describe birth records from particular countries. A name that looks rare here may be very common where your family comes from.')
g('pages/statistics.html', 'What these numbers can and cannot tell you',
  'The counts describe what this catalog holds, not every name in use in the world. Spelling variants are listed as they appear in the sources, so closely related forms may be counted separately.',
  'Official birth statistics often leave out very rare names to protect privacy. For that reason, having no history here is not proof that nobody has the name.')
g('pages/baby-names.html', 'Browsing without getting lost',
  'With a list this large, pick one way in: a letter your family likes, a length that suits your surname, or a gender category. Stop after a few pages and keep the handful that stayed in your head.',
  'Most entries come from birth records and carry a name and a usage category only. Where a meaning is shown, treat it as a lead to confirm, especially for a name from a language you do not speak.')
g('pages/pet-names.html', 'Choosing from the pet lists',
  'Watch your animal for a week first. A nap champion and a kitchen thief rarely deserve the same name, and the funny ones often arrive on their own.',
  'Think about the vet waiting room too. Someone will call the name out loud, so choose one you are happy to answer to.')
g('pages/contact.html', 'Before you write',
  'If you are reporting a wrong meaning, origin or spelling, include the page address and, if you can, a source we can check: a dictionary entry, an official list or a scholarly reference.',
  'Please do not send private details about a child. A name and your question are enough.')
g('meanings/index.html', 'Using meanings with care',
  'A name can have more than one story, especially after it has moved between languages. The pages grouped here reflect what the catalog records. They do not settle every question of etymology.',
  'If the meaning is the reason you are choosing a name, confirm it with a trusted dictionary or a fluent speaker.')
g('letters/index.html', 'Browsing by first letter',
  'A first letter is a simple filter that helps with real questions: matching a sibling, honouring a relative by initial, or avoiding awkward initials with your surname.',
  'Sounds and letters do not always agree. If you care about how a name starts when spoken, say each candidate aloud.')
g('origins/index.html', 'What origin means here',
  'Origin points to the language or culture a name is traced to, which can differ from the places where it is popular today. A Hebrew name may be everyday English usage, for example.',
  'Many catalog entries have no recorded origin. They are left blank and not guessed.')

def block(title, inner):
    return f'<!--enrich--><section class="section"><div class="container"><h2>{html.escape(title)}</h2>{inner}</div></section><!--/enrich-->'

HIST = {os.path.basename(f)[:-5]: f for f in glob.glob('data/statistics/histories/*/*.json')}
def history(slug, page):
    d = json.load(open(HIST[slug], encoding='utf-8')); n = html.escape(d['name']); dec = {}
    for y, c in d['series']: dec[y // 10 * 10] = dec.get(y // 10 * 10, 0) + c
    top = max(dec, key=dec.get); last = d['series'][-1]; word = 'babies'   # the series totals both sexes for a spelling; gender_stat is only the majority
    rows = ''.join(f'<tr><th scope="row">{k}s</th><td>{v:,}</td></tr>' for k, v in sorted(dec.items())[-6:])
    inner = (f'<p>United States Social Security records count {d["total"]:,} {word} named {n} between {d["first_year"]} and {d["last_year"]}. '
             f'The busiest single year was {d["peak_year"]}, with {d["peak_count"]:,}, and the strongest decade was the {top}s. '
             f'The latest year on file, {last[0]}, shows {last[1]:,}.</p>'
             f'<div class="u-scroll"><table><caption>Recorded births named {n} by decade, United States (recent decades)</caption><thead><tr><th scope="col">Decade</th><th scope="col">Births</th></tr></thead><tbody>{rows}</tbody></table></div>'
             '<p>These are US records only, and the final decade may be incomplete. Very small yearly counts are withheld by the source for privacy.</p>')
    return block(f'How popular is the name {d["name"]}?', inner)

def target(path, h, sec):
    h = re.sub(r'<!--enrich-->.*?<!--/enrich-->', '', h, flags=re.S)
    m = re.search(r'<section class="section"><div class="container"><h2>What does ', h)
    i = m.start() if m else h.rindex('</main>')
    return h[:i] + sec + h[i:]

jobs = {p: block(t, ''.join(f'<p>{html.escape(x)}</p>' for x in ps)) for p, (t, ps) in G.items()}
for p in glob.glob('name/*/index.html'):
    slug = p.split('/')[1]
    if slug in HIST: jobs[p] = history(slug, p)
# Questions phrased the way people type them into a search box, answered in short plain English.
QA = {
 'pages/finder.html': ('How can I find a baby name by first letter?', 'Choose the letter in the finder, then add gender if you need it. You will get a list you can read slowly. If it is too long, add a length. If it is empty, take one filter away.'),
 'pages/generator.html': ('Is there a free random baby name generator?', 'Yes. This page gives random names at no cost and you do not need an account. Press the button again when you want a new set.'),
 'pages/pet-generator.html': ('How do I choose a name for my dog or cat?', 'Pick a few names you like and say them to your pet for a day. Choose the one that feels easy to call and does not sound like a command.'),
 'pages/pairing.html': ('What names go well together for siblings?', 'Names usually sit well together when they share a mood but do not sound almost the same. Say them in one breath, as you would when calling your children to eat.'),
 'pages/compare.html': ('How do I compare two baby names?', 'Add the names to compare and look at them side by side. Then say each one with your surname. The one that still sounds good after a week is often the right one.'),
 'pages/trends.html': ('How do I know if a baby name is becoming popular?', 'Look at its line over several years, not just one. A steady climb means more families are using it. These are birth records from certain countries, so your own area may be different.'),
 'pages/statistics.html': ('How many names are on NameAtlas?', 'The figures on this page are counted from the catalog itself. They show what is stored here, which is not every name in the world.'),
 'pages/baby-names.html': ('How do I search for boy names or girl names?', 'Use the gender filter above the list. You can also add a starting letter. Names marked unisex are used for both boys and girls.'),
 'pages/pet-names.html': ('What are good names for a new pet?', 'A good pet name is short, easy to say and makes you smile. Look at your pet first. Its colour, habits or personality may give you the answer.'),
}
TITLES = {
 'pages/finder.html': 'Baby Name Finder by Letter, Gender, Meaning and Origin | NameAtlas',
 'pages/generator.html': 'Random Baby Name Generator, Free Boy and Girl Names | NameAtlas',
 'pages/pet-generator.html': 'Pet Name Generator for Dogs, Cats and Birds | NameAtlas',
 'pages/pairing.html': 'Sibling and Middle Name Ideas That Go Together | NameAtlas',
 'pages/compare.html': 'Compare Baby Names Side by Side | NameAtlas',
}
for p, (q, a) in QA.items():
    jobs[p] = jobs[p].replace('</div></section><!--/enrich-->', f'<h2>{html.escape(q)}</h2><p>{html.escape(a)}</p></div></section><!--/enrich-->')
def retitle(p, h):
    if p not in TITLES: return h
    t = html.escape(TITLES[p])
    h = re.sub(r'<title>[^<]*</title>', lambda m: f'<title>{t}</title>', h)
    return re.sub(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"', lambda m: m[1] + t + '"', h)
bad = 0; missing = [p for p in G if not os.path.exists(p)]
for p, sec in jobs.items():
    if not os.path.exists(p): continue
    h = open(p, encoding='utf-8').read(); new = retitle(p, target(p, h, sec))
    if new != h:
        bad += 1
        if '--check' not in sys.argv: open(p, 'w', encoding='utf-8').write(new)
print('pages with added content', len(jobs) - len(missing), 'changed', bad, 'missing', missing)
sys.exit(1 if '--check' in sys.argv and bad else 0)
