# NameAtlas 2.0.20: performance

Date: 2026-12-24

Single local run of tests/perf.js in Chromium (not a real phone):

| | CPU x1 | CPU x4 |
|---|---|---|
| DOMContentLoaded ms | 65 | 332 |
| First card ms | 222 | 699 |
| Ready ms | 1881 | 3625 |
| Median search ms | 46 | 131 |
| Transfer KB | 4771 | 4771 |

Slow 3G search, simulated: about 22.6 s with an uncompressed test server, about 4.7 s with gzip in a temporary copy. Live compression not verified; perf_search.js did not complete in the time limit. No performance code changed. Field Core Web Vitals: NOT TESTED.
