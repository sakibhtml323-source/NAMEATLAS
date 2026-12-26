> Historical report from an earlier release. Current results: `reports/v2.0.20/`.

# Performance report, 2.0.16
Lab measurement: Chromium, 360px screen, 4x CPU slowdown, local gzip server. These are not live GitHub Pages or real-phone figures.

"LCP" is when the largest content appears. Slow = 1.6 Mbps, 150 ms. 4G = 9 Mbps, 60 ms.

| Page | LCP slow | LCP 4G | 2.0.15 slow: transferred / network finished |
|---|---|---|---|
| Home | 0.94 s | 0.54 s | 158 KB / 1.7 s |
| Baby Names | 0.78 s | 0.46 s | 1,209 KB / 7.2 s |
| Finder | 0.80 s | 0.40 s | 1,207 KB / 7.2 s |
| Curated name page | 0.84 s | 0.42 s | 153 KB / 1.3 s |
| Catalog-only name page | 2.57 s | 1.07 s | LCP 2.58 s (unchanged) |

Baby Names and Finder now transfer about 255 KB within the first few seconds. The full index is then fetched in the background (about 1 MB compressed), so total data use is unchanged unless the visitor uses data-saver or 2G, or leaves early.

Not under 1 second: catalog-only name pages (they need two data files before showing the name).

## 2.0.17 Lighthouse 13 (default mobile profile, local gzip server)
| Page | Performance | LCP | CLS | TBT |
|---|---|---|---|---|
| Home | 100 | 1.3 s | 0 | 0 ms |
| Baby Names | 100 | 1.2 s | 0.019 | 30 ms |
| Name page (Aaron) | 100 | 1.2 s | 0 | 0 ms |
| Contact | 100 | 1.2 s | 0 | 0 ms |

These are lab figures, not real-user Core Web Vitals. A heap and listener check over 60 repeated filter and search actions showed no growth in listeners or memory. There are no raster content images to optimise.
