# Security (v2.0.17)

## Reporting a vulnerability
Use the contact in `.well-known/security.txt` (published at `/.well-known/security.txt`). Please describe the page, the steps and the browser; do not include other people's data. There is no bug bounty.

## What the site is
A static site served by GitHub Pages: no server code, no database, no accounts, no cookies, no API keys, no secrets in the repository. The attack surface is the browser: the pages, `js/core.js`, `sw.js` and what the browser stores.

## Controls in this release (all checked by tests)
| Control | How it is enforced / tested |
|---|---|
| Content Security Policy on every page (meta tag): `default-src 'self'; script-src 'self' + one hash per inline script; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` | `scripts/csp_hashes.py --check` (hashes match every inline script); `tests/site_audit.py` |
| **No third-party host at all** (v2.0.0 removed Google Fonts; CSP no longer allows it) | site audit LINK-2, FONT-1/2/3; browser test V20-F01 asserts zero third-party requests on 8 pages |
| Safe DOM rendering: user and stored text is escaped or set with `textContent`; no `eval`, no `document.write` | `tests/browser.js` BR-23 replaces every data field with an XSS payload: nothing executes on 12 pages; `V20-R02` for "recently viewed" |
| localStorage reads are validated and failures are tolerated (favourites, compare, recent searches, recently viewed) | unit V14-03, V20-U09/U10 |
| External links carry `rel="noopener"`; no `javascript:` URLs | site audit SEC-4 |
| Service worker scope is the project folder; same-origin GET only; storage-full is handled (oldest half evicted, retry once) | `tests/browser_resilience.js`, unit V20-U08 |
| Input handling: search text is only ever compared and escaped, never executed or inserted as markup; recently-viewed entries must match `^(name\|pet-name)/<slug>/$` and a name of at most 60 characters (the search box itself has no length limit) | unit tests V20-U09/U10, BR-23 |
| No dependency: the site ships no library; test tools (Playwright, axe-core, Lighthouse) are not shipped | `THIRD_PARTY_NOTICES.md` |

## Findings of this audit
- No critical or high finding in the tested flows.
- Fixed: Google Fonts third-party request (privacy leak of the visitor's IP to Google; also widened the CSP). Fixed: privacy text that misdescribed a stored key.
- **Cannot be fixed on GitHub Pages (not hidden):** custom HTTP response headers. `frame-ancestors` (clickjacking protection), `Strict-Transport-Security`, `X-Content-Type-Options` and `Permissions-Policy` headers cannot be set (no `referrer` meta tag is used either, so the browser default applies); a `<meta>` CSP ignores `frame-ancestors`. GitHub Pages does serve HTTPS. If these headers matter, host on Netlify/Cloudflare Pages with `deploy/_headers`.
- `robots.txt` crawler rules for a project site are ignored by crawlers (only the root of the domain counts).

## Not tested
Penetration test by a human, dependency scanning of a live deployment, the live GitHub Pages headers.
