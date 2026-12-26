"""Keyboard focus, dark-theme contrast/overflow and lab paint timings. Needs a server at :8793/NAMEATLAS/ and AXE_PATH."""
import json, os
from playwright.sync_api import sync_playwright
axe = open(os.environ['AXE_PATH']).read()
PAGES = ['', 'pages/finder.html', 'name/aaron/', 'pages/baby-names.html', 'pages/pet-names.html', 'pages/guides.html', 'pages/compare.html']
out = {'focus_invisible': [], 'overflow': [], 'contrast': [], 'lab_timing': {}}
with sync_playwright() as p:
    b = p.chromium.launch()
    for scheme in ('light', 'dark'):
        for w in (320, 360, 375, 390, 414, 768):
            g = b.new_page(viewport={'width': w, 'height': 800}, color_scheme=scheme, bypass_csp=True)
            for u in PAGES:
                g.goto('http://127.0.0.1:8793/NAMEATLAS/' + u); g.wait_for_timeout(500)
                if g.evaluate('document.documentElement.scrollWidth>innerWidth+1'): out['overflow'].append([scheme, w, u])
                if w != 375: continue
                g.add_script_tag(content=axe)
                n = g.evaluate("async()=>(await axe.run(document,{runOnly:['color-contrast']})).violations.reduce((a,v)=>a+v.nodes.length,0)")
                if n: out['contrast'].append([scheme, u, n])
                for _ in range(8):
                    g.keyboard.press('Tab')
                    bad = g.evaluate("()=>{const e=document.activeElement,s=getComputedStyle(e);return e!==document.body&&s.outlineStyle==='none'&&s.boxShadow==='none'?e.tagName+'.'+e.className:''}")
                    if bad: out['focus_invisible'].append([scheme, u, bad])
                if scheme == 'light':
                    out['lab_timing'][u or 'home'] = g.evaluate("()=>new Promise(r=>new PerformanceObserver(l=>r({lcp_ms:Math.round(l.getEntries().at(-1).startTime),load_ms:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd)})).observe({type:'largest-contentful-paint',buffered:true}))")
            g.close()
    b.close()
json.dump(out, open('reports/release_browser_checks.json', 'w'), indent=1)
print(json.dumps(out)[:1500])
