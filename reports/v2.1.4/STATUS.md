# NameAtlas 2.1.4: current status (2026-12-26)
Release candidate. Not deployed; live repository was 2.0.17 when last checked.

## Results
- Main totals: 310 PASS, 6 FAIL, 7 BLOCKED, 5 NOT TESTED (FINAL-TEST-REPORT.json). Chromium suites pass.
- Extra smoke: Firefox 162 12/12, WebKitGTK 2.52.6 12/12. JSON-LD vocabulary: 3298 blocks, no problems.

## Open
- FAIL (Firefox): PW-03, PW-04, PW-07, V20-P05, V20-A01, V201-A01.
- BLOCKED: full Playwright WebKit suites, online schema validator, live-site check.
- NOT TESTED: real Android, screen reader, field Web Vitals, Search Console, trademark registers.
- Data: Roxan1 and one malformed Arabic-list entry are unverified.
- Content: 374 name pages have no birth history; pet pages have no new text. Keywords were not checked against search-volume data.
- Licences: see reports/v2.1.0/LICENSE-COMPLIANCE-REPORT.md.

## Changes since 2.1.1
See CHANGELOG.md. Folders reports/v2.0.20, v2.1.0, v2.1.1 and v2.1.2 are history.

## Publish
Push to a new branch, open a pull request, merge when all CI jobs are green. Copy deploy/root-robots.txt to the root-domain repository.
