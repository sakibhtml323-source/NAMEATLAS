#!/usr/bin/env python3
"""Core features in real Firefox and WebKitGTK through WebDriver (Selenium).  usage: python3 tests/cross_browser.py firefox|webkit
Env: FIREFOX_BIN, GECKODRIVER (firefox), WEBKIT_MINIBROWSER (webkit, run under xvfb-run). Writes tests/out/cross-<browser>.json"""
import os, sys, json, time, threading, functools, http.server, pathlib
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select

ROOT = pathlib.Path(__file__).resolve().parent.parent
KIND = sys.argv[1]
ERRJS = b"window.__err=[];addEventListener('error',function(e){__err.push(String(e.message||(e.target&&(e.target.src||e.target.href))))},true);addEventListener('unhandledrejection',function(e){__err.push(String(e.reason))});"

class H(http.server.SimpleHTTPRequestHandler):
    """Serves the repo under /NAMEATLAS/ like GitHub Pages and adds a same-origin error collector to each page."""
    def log_message(self, *a): pass
    def do_GET(self):
        path = self.path.split('?')[0].split('#')[0]
        if path == '/NAMEATLAS/__frame': return self.send(b'<!doctype html><body style="margin:0"><iframe id="f" style="border:0;height:800px"></iframe>', 'text/html')
        if path == '/NAMEATLAS/__err.js': return self.send(ERRJS, 'text/javascript')
        if not path.startswith('/NAMEATLAS/'): return self.send_error(404)
        f = ROOT / path[len('/NAMEATLAS/'):]
        if f.is_dir(): f = f / 'index.html'
        if not f.is_file(): return self.send_error(404)
        body = f.read_bytes()
        if f.suffix == '.html':
            body = body.replace(b'<head>', b'<head><script src="/NAMEATLAS/__err.js"></script>', 1)
        self.send(body, self.guess_type(str(f)))
    def send(self, b, t):
        self.send_response(200); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.end_headers()
        try: self.wfile.write(b)
        except (BrokenPipeError, ConnectionResetError): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://localhost:{srv.server_address[1]}/NAMEATLAS/'

def driver():
    if KIND == 'firefox':
        o = webdriver.FirefoxOptions(); o.add_argument('-headless')
        if os.environ.get('FIREFOX_BIN'): o.binary_location = os.environ['FIREFOX_BIN']
        g = os.environ.get('GECKODRIVER')
        return webdriver.Firefox(options=o, service=webdriver.FirefoxService(g) if g else None)
    from selenium.webdriver.webkitgtk.options import Options
    from selenium.webdriver.webkitgtk.service import Service
    o = Options(); o.binary_location = os.environ.get('WEBKIT_MINIBROWSER', '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'); o.add_argument('--automation')
    return webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver'))

d = driver(); d.set_script_timeout(60)
results = []
def js(s, *a): return d.execute_script(s, *a)
def wait(fn, t=30): return WebDriverWait(d, t).until(lambda _: fn())
def q(c): return d.find_elements(By.CSS_SELECTOR, c)
def one(c): wait(lambda: q(c)); return q(c)[0]
def click(c):
    for i in range(10):   # the list re-renders while the background catalog arrives, so look the element up again
        try: e = one(c); js("arguments[0].scrollIntoView({block:'center'})", e); time.sleep(0.2); e.click(); return
        except Exception:
            if i == 9: raise
            time.sleep(0.5)
def go(u): d.get(BASE + u); wait(lambda: js('return document.readyState') == 'complete'); time.sleep(0.4)
def count(): return int(''.join(ch for ch in one('#result-count').text if ch.isdigit()) or -1)
def cards(): return [e.text for e in q('main .name-card-name')]
def clean():
    errs = js('return window.__err||[]'); assert not errs, f'page errors: {errs[:3]}'

def test(name):
    def deco(fn):
        try: fn(); clean(); results.append({'id': name, 'status': 'PASS'})
        except Exception as e: results.append({'id': name, 'status': 'FAIL', 'error': f'{type(e).__name__}: {str(e)[:250]}'})
        print(results[-1]['status'], name, results[-1].get('error', ''), flush=True)
    return deco

@test('home search finds a name and opens it')
def _():
    go(''); one('#hero-search').send_keys('Sophia'); wait(lambda: q('#hero-search-results a.search-result-item'))
    q('#hero-search-results a.search-result-item')[0].click(); wait(lambda: q('h1') and 'Soph' in q('h1')[0].text)
@test('search survives hostile and empty input')
def _():
    go(''); e = one('#hero-search'); e.send_keys('<img src=x onerror=alert(1)>'); time.sleep(1.5); assert not q('img[src="x"]')
@test('browse: filters, pagination, reset')
def _():
    go('pages/baby-names.html'); wait(lambda: count() > 100000, 60)
    Select(one('#f-gender')).select_by_value('girl'); click('#btn-apply'); wait(lambda: 80000 < count() < 100000); first = cards()[0]
    js("arguments[0].scrollIntoView({block:'center'})", one('#pagination button[data-page="2"]')); time.sleep(1.5); click('#pagination button[data-page="2"]'); wait(lambda: cards() and cards()[0] != first)
    click('#btn-reset'); wait(lambda: count() > 100000)
