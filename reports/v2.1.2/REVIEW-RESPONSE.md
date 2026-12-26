# NameAtlas 2.1.2: response to the 2.1.1-RC review
Status: release candidate, not deployed. Totals: 310 PASS, 6 FAIL, 7 BLOCKED, 5 NOT TESTED.

| ID | Status | What was done |
|---|---|---|
| D-01 | Fixed | ZIP built with scripts/make_release.py; non-ASCII entries carry the UTF-8 flag |
| D-02 | Fixed | scripts/stats.py computes the file counts and --check verifies them |
| D-03 | Fixed in Chromium | Script builds the mailto link; Copy button added. Opening a real mail app: not tested |
| D-04 | Fixed | Buttons disabled until data loads |
| D-05 | Explained, data unchanged | 181,204 = 181,179 catalog rows + 25 curated entries with a different gender class. Note added on the browse page. The review's figure of 28 duplicates did not match this arithmetic |
| D-06 | Fixed | Tests pin deviceMemory to 8 |
| D-07 | Fixed | Relative axe path; layout suite passes |
| D-08 | Changed, not run on GitHub | schema check and Firefox smoke added to CI |
| D-09 | Fixed | Duplicate result copies removed; generated results excluded from the manifest |
| D-10 | Added | Theme button (system / light / dark) in the footer |
| D-11 | Needs owner | Copy deploy/root-robots.txt to the root-domain repository |
| D-12 | Not reproduced | No failed or 4xx request across home, one accented page and pages/*.html |

Open Firefox failures: PW-03, PW-04, PW-07, V20-P05, V20-A01, V201-A01 (see 2.1.1 FAILURES-AND-FIXES.md). WebKit: 12-step smoke passed; full Playwright suites not run.
