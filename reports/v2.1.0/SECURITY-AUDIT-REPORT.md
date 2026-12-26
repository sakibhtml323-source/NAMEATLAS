# NameAtlas 2.1.0: SECURITY-AUDIT-REPORT
Date: 2026-12-25

- 63 innerHTML/insertAdjacentHTML lines in index.html, pages/*.html and js/core.js scanned by script for unescaped interpolations; the 15 flagged were read by category (page numbers, letters, fixed strings, years) with no user-controlled value identified. Values built in other statements were not traced.
- 2.0.20 hostile-input probe: 80 page loads, nothing executed. Firefox and WebKit: hostile search text inert.
- Not done: dependency scanner, fuzzing, third-party penetration test.
