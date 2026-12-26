> Historical report from an earlier release. Current results: `reports/v2.0.20/`.

# Security audit (limited, static scan)
- No eval/new Function/document.write matches in js or sw.js.
- 11 innerHTML uses in js: covered by the existing XSS tests, not re-reviewed line by line.
- No key or token pattern matched; no external script tags in HTML.
- CSP hashes check passes.
Not done: manual penetration testing, full review of service worker and import handling.

## 2.0.16 review (2026-12-23)
HTML sinks in js/, pages/ and sw.js were listed with grep and the interpolated values checked: dynamic text goes through escapeHtml or renderNameCard; the rest are fixed strings or numbers. The hostile-data and hostile-URL browser tests pass. No critical or high issue found. This is a self-review, not an independent penetration test. CSP on GitHub Pages is delivered by meta tag only.

## 2.0.17
Checked: redirect sinks (only the search result link and the mailto contact form), no target=_blank or window.open, CSP on every page, no third-party hosts, no runtime dependencies (so no dependency audit applies to the site). Hostile input and hostile data tests pass. This is a self-review, not a penetration test, and does not show the site is 100% secure.
