> Superseded in 2.0.14: project code is GNU AGPL-3.0 (root LICENSE). The text below is a historical record.

> v2.0.0 note: still no data source or data file changed. What changed: (1) Google Fonts is gone, the two fonts are self-hosted under the SIL OFL with licence texts (`THIRD_PARTY_NOTICES.md`); (2) the Wiktionary-derived rows now carry an explicit CC BY-SA 4.0 attribution/ShareAlike statement (cautious choice, owner and lawyer to confirm) instead of resting only on the packager's MIT label; (3) the page footers separate code (MIT) from data licences. The AGPL-vs-MIT repository conflict and the missing owner legal name are still open: `OWNERSHIP_AND_TRADEMARK.md`.

> v1.4.0 note: no data source, data file or licence changed in this release, so the v1.3.3 review below still applies unchanged. The decisions it lists are still open and belong to the owner.

> 2.0.10: the owner licensed the 18 unlicensed `nameatlas-curated` records under MIT, under the project/account name. Counts below that mention them are historical.

# Licence review (v1.3.3) - facts for the owner; this is not legal advice

## What the data says (computed from all 181,179 records)
| `source` | Records | Recorded licence | Attribution on the site |
|---|---|---|---|
| ssa | 103,564 | CC0 / US Government work | yes (methodology page) |
| wiktionary-appendix | 44,438 | `MIT` (as packaged by solvenium/names-dataset) | **added in this release** (was missing) |
| insee | 21,103 | Licence Ouverte 2.0 | yes |
| uk-ons-derived | 12,045 | OGL-UK | **added in this release** (was missing) |
| nameatlas-curated | 29 | `curated` (11) / none (18, flagged `needs_review`) | n/a (own work) |

- Multi-source records: 390 rows were folded into others; 389 of them came from a different source and licence than the surviving record. The surviving record's `license` names its primary source only; **all sources remain listed in `sources[]` and the folded row is kept whole in `source_history`**, so no attribution is lost.
- `DATA_LICENSES.md` and `DATA_SOURCES.md` were corrected (stale totals "104,039", references to files that do not exist).

## Open items that need an owner decision
1. **Project licence conflict.** The GitHub repository was created with an **AGPL-3.0** `LICENSE` (661 lines). The project, `README`, `DATA_LICENSES.md` and every page footer say **MIT** (the archive ships an MIT `LICENSE`). Pushing the release replaces the repository file with MIT. Nothing was changed silently: decide which licence you want, then make `LICENSE`, the footer text and the README agree.
2. **Wiktionary-derived lists (44,438 names).** Recorded as MIT because the packaging repository is MIT. Wiktionary's own text is published under Creative Commons Attribution-ShareAlike. A list of names is largely factual, but whether ShareAlike obligations reach the derived dataset is a legal question. The site now credits Wiktionary and the packager; take legal advice if you plan commercial resale of the dataset.
3. **UK list.** Recorded as `OGL-UK` without a version; the exact Open Government Licence version and the upstream (ONS via OpenGenderTracking) should be confirmed. The page carries the standard attribution sentence without a version number.
4. Resolved in 2.0.10 (historical): the 18 curated records were licensed MIT. Current missing_license is 0.
5. **Google Fonts** are loaded from Google's servers (disclosed on the privacy page); self-hosting would remove the third-party request (not done).
6. SSA data are suppressed below 5 occurrences and cover US applications only (already stated on the methodology page).

## Obligations that are met
Attribution text on `pages/methodology.html`; `sources[]` retained per record; third-party datasets are not relicensed (`DATA_LICENSES.md`); no data was fabricated or relabelled.
