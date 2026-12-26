# NameAtlas 2.0.20: audit summary

Date: 2026-12-24

## Readiness: CONDITIONALLY READY
Totals: {'PASS': 256, 'FAIL': 0, 'BLOCKED': 11, 'NOT TESTED': 5, 'NOT APPLICABLE': 0}. Not fully verified.

## Verified
- Input ZIP CRC passed; SHA-256 4ec0c1cb9a044bef2bb7a2f12598625afb9449f725bec376a14d7977f62a9e47 matched.
- Automated suites in Chromium, including axe-core scans (not a claim of full WCAG conformance).
- Live: the home page was fetched as text (stored copy) and the main branch downloaded (VERSION 2.0.17). No live browser test, asset/404 check or HTTPS behaviour test.

## Limits
- No manual feature-by-feature walkthrough, viewport-by-viewport visual review or duplicate/symlink path audit beyond the suites.
- Performance was measured before the version-label edits and was not repeated.
- Other findings: see the bug, data, security, SEO and performance reports.

## Every non-PASS item
- BLOCKED: - browser-functional-firefox.json was never produced
- BLOCKED: - browser-resilience-firefox.json was never produced
- BLOCKED: - browser-v200-firefox.json was never produced
- BLOCKED: - browser-v201-firefox.json was never produced
- BLOCKED: - browser-functional-webkit.json was never produced
- BLOCKED: - browser-resilience-webkit.json was never produced
- BLOCKED: - browser-v200-webkit.json was never produced
- BLOCKED: - browser-v201-webkit.json was never produced
- NOT TESTED: ENV-1 Real Android devices (low-end and mid-range) and real mobile hardware
- NOT TESTED: ENV-2 Manual screen-reader test (NVDA/JAWS/VoiceOver/TalkBack)
- BLOCKED: ENV-3 Structured-data validation with Google Rich Results Test / schema.org validator
- BLOCKED: ENV-4 Live production check at https://sakibhtml323-source.github.io/NAMEATLAS/
- NOT TESTED: ENV-5 Field Core Web Vitals (real users: LCP, INP, CLS) and WebPageTest
- BLOCKED: ENV-6 Install Firefox and WebKit for Playwright
- NOT TESTED: ENV-7 Search Console indexing, keyword volumes and AI-search citation
- NOT TESTED: ENV-8 Official trademark register search for NAMEATLAS (WIPO, EUIPO, USPTO, national office)
