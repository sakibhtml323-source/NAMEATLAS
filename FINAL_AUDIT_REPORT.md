> Historical report from an earlier release. Current results: `reports/v2.0.20/`.

# Final audit, v2.0.15
Verdict: PASS WITH LIMITATIONS (test results: {'PASS': 14, 'FAIL': 0, 'BLOCKED': 1, 'NOT TESTED': 1}).

## Fixed
- Manifest file count (was 2,990); stale release labels.
- Stale 574 / 18-missing-licence / v2.0.0 statements in current documents; added term definitions.
- Thin content expanded on name, hub, pet and guide pages.

## Remaining
- Only listed documents and patterns were reconciled, not every line. The UK OGL version and Wiktionary licence questions stay unresolved.
- 99.59% of catalog names have no recorded meaning or origin; "verified" flags on curated records are not external citations.
- No per-record source verification, performance measurement or live deployment check.
- Firefox/WebKit blocked; Android and screen reader untested.
- Git history was not in the ZIP, so it could not be verified; no git command was run.

## Deploy
Local: `python3 -m http.server` from a folder containing the site as `NAMEATLAS/`, then open /NAMEATLAS/. GitHub Pages: copy these files over your existing clone (keep .git), commit, push; see GITHUB_PAGES_DEPLOYMENT.md.

## Guides, batch 3
- All 15 guides now carry added article text. Chromium suites passed.

## Post-release fixes (2026-12-23)
- Fixed: scripts/seo_aeo_geo.py duplicated the FAQ on 227 pet pages when re-run; its --check step failed on the shipped files.
- Fixed: scripts/enrich_hubs.py was moving its block on re-run.
- Reworded "verified names" and "documented sources" claims (generator and origins pages).
- Re-run: 254 PASS, 0 FAIL, 11 BLOCKED, 5 NOT TESTED (Chromium with axe-core 4.10.3; Firefox/WebKit not installable here; live site not checked).
- Control-by-control browser pass found and fixed: contact form blocked by CSP; empty separators in search results; one more "verified records" claim.
- Final pass: dark-mode contrast fixed on About/Privacy; clean-room unzip, static checks, list filters and dark-mode axe scan (49 pages) rerun; 254 PASS, 0 FAIL.
