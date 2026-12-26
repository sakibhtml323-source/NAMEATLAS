# NameAtlas 2.0.20: security

Date: 2026-12-24

Pattern count in js/ and sw.js: eval( 0, new Function 0, innerHTML 11.

The security-related checks inside the automated suites passed. NOT DONE in this round: line-by-line review of each innerHTML use, a dedicated XSS or fuzzing pass, and a third-party scanner. No security code was changed.

## Added check
Hostile strings were placed in query parameters, the URL hash and localStorage across index and pages/*.html (80 page loads): no script ran and no element was injected. This is a limited probe, not a line-by-line review of the page scripts.
