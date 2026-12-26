## 2.1.4 (2026-12-26) release candidate
- Search-style question headings and short answers on 9 tool pages; 5 clearer titles; popularity heading on name pages with history.

## 2.1.3 (2026-12-26) release candidate
- Added US birth-record history to 365 name pages and written guidance to 15 tool and hub pages (scripts/enrich_content.py).

## 2.1.2 (2026-12-25) release candidate
- Contact page: Open Email now works from a script; added Copy message.
- Generator and Pairing buttons stay disabled until data has loaded.
- Browse page explains its entry count.
- Light/dark/system theme button.
- Manifest file counts are computed; release ZIP built with make_release.py (UTF-8 names).
- Tests: device memory pinned, axe path relative, schema and Firefox smoke checks in CI.

## 2.1.1 (2026-12-25) release candidate
- Tests: navigation cancellations are recorded separately from failed requests (not yet run on WebKit under Playwright).
- CI: every browser suite runs even if an earlier one fails; results are kept as artifacts.
- Tests: reports are written atomically.

## 2.1.0 (2026-12-25) release candidate
- Added Firefox/WebKit workflow tests (tests/cross_engine.py) and a JSON-LD vocabulary check (tests/schema_check.py).
- Version labels updated. No application behaviour change from 2.0.20.

## 2.0.20 (2026-12-24)
- Data: 'Onaika_tei' shown as 'Onaika tei'; stray leading Arabic shadda removed from one name. IDs and record count unchanged.
- Tests: accessibility tests no longer depend on a hard-coded machine path for axe-core.
- Tests: fixed a teardown crash and a missing output folder crash.
- Left unchanged, unverifiable source entries: 'Roxan1' (id roxan1), '(א' (id name-259).

# NameAtlas 2.0.19 release candidate (2026-12-23)
- CI: the installability check (a Chromium-only call) is now skipped on Firefox and WebKit, where it would have failed the job.
- Pairing: a typed name is matched as a name before it is treated as an id.
- Checked from a fresh git clone: the static CI checks and suites pass; the deploy smoke test passes on the staged site.
- Not run: the workflow's Playwright Firefox and WebKit jobs (only GitHub can run them here).

