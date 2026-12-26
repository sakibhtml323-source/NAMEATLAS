#!/usr/bin/env python3
"""Runs every suite and writes TEST_RESULTS.json (and the same file as reports/TEST_RESULTS.json). Exit code 0 ONLY if nothing FAILED and nothing mandatory is BLOCKED.

  python3 tests/run_all.py                 run everything (several minutes; needs node, python3, Playwright + Chromium)
  python3 tests/run_all.py --only unit,data,site,seo,functional,v140,v200,v201,resilience,layout,regress,legacy
  python3 tests/run_all.py --aggregate     only merge the results already in tests/out/ (no re-run)

Statuses: PASS, FAIL, BLOCKED (could not run: environment prevented it), NOT TESTED (no such environment/device here), NOT APPLICABLE.
A browser that is not installed is reported NOT TESTED / BLOCKED - never PASS. Setup for browsers: npm i -g playwright && npx playwright install chromium firefox webkit"""
import subprocess, sys, os, json, time, platform
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT); OUT = 'tests/out'; os.makedirs(OUT, exist_ok=True)
env = dict(os.environ); env.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
try: env['NODE_PATH'] = subprocess.check_output(['npm', 'root', '-g'], text=True).strip()
except Exception: pass
SUITES = {  # name: (command, result file(s), mandatory)
 'legacy':     ([['node', 'tests/test.js'], ['python3', 'tests/audit.py']], [], True),
 'unit':       ([['node', 'tests/unit.js']], ['unit.json'], True),
 'data':       ([['python3', 'tests/data_tests.py']], ['data.json'], True),
 'site':       ([['python3', 'tests/site_audit.py']], ['site.json'], True),
 'seo':        ([['python3', 'tests/seo_aeo_geo.py']], ['seo_aeo_geo.json'], True),
 'functional': ([['node', 'tests/browser.js']], ['browser-functional-chromium.json'], True),
 'v140':       ([['node', 'tests/browser_v140.js']], ['browser-v140-chromium.json'], True),
 'v200':       ([['node', 'tests/browser_v200.js']], ['browser-v200-chromium.json'], True),
 'v201':       ([['node', 'tests/browser_v201.js']], ['browser-v201-chromium.json'], True),
 'resilience': ([['node', 'tests/browser_resilience.js']], ['browser-resilience-chromium.json'], True),
 'layout':     ([['node', 'tests/browser_layout.js']], ['browser-layout-chromium.json'], True),
 'regress':    ([['node', 'tests/regress_original.js']], ['regress-current.json'], True),
 'firefox':    ([['env', 'BROWSER=firefox', 'node', 'tests/browser.js'], ['env', 'BROWSER=firefox', 'node', 'tests/browser_resilience.js'], ['env', 'BROWSER=firefox', 'node', 'tests/browser_v200.js'], ['env', 'BROWSER=firefox', 'node', 'tests/browser_v201.js']], ['browser-functional-firefox.json', 'browser-resilience-firefox.json', 'browser-v200-firefox.json', 'browser-v201-firefox.json'], False),
 'webkit':     ([['env', 'BROWSER=webkit', 'node', 'tests/browser.js'], ['env', 'BROWSER=webkit', 'node', 'tests/browser_resilience.js'], ['env', 'BROWSER=webkit', 'node', 'tests/browser_v200.js'], ['env', 'BROWSER=webkit', 'node', 'tests/browser_v201.js']], ['browser-functional-webkit.json', 'browser-resilience-webkit.json', 'browser-v200-webkit.json', 'browser-v201-webkit.json'], False),
}
ENV_ITEMS = json.load(open('tests/environment_status.json')) if os.path.exists('tests/environment_status.json') else []
def run(names):
    for n in names:
        cmds, _, _ = SUITES[n]; t0 = time.time()
        for c in cmds:
            r = subprocess.run(c, env=env, capture_output=True, text=True); print(f'{n:11s} exit={r.returncode} {" ".join(c[-2:])}  ({time.time() - t0:.0f}s)')
            if r.returncode: open('reports/fail-' + n + '.log', 'w').write(r.stdout + r.stderr)
def aggregate():
    tests = []
    for n, (_, files, mand) in SUITES.items():
        if n == 'legacy':
            for cmd, nm in ((['node', 'tests/test.js'], 'legacy test.js (13 checks)'), (['python3', 'tests/audit.py'], 'legacy audit.py')):
                r = subprocess.run(cmd, env=env, capture_output=True, text=True); tests.append({'suite': 'legacy', 'id': 'LEG', 'name': nm, 'status': 'PASS' if r.returncode == 0 and 'FAIL' not in r.stdout else 'FAIL', 'error': r.stdout[-200:] if r.returncode else ''})
            continue
        for f in files:
            p = os.path.join(OUT, f)
            if not os.path.exists(p): tests.append({'suite': n, 'id': '-', 'name': f'{f} was never produced', 'status': 'BLOCKED' if not mand else 'FAIL', 'error': 'suite did not run'}); continue
            for t in json.load(open(p)): t.setdefault('suite', n); tests.append(t)
    for e in ENV_ITEMS: tests.append({'suite': 'environment', **e})
    tot = {k: 0 for k in ('PASS', 'FAIL', 'BLOCKED', 'NOT TESTED', 'NOT APPLICABLE')}; per = {}
    for t in tests: tot[t['status']] += 1; per.setdefault(t['suite'], {k: 0 for k in tot})[t['status']] += 1
    ver = open('VERSION').read().strip()
    res = {'release': ver, 'generated_utc': time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime()), 'host': {'python': platform.python_version(), 'node': subprocess.getoutput('node --version'), 'playwright': subprocess.getoutput('node -e "console.log(require(\'playwright/package.json\').version)"'), 'os': platform.platform()},
           'totals': tot, 'by_suite': per, 'fully_verified': tot['FAIL'] == 0 and tot['BLOCKED'] == 0 and tot['NOT TESTED'] == 0, 'tests': tests}
    for dst in ('reports/TEST_RESULTS.json', 'TEST_RESULTS.json'): json.dump(res, open(dst, 'w'), indent=1)   # same content in both places
    print('TOTALS', tot, '| fully verified:', res['fully_verified']); return tot['FAIL'] == 0
if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else [n for n in SUITES]
    if '--aggregate' not in sys.argv: run(only)
    sys.exit(0 if aggregate() else 1)
