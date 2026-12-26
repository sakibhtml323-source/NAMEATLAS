# Third-party notices (NameAtlas v2.0.15)

NameAtlas ships **no third-party JavaScript or CSS library**: `js/core.js`, `sw.js` and `css/styles.css` are the project's own code (GNU AGPL-3.0, see `LICENSE`).
The items below are the third-party material that *is* in the package or the data. This file is a notice, not legal advice.

## 1. Fonts (shipped in `fonts/`, referenced from `css/styles.css`)

| Font | Copyright | Licence | Files |
|---|---|---|---|
| Cormorant Garamond (500, 600, 700, 500 italic) | Copyright 2015 The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) | SIL Open Font License 1.1 - `fonts/OFL-Cormorant-Garamond.txt` | `fonts/cormorant-garamond-latin*-*.woff2` |
| Inter (variable, weight 100-900) | Copyright 2016 The Inter Project Authors (github.com/rsms/inter) | SIL Open Font License 1.1 - `fonts/OFL-Inter.txt` | `fonts/inter-latin*-wght-normal.woff2` |

Obtained as WOFF2 files from the npm packages `@fontsource/cormorant-garamond` and `@fontsource-variable/inter` (see `fonts/README.md` for the versions). The fonts are not modified and not renamed; the licence texts travel with the files, as the OFL requires. In v1.4.0 these fonts were loaded from Google Fonts; they are now served from this site, so no font request goes to a third party.

## 2. Data (shipped in `data/`)

| Source | What NameAtlas uses | Licence / terms | Obligation |
|---|---|---|---|
| US Social Security Administration (SSA) national baby names | 103,564 name+gender rows; yearly counts | US Government work, published as CC0 on data.gov | none; attribution kept anyway |
| INSEE, Fichier des prénoms (France) | 21,103 rows | Licence Ouverte / Open Licence 2.0 | attribution: "Source: Insee" |
| UK name list derived from Office for National Statistics data, via the OpenGenderTracking file | 12,045 rows | Open Government Licence (version to be confirmed - see open items) | attribution: "Contains public sector information licensed under the Open Government Licence" |
| Wiktionary given-name appendices, as packaged in the open-source `solvenium/names-dataset` (MIT) | 44,438 rows (`source: wiktionary-appendix`) | Wiktionary text: Creative Commons Attribution-ShareAlike (CC BY-SA). The packaging repository is MIT. | **attribution to Wiktionary contributors and ShareAlike**: these rows are offered under CC BY-SA 4.0 (`DATA_LICENSES.md`, `pages/methodology.html`). The MIT licence of the packager does not remove this. |
| NameAtlas curated notes | 29 rows and the curated profile text | written by the project owner (AGPL-3.0; the 18 `nameatlas-curated` records were also offered under MIT in 2.0.10) | none |

Every record keeps its source(s) in `sources[]`; rows folded together keep the folded row in `source_history`, so attribution is not lost. Nothing in the data was relabelled or relicensed by this release; `tests/data_tests.py` and `scripts/validate_data.py` check the data files.

## 3. Test-time tools (NOT shipped, NOT part of the site)

Used only to test the project on a developer machine: Playwright (Apache-2.0), axe-core 4.14.1 (MPL-2.0, loaded from `node_modules`, never copied into this package), Python 3 and Node.js standard libraries. They are not included in the ZIP and add nothing to the site.

## 4. Open items for the owner (not decided by the engineer)

1. Exact Open Government Licence version for the UK list.
2. Whether a lawyer agrees that offering the Wiktionary-derived rows under CC BY-SA 4.0 (the cautious choice made here) is the right call; this release chose the cautious option rather than ignore ShareAlike.
3. Resolved in 2.0.10 (historical): the 18 curated records were licensed MIT by the owner. Current missing_license is 0.

From 2.0.16 the per-record `license` field of Wiktionary-derived rows reads `CC-BY-SA-4.0`.
