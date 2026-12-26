# NameAtlas 2.1.0: FINAL-AUDIT-REPORT
Date: 2026-12-25

**Decision: RELEASE CANDIDATE, not FINAL VERIFIED** (deployment not verified; mandatory checks open).

- Main suite (Chromium): {'PASS': 256, 'FAIL': 0, 'BLOCKED': 11, 'NOT TESTED': 5, 'NOT APPLICABLE': 0}
- Added: Firefox 162.0 12/12 and WebKitGTK 2.52.6 12/12 smoke workflows (tests/cross_engine.py). WebKitGTK is not Safari.
- Added: 3298 JSON-LD blocks checked against the schema.org vocabulary, no problems (one Google annotation excluded).
- Database: see DATABASE-AUDIT-REPORT.md.
- Live repository main branch: VERSION 2.0.17.
- Source review was automated plus targeted reading. A line-by-line audit of every file, with line-numbered findings, was NOT done.
- No application code changed since 2.0.20.

## Update: Firefox full suites (stock Firefox 162 over WebDriver BiDi, tests/firefox_stock.js)
Totals now: {'PASS': 310, 'FAIL': 6, 'BLOCKED': 7, 'NOT TESTED': 5, 'NOT APPLICABLE': 0}
- Functional 24/24 (navigation-abort messages, NS_BINDING_ABORTED, are now ignored).
- Resilience 9/12, v2.0.0 14/16, v2.0.1 7/8. The 6 FAILs stay recorded as FAIL.
- PW-03 and V20-P05: behaviour confirmed correct with the server actually stopped. axe (V20-A01, V201-A01): the suite could not inject axe; a direct scan of 3 pages found no violation, which does not cover every state those tests scan.
- PW-04 and PW-07: NOT verified on Firefox.
- WebKit full suites, live-site check, online schema validator: still BLOCKED.
- The 5 NOT TESTED items remain NOT TESTED.