# NameAtlas 2.0.18 release candidate (2026-12-23): fixes from the 2.0.17 code review
- B-01/B-02: an exact id now wins over another record with that name (baby and pet).
- B-03: search no longer merges different spellings (A'isha, Aïsha, Aisha).
- B-04: pet style filter ignores letter case. B-05: "Other" option for non A-Z first/last letters.
- B-06/N-06: statistics page has loading and error states. B-07: offline page is styled from any depth.
- B-09/S-05: staging excludes test reports, manifests and unused build data. B-11: audit.py fails CI on findings. B-12: stricter unit test.
- S-01: one first/last-letter rule in the browser. S-02: Apollo shows in Mythology. S-03, S-07, S-08, S-09, S-10, S-12, N-01, N-02, N-03, N-04 fixed.
- Tests: two regression tests added. V20-S02/S03/A01/A02 and RS-04 now search "Saoirse": "Sophia" now fills the list from the first segment, so no second step happens for it.

Not changed: B-08/N-05 (scripts/set_site_url.py already rewrites the 404 base); B-10 (GitHub Pages ignores _headers files); S-04 (cards already say "Meaning not yet verified"; no meanings invented); S-06 (two indexes serve different features); S-11 (data files left as they are, the browser normalises); S-13 (needs the root repository); S-14 (labelled release candidate).

# NameAtlas 2.0.17 (2026-12-23)
- Tests: added tests/cross_browser.py (real Firefox and WebKitGTK through WebDriver); db_audit.py now also checks every history series against the raw yearly files.
- Documentation: version references updated; final reports renamed and duplicates removed.
- No change to site pages' behaviour or to name data since 2.0.16.

# NameAtlas 2.0.16 (2026-12-23)
- Speed: Baby Names and Finder render from the small curated file first; the large search index loads afterwards (on demand for data-saver and 2G).
- Licence labels: Wiktionary-derived records now say CC-BY-SA-4.0.
- Search titles: origin and gendered pet pages use wording closer to how people search.
- New: scripts/db_audit.py and reports/DATABASE_INTEGRITY.json.
- Includes the 2.0.15 post-release fixes (contact form, generator scripts, dark-mode contrast).

# NameAtlas 2.0.15 (post-release fixes, 2026-12-23)
- Fixed: re-running scripts/seo_aeo_geo.py appended a second FAQ section to 227 pet-name pages, and its --check step (run by CI) failed on the shipped files.
- Fixed: scripts/enrich_hubs.py moved its text block on a second run.
- Reworded two claims ("verified names", "documented sources") on the generator and origins pages; no external citation is stored for curated records.
- Fixed: the contact form's "Open Email" button did nothing (blocked by the page CSP). Added a visible email link.
- Fixed: search results showed empty "· ·" separators for names without origin or meaning.
- Reworded "verified records" on the pairing page.
- Fixed: invalid aria-label on the history chart container (added role="group").
- Fixed: in dark mode the Contact page link on About and Privacy had too little contrast.
- No name data changed. LICENSE unchanged.

# NameAtlas 2.0.14
- Corrected remaining statements that project code is MIT (README, OWNERSHIP_AND_TRADEMARK, THIRD_PARTY_NOTICES, deployment guide). LICENSE unchanged.
- Added tests/release_checks.py and tests/release_browser_checks.py with JSON evidence in reports/.
- No name data or feature changes.

# NameAtlas 2.0.13
- Dark theme that follows the device setting; contrast checked with axe on 14 pages at 375px.
- Mobile: shortened clipped search placeholders; Name Finder header now has the Compare button and a labelled menu button.
- LICENSE is now the exact file from the GitHub repository (GNU AGPL-3.0), replacing the packaged MIT text; site notices updated. Third-party data licences unchanged.
- Added a Naming Guides hub and 15 guides on baby names, naming customs, statistics and pet names.

# NameAtlas 2.0.12
- Fixed: the 2.0.11 ZIP stored accented folder names without the UTF-8 flag; some extractors renamed them, so Solène, Océane, Clémence and Renée appeared to have no page. The release builder now checks the flag.
- Fixed: data_extra_audit.py reported four hyphenated names as wrong lengths. Length counts letters and marks only; no data changed.

## 2.0.11
- Removed the unused `data/baby/catalog-lite.json` (6 MB, referenced by nothing). Checked first: all 103,578 of its names exist in the shards, so no name is lost.
- Stale review and report files from earlier releases are no longer shipped.

## 2.0.10
- Owner decision: copyright line is now "NameAtlas (sakibhtml323-source)"; the 18 unlicensed project-curated records are MIT. Third-party data licences are unchanged.

## 2.0.9
- Fixed: 2.0.8 pages, llms.txt and llms-full.txt still said "data release 2.0.6"; regenerated, with a new --check in CI.
- Fixed: "similar names" answers included sibling/middle-name cards and could repeat a name.
- Fixed: non-ASCII sitemap URLs are percent-encoded.
- Restored deploy/ and tests/perf*.js, which documents still referred to.

## 2.0.8
Removed files (older entries below may still name them): ACCESSIBILITY_AUDIT.md, BROWSER_COMPATIBILITY.md, PERFORMANCE_AUDIT.md, SEO_AUDIT.md, REVIEW_RESPONSE.md, REPORT.md, RELEASE_REPORT.md, UNRESOLVED_ISSUES.md, KNOWN_LIMITATIONS.md, reports/evidence, reports/screenshots, reports/archive-v1.4.0, tests/style_diff.py, tests/style_snapshot.js.
- Cleanup: removed old audit reports, evidence files, unused dev tools and optional host configs; README updated. No page, feature or data removed.

## Earlier releases
## Changelog
## 2.0.7
- Fixed: regenerated stale pet-name pages (missing links between animals, review B-02).
- Fixed: offline.html font tags out of step (CI gate failed).
- Fixed: two-letter name links were 22px wide, below the 24px target size (WCAG 2.5.8).


## 2.0.1 (2026-12-20) - Fixes from the code review of 2.0.0
Item-by-item answer, including the claims that turned out wrong: `REVIEW_RESPONSE.md`. 251 automated checks PASS, 0 FAIL (Chromium); Firefox/WebKit NOT TESTED (see below).
Fixed:
- **Pet pages (B-01, B-02, B-03, S-03, S-06):** every one of the 414 pet records now has exactly one static page that shows exactly that record, with the four action buttons and its own id (70 old stubs had a copied id `apollo` and no buttons; 38 old `<name>-<animal>` alias pages saved ids that are not in the data). `data/pets/pages.json` maps record id -> page; `js/core.js` (`petUrl`, `petHitUrl`) and the static landing pages link by it; "Similar names" cards were re-pointed by meaning; the name page lists every animal with a link to that animal's own page. All noindex pet pages are their own canonical (an old alias URL points at the page of the same record). Pages come from `templates/pet-record.tmpl` via `scripts/pet_pages.py`; the old copy-an-existing-page code was removed from `scripts/pages.py`.
- **Search (S-01):** two swapped neighbouring letters (Jonh, Aaorn) now find the name; `near()` and `editDistance2()` are checked against a reference Damerau-Levenshtein on 6,000 random pairs. A 300-query property test re-proves that the segmented search stays identical to the full search (S-02).
- **Stylesheet data loss:** `scripts/inline_styles.py` deleted all CSS after its own block (found while regenerating; the v2.0.0 ZIP itself was intact). Fixed, with two regression checks (STYLE-1, STYLE-2).
- Small: empty gender class, silent `static-names.json` failure now warns, home page is precached for offline (N-01, N-04, N-05); the four accented baby pages write their id as plain characters (B-04 was not a bug: they always saved the right id).
Added:
- `scripts/stage_site.py`: the lean site for GitHub Pages (about 94 MB instead of about 151 MB; leaves out tests, reports, scripts and the 50 MB of raw per-year statistics and an unused 5.9 MB `catalog-lite.json`, all kept in the repository), with a check that every referenced file exists.
- `.github/workflows/ci.yml` (Chromium/Firefox/WebKit matrix, generated-file checks, staging check) and `.github/workflows/pages.yml` (lean publish + live smoke test); `tests/smoke_live.js` works against any URL. Neither workflow could be run here.
- Tests: unit 61, site audit 46 (PET-1..6, BABY-1..2, STYLE-1..2), new `tests/browser_v201.js` (8).
Still open: Firefox/WebKit (first CI run), real devices, live check, owner's legal name, AGPL vs MIT, trademark register.
Data: no row of any data file changed.

## 2.0.0 (2026-12-19) - Production engineering release
Every item below has an automated check (new suite `tests/browser_v200.js`, `tests/unit.js` V20-*, `tests/site_audit.py` FONT-* / LINK-2).
Changed:
- **Search index is segmented**: `data/index/seg/<letter>.tsv` (27 files, exact re-split of `search-names.tsv`). The header search fetches one segment (about 80 KB gzipped) and shows names that start with the text at once; the complete result follows in the background. With Save-Data, 2G or <= 2 GB memory it asks first ("Also search inside names (about 4 MB)"). Result for 50 test queries identical to the old full search. Measured (emulated Fast 3G): first result 22.9 s -> 5.9 s; JS heap 22.3 MB -> 4.2 MB for a common prefix. Rare names still download the rest in the background (+0.3 MB total).
- **Fonts self-hosted** (Cormorant Garamond, Inter; SIL OFL files and licence texts in `fonts/`). Google Fonts removed from 1,079 pages, CSP now `style-src 'self'; font-src 'self'`. Zero third-party requests.
- **PWA**: richer manifest (id, description, lang, categories, maskable icons, 3 shortcuts); offline notice ("saved pages may be older or incomplete"); "A new version is ready - Reload" notice on real service-worker updates (never on first install, never auto-reload); storage-full handling in the service worker; critical fonts precached.
- **Home page**: "Recently viewed" names (this device only, validated, clearable).
- **Design**: flat navy hero (no layered glows/meridian lines), lighter shadows, tighter hero spacing.
- **Legal / ownership**: `THIRD_PARTY_NOTICES.md`, `OWNERSHIP_AND_TRADEMARK.md`, footer on every page now separates code (MIT) from data licences; Wiktionary attribution + CC BY-SA 4.0 ShareAlike statement on the methodology page and in `DATA_LICENSES.md`.
- **Docs**: root-level `SECURITY.md`, `PRIVACY.md`, `SEO_AUDIT.md`, `PERFORMANCE_AUDIT.md`, `ACCESSIBILITY_AUDIT.md`, `DATA_QUALITY_REPORT.md`, `BROWSER_COMPATIBILITY.md`, `GITHUB_PAGES_DEPLOYMENT.md` (renamed from `DEPLOYMENT_GUIDE.md`), `RELEASE_REPORT.md`, `TEST_RESULTS.json`. v1.4.0 reports moved to `reports/archive-v1.4.0/` (not evidence for 2.0.0).
- Data release label 2.0.0 (2026-12-19). **No data row was added, removed or changed.**
Fixed:
- Low-contrast text on pet pages ("Listed for: cat, dog." 2.29:1) that axe-core could not see over the old gradient.
- Search dropdown: invalid ARIA (status rows and buttons inside `role="listbox"`); actions are now options reachable with the keyboard; announcements in a live region.
- Privacy page described `nameatlas_recent` as "recently viewed names" (it stores search words); now four keys described correctly.
- `tests/browser_lib.js` no longer ignores failed font requests; `tests/seo_aeo_geo.py` reads the release date from the generator instead of a hard-coded date; hygiene check no longer matches its own description.
Not done (see `KNOWN_LIMITATIONS.md`): Firefox/WebKit and real-device tests (blocked/unavailable), field INP, live deployment check, official trademark search, new search-intent pages, virtualized lists / Web Worker (not justified by measurement), splitting the curated profile data.

## 1.4.0 (2026-12-15) - SEO, AEO and GEO release
Added (each item has an automated test; see `tests/seo_aeo_geo.py`, `tests/browser_v140.js`, `tests/unit.js` V14-*):
- **SEO**: landing pages (origins, meanings, letters, SEO lists, pet lists) now link to the crawlable static pages (`name/<id>/`, `pet-name/<slug>/`) instead of the `noindex` dynamic detail page (2,624 links rewritten); the 574 name pages replace a weak `Article` block (no author/date) with `WebPage` + `DefinedTerm` + `FAQPage` + `BreadcrumbList`; answer-first meta descriptions; improved titles/descriptions on 20 core pages; `summary_large_image` cards, snippet-friendly `robots` meta, `og:locale`, `theme-color`; sitemap `<lastmod>` on every URL (only for pages that changed); the browse page keeps its static title on the unfiltered URL.
- **AEO (answer engines)**: visible answer-first Q&A on every name page and every indexable pet page, a quick answer on every landing page, a FAQ on the home page; every `FAQPage` question and answer is the visible text (tested). Home page `WebSite` + `SearchAction` (tested to really search), `Organization`, `Dataset` on the statistics page, `WebApplication` on the four tool pages, `CollectionPage` + `ItemList` on landing pages.
- **GEO (generative engines)**: `llms.txt` rewritten to the llms.txt layout; new `llms-full.txt` (all 574 curated names and all pet names with meaning/origin/pronunciation copied from the data); new `pages/ai-and-citation.html` (how to cite, how reliable, key facts); `robots.txt` names the main search and AI crawlers explicitly (see the hosting note in `KNOWN_LIMITATIONS.md`).
- **Search**: "Did you mean" suggestions (up to 2 typing mistakes, swaps included) when a search finds nothing or only weak matches; recent searches (on this device only, validated, clearable); recommendations in empty states.
- **Data**: `scripts/validate_data.py` (exit 1 on critical errors, `--report`, `--self-test`) and a generated data-quality report.
- **Tests**: new SEO/AEO/GEO suite (27 checks), 10 real-browser checks, 4 unit checks, 2 validator checks; axe-core scan re-enabled.
Fixed:
- 22 landing pages said e.g. "71 names" but showed only the first 60 with no way to the rest; they now say "Showing the first 60 of 71" and link to the filtered browse page.
- Claims the data cannot support ("documented linguistic sources", "established onomastic sources", "verified meanings") were removed from about 60 pages, the about page and `core.js`. Curated meanings are owner notes without per-record citation, and the pages now say so.
- Browser tests hard-coded the release number in cache names; they now read `VERSION` and also test the real 1.3.3 -> 1.4.0 cache upgrade.
- `scripts/set_site_url.py` did not cover `llms-full.txt`.
- Stale v1.3.3 reports removed from the package (they remain in the original v1.3.3 zip) so they cannot be mistaken for evidence.
Not changed: data (181,179 rows, unchanged), ids, URLs, existing features.

## 1.3.3 (2026-12-15) - production hardening
Fixed (each has a regression test; the key ones also fail on v1.3.2 - see `reports/REGRESSION_TESTS.md`):
- **Detail pages / compare**: 1,529 ids (names stored in the `OTHER` shard, e.g. `'Abd al-Rahman`) showed "Name not found"; the compare page silently dropped any name not in the 3,310 curated profiles; "similar names" silently dropped names that exist only in the full catalog.
- **Loading**: one shared request per data file (duplicate/concurrent fetches removed), shard and index failures are surfaced (role=alert + Retry, "Could not load" instead of "Name not found"), invalid JSON / wrong shape rejected, search says when results may be incomplete.
- **Security**: `escapeHtml` now escapes quotes (attribute-safe); every dynamic `href` escaped; **`'unsafe-inline'` removed from `style-src`** (16,940 inline style attributes converted to 41 generated classes; computed styles of 27,106 elements verified identical); strict CSP hashes regenerated by `scripts/csp_hashes.py`.
- **Service worker**: precache no longer evictable (was removed after 150 other pages were cached), versioned static/runtime caches, `?query` pages cached under their file, version from one `VERSION` file.
- **Data**: stale `startsWith`/`length` of trimmed names corrected; `length` defined as letters only; merge log made cumulative (390 entries, was 25); RELEASE_MANIFEST/statistics manifest/README/llms.txt/homepage counts regenerated from one script (`scripts/stats.py`); homepage "2.7M" observations corrected to 2.8M (2,765,578).
- **Generators** no longer return unrelated names when filters match nothing; pet data is no longer reordered in place.
- **Accessibility**: header icon links have names, heading order fixed on 82 pages, keyboard-reachable scroll regions, 24px breadcrumb targets, underlined footer link; axe-core (WCAG 2.2 A/AA tags) reports 0 violations on 15 pages at 390 and 1280px.
- **Canonical URL case**: all canonical, sitemap, robots, security.txt and 404 base paths now use `/NAMEATLAS/` (v1.3.2 used `/nameatlas/`, which did not match the repository URL; the 404 page would have lost its stylesheet).
- **Attribution**: the methodology page now credits the UK ONS-derived list and the Wiktionary-derived lists.
Improved: search about 3x faster (93 -> 34 ms median, desktop), filters faster, first/last-letter and ending-letter filtering for the whole catalog, theme/syllable scope notice, comparison/favourites storage centralised (`clearFavorites`, `clearCompare`), Open Graph tags on all indexable pages.
Removed: unused `search()`, `advancedSearch()` and `js/config.js`; stale `tests/browser.py` and `tests/run_all.sh` (replaced by `tests/run_all.py` and the Playwright suites).
Added: `scripts/stats.py`, `csp_hashes.py`, `inline_styles.py`, `page_hygiene.py`, `stamp_version.py`, `checksums.py`, `make_release.py`; complete test suites (`tests/`); `deploy/` header examples; `.gitattributes`.

## 1.3.2
- Browse/finder cover the full catalog; trailing-hyphen names cleaned; load errors shown; origin list from data; escaping, shuffle and count fixes.

## 1.3.1 (2026-12-13)
- Full-catalog search and Bengali matching; 365 duplicate rows merged.
- 70 missing pet pages added; portable 404 and site-URL script; test suite.
- Documentation counts updated.

## 1.2.0 — 2026-11-29 (AAA final completion)
- Search: accent/case/whitespace-insensitive (`fold`), alternative spellings, accented/non-Latin initials (OTHER shard) searched.
- Added Share (native sheet → copy link) on name and pet-name pages; `copyText` helper handles denied/unavailable clipboard.
- SEO: og:url / og:site_name / twitter:card on indexable pages; index policy (43 template-only pet pages noindex + removed from sitemap); heading hierarchy fixed without visual change.
- Tests: journeys.py (33 tests), crawl widened to 10 widths incl. 412 and 1024.
- Reports renamed/regenerated (FINAL_AUDIT_REPORT, TEST_REPORT, DATA_AUDIT_REPORT, …) and RELEASE_MANIFEST.json added.

## 1.1.0 — 2026-11-29 (final QA)
- Origin-filter crash fixed; 404 deep-path assets; mojibake repair (3,752 names); header overflow ≤375px; mobile menu keyboard/focus; keyboard search; homepage ≈823 KB → ≈99 KB; privacy policy accuracy; sitemap/robots fixes. Details in `archive/` notes and docs/BUG_LIST.md.

## 1.0.0
- Initial AAA release.
