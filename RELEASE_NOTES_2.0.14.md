# NameAtlas 2.0.14: release notes and audit
Not completely verified.

| Area | Status | Evidence |
|---|---|---|
| LICENSE matches GitHub `main` | PASS | byte comparison, 22 Dec 2026 |
| Project-code licence statements | PASS | four documents corrected; third-party MIT mentions kept |
| Existing suites (Chromium) | PASS | TEST_RESULTS.json |
| Firefox, WebKit | BLOCKED | browser downloads unreachable |
| Widths 320-414 and 768, light and dark: overflow | PASS | reports/release_browser_checks.json |
| Contrast (375px) and visible focus (first 8 Tab stops), 7 pages | PASS | same |
| Screen readers, dialog focus order, real Android devices | NOT TESTED | |
| Sitemap, canonical, noindex, internal refs, JSON-LD syntax, pet counts | PASS | reports/release_checks.json |
| External JSON-LD validators | BLOCKED | |
| Lab timing (local server, no throttling) | recorded only | not Core Web Vitals |
| Core Web Vitals field data | NOT TESTED | needs live traffic |
| Staged site: 1,089 sitemap URLs, offline home reload | PASS | reports/staging_checks.json |
| PWA installation, deployment workflow, live smoke test | NOT TESTED | need a push and a device |

## Unresolved
- Owner: keep or withdraw the MIT offer for the 18 curated records.
- Owner or legal: OGL version for the UK list; CC BY-SA treatment of Wiktionary rows (their per-record field still says MIT, as packaged).
- tests/browser.js exited non-zero a few times earlier under run_all.py; it did not recur in this run and the cause is unknown. Failures now write reports/fail-*.log.
- Name meanings were not re-verified.

## Reproduce
python3 tests/run_all.py
python3 tests/release_checks.py
python3 tests/release_browser_checks.py   (serve the parent folder on :8793, set AXE_PATH)
python3 scripts/stage_site.py --out DIR/NAMEATLAS; serve DIR on :8794; python3 tests/staging_checks.py DIR/NAMEATLAS

## Deploy
Commit these files over your existing clone (history is kept), push to `main`, then check the Actions tab and the live site.

## Changed files
See reports/changed_files_2.0.14.txt.