@test('browse: deep link and empty result')
def _():
    go('pages/baby-names.html?gender=boy&letter=Z'); wait(lambda: 0 < count() < 20000, 60)
    one('#f-query').send_keys('zzzzqqqq'); click('#btn-apply'); wait(lambda: count() == 0 and q('.empty-state'))
@test('finder')
def _():
    go('pages/finder.html'); Select(one('#f-gender')).select_by_value('boy'); click('#btn-find'); wait(lambda: 50000 < count() < 100000, 60)
@test('baby name generator')
def _():
    go('pages/generator.html'); click('#btn-generate'); wait(lambda: cards())
@test('pet generator')
def _():
    go('pages/pet-generator.html'); Select(one('#g-animal')).select_by_value('cat'); click('#btn-generate'); wait(lambda: cards())
@test('pairing: similar, middle, sibling')
def _():
    go('pages/pairing.html')
    for kind in ('similar', 'middle', 'sibling'):
        e = one('#base-name'); e.clear(); e.send_keys('Aaron'); Select(one('#tool-type')).select_by_value(kind); click('#btn-run'); wait(lambda: cards() if kind == 'similar' else 'Aaron' in one('#pair-results').text)
@test('pet names browse')
def _():
    go('pages/pet-names.html'); wait(lambda: cards())
@test('favorites and compare persist, then clear')
def _():
    go('name/aaron/'); js('localStorage.clear()'); go('name/aaron/'); click('#btn-fav'); click('#btn-cmp'); go('name/adam/'); click('#btn-cmp')
    go('pages/favorites.html'); wait(lambda: 'Aaron' in one('main').text)
    go('pages/compare.html'); wait(lambda: 'Aaron' in one('main').text and 'Adam' in one('main').text)
    go('pages/favorites.html'); click('#btn-clear')
    try: d.switch_to.alert.accept()
    except Exception: pass
    wait(lambda: 'Aaron' not in one('main').text)
@test('corrupt localStorage does not break pages')
def _():
    go(''); js("for(const k of ['nameatlas_favorites','nameatlas_compare','nameatlas_recent_searches']) localStorage.setItem(k,'{bad')")
    go('pages/favorites.html'); go('pages/compare.html'); assert one('main').text; js('localStorage.clear()')
@test('contact form builds a mailto link')
def _():
    go('pages/contact.html'); one('#subject').send_keys('Hi'); one('#body').send_keys('a b'); assert 'mailto:' in one('form').get_attribute('action')
@test('statistics, trends, history, collections render')
def _():
    for u, c in (('statistics', '#rank-table tbody tr'), ('trends', '#trend-grid *'), ('name-history', 'main h1'), ('collections', 'main h1')):
        go(f'pages/{u}.html'); wait(lambda: q(c))
@test('unknown id shows not found')
def _():
    go('pages/name.html?id=does-not-exist'); wait(lambda: 'not found' in one('#detail-content').text.lower())
@test('service worker activates')
def _():
    go(''); assert d.execute_async_script("const done=arguments[0];navigator.serviceWorker?navigator.serviceWorker.ready.then(()=>done(true),()=>done(false)):done(false)")

widths = {}
for w in (375, 390, 768, 1024, 1440):
    d.set_window_size(1500, 900); go('__frame')
    bad = []; js("document.getElementById('f').style.width=arguments[0]+'px'", w)
    for u in ('', 'name/aaron/', 'pet-name/apollo/', 'pages/baby-names.html', 'pages/pet-names.html', 'pages/finder.html', 'pages/compare.html', 'pages/statistics.html', 'origins/arabic.html', 'pages/contact.html'):
        over, actual = d.execute_async_script("const [u,done]=arguments,f=document.getElementById('f');f.onload=()=>setTimeout(()=>{const e=f.contentDocument.documentElement;done([e.scrollWidth-e.clientWidth,f.contentWindow.innerWidth])},500);f.src=u", BASE + u)
        if over > 1: bad.append(f'{u or "home"}: {over}px')
    widths[w] = actual
    results.append({'id': f'no horizontal overflow, {w}px (measured {actual}px)', 'status': 'FAIL' if bad else 'PASS', **({'error': '; '.join(bad)} if bad else {})})
    print(results[-1]['status'], results[-1]['id'], results[-1].get('error', ''), flush=True)

# offline: stop the server, then reload pages the service worker has seen
@test('offline: visited page still opens')
def _():
    d.set_window_size(1024, 900); go('name/aaron/'); d.refresh(); time.sleep(1.5); srv.shutdown(); srv.server_close()
    d.get(BASE + 'name/aaron/'); wait(lambda: q('h1') and 'Aaron' in q('h1')[0].text, 15)

meta = {'browser': KIND, 'version': d.capabilities.get('browserVersion'), 'results': results}
d.quit()
(ROOT / 'tests' / 'out').mkdir(exist_ok=True)
(ROOT / 'tests' / 'out' / f'cross-{KIND}.json').write_text(json.dumps(meta, indent=1))
print(KIND, meta['version'], sum(r['status'] == 'PASS' for r in results), 'PASS', sum(r['status'] == 'FAIL' for r in results), 'FAIL')
sys.exit(1 if any(r['status'] == 'FAIL' for r in results) else 0)
