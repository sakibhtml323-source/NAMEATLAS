# NameAtlas 2.1.1: FAILURES-AND-FIXES
Date: 2026-12-25 (release candidate, not deployed)

## Fixed
| ID | File | Cause | Fix | Before -> after | Reproduce |
|---|---|---|---|---|---|
| seo --check | scripts/seo_aeo_geo.py | RELEASE_DATE older than pages | date updated, pages regenerated | 966 files out of step -> 0 | python3 scripts/seo_aeo_geo.py --check |
| HYG-1 | TEST_RESULTS.json | machine paths in results | removed | FAIL -> PASS | python3 tests/site_audit.py |
| BR-17 (Firefox) | tests/browser.js | left page while data loading | wait for network idle | FAIL -> 24/24 twice | BROWSER=firefox FF=<path> node -r ./tests/firefox_stock.js tests/browser.js |
| BR-14 | tests/browser.js | same risk on WebKit | same wait | not verified on Playwright WebKit | BROWSER=webkit node tests/browser.js |
| CI | .github/workflows/ci.yml | first failing suite stopped the rest | loop, artifacts | not run on GitHub | open a pull request |
| Deploy | .github/workflows/pages.yml | deployed regardless of CI | runs after successful ci | YAML parses; not run | push to main after merge |

## Open (Firefox)
| ID | Observation |
|---|---|
| PW-03 | offline emulation gives NS_ERROR_OFFLINE; behaviour was correct with the server stopped (earlier probe) |
| PW-04, PW-07 | not verified |
| V20-P05 | same emulation limit; honest message seen with server stopped |
| V20-R02 | intermittent: failed 1 of 2 runs after the added wait (static-names.json cancelled) |
| V20-A01, V201-A01 | axe not injected; direct scan of 3 pages found nothing, not equivalent |
