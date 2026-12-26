# GitHub Pages deployment (v2.0.17) - GitHub Pages (static, no backend, no paid service)

Target: repository `sakibhtml323-source/NAMEATLAS` (public), branch `main`, folder `/ (root)`, URL **https://sakibhtml323-source.github.io/NAMEATLAS/** (case-sensitive path).

## 1. Before you publish
```
python3 scripts/stats.py --check && python3 scripts/build_search_segments.py --check && python3 scripts/selfhost_fonts.py --check && python3 scripts/csp_hashes.py --check && python3 scripts/stamp_version.py --check && python3 scripts/checksums.py --check
node tests/unit.js && python3 tests/data_tests.py && python3 tests/site_audit.py && python3 tests/seo_aeo_geo.py && python3 scripts/validate_data.py     # fast suites, no browser needed
python3 tests/ghpages_server.py 8765                                                  # then open http://127.0.0.1:8765/NAMEATLAS/
```
All canonical URLs, the sitemap, robots.txt, security.txt and the 404 page are already set for `https://sakibhtml323-source.github.io/NAMEATLAS/`. If you rename the repository or use a custom domain, run `python3 scripts/set_site_url.py <new url>` and re-run the checks.

## 2. Publish
1. Unzip `NAMEATLAS-v2.0.17-FINAL.zip`; the project root is the archive root (no wrapper folder). Keep the dotfiles `.nojekyll` and `.gitattributes`.
2. Put the files at the root of the repository and push to `main`:
```
git clone https://github.com/sakibhtml323-source/NAMEATLAS && cd NAMEATLAS
# copy the unzipped files over the clone (replace everything except .git), then:
git config user.name "<your name>" && git config user.email "<your email>"
git add -A && git commit -m "NameAtlas 2.0.17" && git push origin main
```
Authenticate with your own GitHub login or a personal access token held by your Git credential manager - never put a token in a file or a command line.
3. Settings > Pages > Source: *Deploy from a branch* > `main` / `/ (root)` > Save (already enabled for this repository). The empty `.nojekyll` file stops GitHub from running Jekyll over the site.
4. **Licence:** the package ships the repository's AGPL-3.0 `LICENSE` unchanged.

## 3. Verify after publishing (nothing here is done by the build)
- Network tab on `/`: **no request leaves the site** (v2.0.0 self-hosts its fonts; there must be no `fonts.googleapis.com` or `fonts.gstatic.com`). Type `Mar` in the search: one small `data/index/seg/m.tsv` request, not the 3.9 MB `search-names.tsv`.
- Open `/`, `/pages/baby-names.html` (wait for the full count), `/pages/name.html?id=abd-al-rahman-2`, `/name/aarav/`, `/pet-name/zeus/`, and a missing URL such as `/nope` (styled 404 page with HTTP 404).
- DevTools console: no errors; Application > Service Workers: `sw.js` activated; Application > Cache Storage: `nameatlas-2.0.17-static` and `-runtime`.
- Go offline and reload a page you visited; open a page you did not visit (offline page appears).
- `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, `/manifest.webmanifest` load, and `/pages/ai-and-citation.html` opens.
- Search tests on the live site: open `/pages/baby-names.html?q=aaron` (must list Aaron); type `Aaorn` in the home search (must offer "Aaron").
- Search Console: add the property, submit `https://sakibhtml323-source.github.io/NAMEATLAS/sitemap.xml`, inspect `/name/aaron/` and check that the page is indexable. Bing Webmaster Tools: the same. Run Google's Rich Results Test and the schema.org validator on `/`, `/name/aaron/`, `/origins/hebrew.html` and `/pages/statistics.html` (not possible in the build environment).
- Wait a few weeks, then read the Search Console performance report; nothing in this package can promise rankings or AI citations.

## 4. Custom domain
Add a `CNAME` file containing the domain, set the DNS records GitHub documents, run `python3 scripts/set_site_url.py https://your.domain/`, re-run section 1, publish. At a domain root, `robots.txt` becomes effective.

## 5. Updates and rollback
- Data: edit the source files, then run the maintenance pipeline listed in `README.md`; `python3 scripts/stats.py --check` must pass. Bump `VERSION` and run `scripts/stamp_version.py` so browsers drop the old service-worker caches.
- Rollback: `git revert <commit>` and push (or re-upload the previous release ZIP); Pages rebuilds in a minute or two. Service workers fetch network-first, so visitors get the reverted files on their next online load.

## 6. Hosts that can send headers
GitHub Pages cannot. On Netlify or Cloudflare Pages copy `deploy/_headers` to the site root; for nginx see `deploy/nginx.conf.example`. This adds `frame-ancestors 'none'` (clickjacking), HSTS, `nosniff`, Referrer-Policy and Permissions-Policy.

## 7. What the site contacts
Only its own origin (fonts are self-hosted from `fonts/`; no third-party host is contacted). No analytics, ads, trackers or cookies; favourites and comparison live in the browser's `localStorage`.

## 8. robots.txt for AI and search crawlers (project-site caveat)
Crawlers read `robots.txt` only at the **domain root**. The site is served from `https://sakibhtml323-source.github.io/NAMEATLAS/`, so `/NAMEATLAS/robots.txt` is ignored. The root file belongs to the repository named `sakibhtml323-source.github.io` (a different repository from this one). To make the crawler groups effective, copy the `User-agent` groups from this package's `robots.txt` into that repository's root `robots.txt` and add the line `Sitemap: https://sakibhtml323-source.github.io/NAMEATLAS/sitemap.xml`. All groups allow crawling; to stop a particular crawler later, give it its own group with `Disallow: /`. Which crawlers may use your content is your decision.

## 9. Lean publish, CI and smoke test (v2.0.1)
- **Option A (simple):** publish the repository root ("Deploy from a branch", `main`, `/`). Works; the site is about 151 MB.
- **Option B (recommended):** Settings -> Pages -> Source = **GitHub Actions**. `.github/workflows/pages.yml` runs `scripts/stage_site.py` (publishes about 94 MB: no tests, reports, scripts, raw per-year statistics; every file the pages reference is verified to be present), deploys, then runs `tests/smoke_live.js` against the live URL. The omitted files stay in the repository.
- **CI:** `.github/workflows/ci.yml` runs the generator checks, the unit/data/site/SEO suites and the browser suites in Chromium, Firefox and WebKit. Read the Firefox and WebKit jobs on the first run: they were not run before.
- **Smoke test by hand:** `node tests/smoke_live.js https://sakibhtml323-source.github.io/NAMEATLAS/` (needs Playwright). It also prints which security headers the live host really sends (information only; GitHub Pages cannot send custom ones).

## Upgrading to 2.0.17
Copy the release files over the repository (keep `.git`), delete `reports/fail-*.log` if present, push, check the Actions tab, then submit `sitemap.xml` in Google Search Console.
