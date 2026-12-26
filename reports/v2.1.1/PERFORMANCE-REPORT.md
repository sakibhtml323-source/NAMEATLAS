# NameAtlas 2.1.1: PERFORMANCE-REPORT
Date: 2026-12-25 (release candidate, not deployed)

tests/perf.js, one local Chromium run (not a phone):

| | CPU x1 | CPU x4 |
|---|---|---|
| First card ms | 221 | 748 |
| Ready ms | 1959 | 3648 |
| Median search ms | 43 | 129 |
| Transfer KB | 4771 | 4771 |

Lighthouse, field Web Vitals, memory on a real device: NOT TESTED.
