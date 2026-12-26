# NameAtlas 2.1.0: KNOWN-ISSUES
Date: 2026-12-25

1. Live repository is 2.0.17.
2. Names Roxan1 and (א unverified.
3. Real Android, screen reader, field Web Vitals, Search Console, trademark search: not tested.
4. Google Rich Results Test and live site checks: blocked here.
5. The 8 full Playwright suites for Firefox/WebKit remain BLOCKED; only the 12-step smoke ran on those engines.
6. Licence points in LICENSE-COMPLIANCE-REPORT.md need human review.

## Update: Firefox full suites (stock Firefox 162 over WebDriver BiDi, tests/firefox_stock.js)
Totals now: {'PASS': 310, 'FAIL': 6, 'BLOCKED': 7, 'NOT TESTED': 5, 'NOT APPLICABLE': 0}
- Functional 24/24 (navigation-abort messages, NS_BINDING_ABORTED, are now ignored).
- Resilience 9/12, v2.0.0 14/16, v2.0.1 7/8. The 6 FAILs stay recorded as FAIL.
- PW-03 and V20-P05: behaviour confirmed correct with the server actually stopped. axe (V20-A01, V201-A01): the suite could not inject axe; a direct scan of 3 pages found no violation, which does not cover every state those tests scan.
- PW-04 and PW-07: NOT verified on Firefox.
- WebKit full suites, live-site check, online schema validator: still BLOCKED.
- The 5 NOT TESTED items remain NOT TESTED.
