#!/usr/bin/env python3
"""Smoke workflows on real Firefox (geckodriver) and WebKitGTK (WebKitWebDriver) through Selenium.
Usage: python3 tests/cross_engine.py firefox|webkit   (FIREFOX_BIN / GECKODRIVER env vars if not on PATH)"""
import os, sys, json, time, subprocess
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B = 'http://127.0.0.1:8799/NAMEATLAS/'
which = sys.argv[1]
srv = subprocess.Popen([sys.executable, ROOT + '/tests/ghpages_server.py', '8799']); time.sleep(1)
if which == 'firefox':
    o = webdriver.FirefoxOptions(); o.add_argument('-headless')
    if os.environ.get('FIREFOX_BIN'): o.binary_location = os.environ['FIREFOX_BIN']
    d = webdriver.Firefox(options=o, service=webdriver.FirefoxService(os.environ.get('GECKODRIVER', 'geckodriver')))
else:
    o = webdriver.WebKitGTKOptions(); o.binary_location = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'; o.add_argument('--automation')
    d = webdriver.WebKitGTK(options=o)
W = WebDriverWait(d, 60); res = []
q = lambda s: d.find_elements(By.CSS_SELECTOR, s)
wait = lambda s: W.until(lambda _: q(s))
def click(s): d.execute_script('arguments[0].click()', wait(s)[0])
def t(i, name):
    def deco(fn):
        try: ev = fn(); res.append({'id': i, 'name': name, 'status': 'PASS', 'evidence': str(ev)})
        except Exception as e: res.append({'id': i, 'name': name, 'status': 'FAIL', 'error': (type(e).__name__ + ': ' + str(e))[:300]})
        print(res[-1]['status'], i, name, res[-1].get('error', ''), flush=True)
    return deco
def search(text, expect):
    d.get(B); i = wait('#hero-search')[0]; i.send_keys(text)
    W.until(lambda _: expect in q('#hero-search-results')[0].text); return expect
@t('XE-01', 'home loads with title and heading')
def _(): d.get(B); assert 'NameAtlas' in d.title; return wait('h1')[0].text
@t('XE-02', 'Latin search')
def _(): return search('Sophia', 'Sophia')
@t('XE-03', 'Bengali search')
def _(): return search('সৌরভ', 'Sourav')
@t('XE-04', 'browse, gender filter, cards')
def _():
    d.get(B + 'pages/baby-names.html'); wait('#names-grid .name-card'); Select(q('#f-gender')[0]).select_by_value('girl'); click('#btn-apply'); wait('#names-grid .name-card'); return q('#result-count')[0].text
@t('XE-05', 'generator returns cards')
def _(): d.get(B + 'pages/generator.html'); time.sleep(2); click('#btn-generate'); return len(wait('#gen-results .name-card'))
@t('XE-06', 'favorite persists after reload')
def _():
    d.get(B + 'pages/baby-names.html'); click('#names-grid [data-action=fav]'); d.get(B + 'pages/favorites.html'); n = len(wait('#fav-grid .name-card')); d.refresh(); assert len(wait('#fav-grid .name-card')) == n; return n
@t('XE-07', 'compare shows the chosen name')
def _():
    d.get(B + 'pages/baby-names.html'); click('#names-grid [data-action=compare]'); d.get(B + 'pages/compare.html'); W.until(lambda _: q('#compare-area')[0].text.strip() and not q('#compare-area .empty-state')); return 'shown'
@t('XE-08', 'pet names (dogs)')
def _(): d.get(B + 'pages/pet-names.html?animal=dog'); return len(wait('.name-card'))
@t('XE-09', 'statistics figure')
def _(): d.get(B + 'pages/statistics.html'); return wait('.stat-num')[0].text
@t('XE-10', 'unknown URL shows the 404 page')
def _(): d.get(B + 'no/such/page'); assert 'Page Not Found' in d.page_source; return 'Page Not Found'
@t('XE-11', 'hostile search text is not executed')
def _():
    d.get(B); wait('#hero-search')[0].send_keys('<img src=x onerror="window.__x=1">'); time.sleep(2); assert not d.execute_script('return window.__x'); return 'inert'
@t('XE-12', 'narrow window: home has no horizontal overflow')
def _():
    d.set_window_size(390, 800); d.get(B); time.sleep(1); w, s = d.execute_script('return [innerWidth, document.documentElement.scrollWidth]'); assert s <= w + 1, (w, s); return f'viewport {w}, content {s}'
ver = d.capabilities.get('browserVersion'); d.quit(); srv.terminate()
os.makedirs(ROOT + '/tests/out', exist_ok=True)
json.dump({'engine': which, 'version': ver, 'results': res}, open(f'{ROOT}/tests/out/cross-{which}.json', 'w'), ensure_ascii=False, indent=1)
f = sum(r['status'] != 'PASS' for r in res); print(which, ver, len(res) - f, 'PASS', f, 'FAIL'); sys.exit(1 if f else 0)
