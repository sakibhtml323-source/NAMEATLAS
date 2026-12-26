> Historical report from an earlier release. Current results: `reports/v2.0.20/`.

# NameAtlas 2.0.17: complete audit report (2026-12-23)

Source: the 2.0.16 package (checksum verified, left unmodified).

## Verdict
**Pass with limitations. Not "100% complete"** by the mission's own acceptance rules, because deployment was not verified and some tests could not run.

## Results
- Main suite (Chromium): 254 PASS, 0 FAIL, 11 BLOCKED, 5 NOT TESTED.
- Firefox 162.0 (WebDriver): 21 PASS. WebKitGTK 2.52.6: 21 PASS. Failures: 0.
- Lighthouse, four pages: 100 in every category.
- Database: no structural errors; 1,500 history series match raw data (DATABASE-AUDIT.md).
- No known critical or high-severity bug.

## Found in this round
No new functional defect in the site. Changes are tests, data cross-checks and documentation.

## Unfinished, with reason and next step
| Item | Reason | Next step |
|---|---|---|
| Live GitHub Pages check | Not pushed from here; the live URL could not be fetched | Push, check the Actions tab, open the site on a phone |
| 8 Playwright Firefox/WebKit suites | Browser builds not downloadable | GitHub Actions can install them |
| Real Android/iOS devices, screen reader | Need hardware and a person | Owner or tester |
| Rich Results / schema.org validator | Web services not reachable | Run after deployment |
| Field Core Web Vitals, indexing, AI citations | Need a live site and weeks of data | Search Console |
| Trademark search, data licence legal review | No access; needs a professional | Owner |
| Meanings and origins accuracy | No per-record citation stored | Add sources; 180,440 rows have no meaning |

Safari on Apple devices is not the same as WebKitGTK on Linux. LICENSE text was deliberately not edited. Catalog-only name pages still exceed 1 s on a slow network.
