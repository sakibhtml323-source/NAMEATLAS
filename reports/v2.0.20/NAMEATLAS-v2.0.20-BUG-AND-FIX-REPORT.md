# NameAtlas 2.0.20: bugs and fixes

Date: 2026-12-24

## BUG-01 (P3) Underscore in a displayed name
- File: data/shards/baby/o.json, search index. Cause: source-list formatting.
- Reproduce/original: search "Onaika"; shown as Onaika_tei. Now: Onaika tei (id unchanged).
- Regression: data_tests, unit (full sweep). Status: FIXED (no dedicated new test).

## BUG-02 (P3) Stray leading Arabic shadda (id --3)
- File: data/shards/baby/other.json, search index. Cause: source-list formatting.
- Original: name began with a combining mark. Now: mark removed, startsWith and length corrected.
- Regression: unit B-01 and data D-03 (both failed mid-repair, pass now). Status: FIXED.

## BUG-03 (P3) Accessibility tests depended on one machine's path
- File: tests/browser_v200.js, browser_v201.js. Original: V20-A01 and V201-A01 failed with "axe-core not found".
- Fix: default is the project's node_modules (or set AXE_PATH). Retest: PASS with AXE_PATH. Status: FIXED.

## BUG-04 (P3) README showed release 2.0.17
- Status: FIXED (text change; no test).

## OPEN-01 (P3) "Roxan1" (id roxan1) and "(א" (id name-259)
- Likely source-list errors. Correct spelling not verified, so kept unchanged.

## BUG-05 (P3) Functional suite could crash while closing a page
- File: tests/browser.js (BR-23 routes). Original: one run crashed with "Request context disposed". Fix: unroute before closing. Retest: 3 of 3 runs, 24/24. Status: FIXED.

## BUG-06 (P3) Suites crashed on a fresh extract
- Cause: tests/out did not exist. Fix: scripts now create it. Retest: 3 of 3 runs passed from a copy without it. Status: FIXED.

## OPEN-02 Slow 3G search figure
- The 22.6 s result came from a local test server that sends files uncompressed. With gzip added in a temporary copy, first result was about 4.7 s (182 KB) on simulated slow 3G.
- Whether GitHub Pages compresses the .tsv index files was not verified. No product code changed.

## OPEN-03 (P1, deployment) Live repository is older
- The main branch VERSION read 2.0.17 on 2026-12-24. Publishing needs the owner's push.
