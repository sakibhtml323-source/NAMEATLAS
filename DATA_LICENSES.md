# Data Licenses

| Source | License | Redistribution |
|--------|---------|----------------|
| US SSA National Baby Names | US Government work / CC0 (data.gov) | Yes |
| INSEE Fichier des prénoms | Licence Ouverte 2.0 | Yes with attribution |
| UK ONS-derived (OpenGenderTracking file) | Open Government Licence | Yes with attribution |
| Wiktionary given-name appendix lists (solvenium/names-dataset) | Wiktionary text is CC BY-SA; the packager's repository is MIT. NameAtlas offers the 44,438 Wiktionary-derived rows under **CC BY-SA 4.0** (v2.0.0 decision, cautious reading of ShareAlike) | Yes, with attribution to Wiktionary contributors and under the same licence |
| NameAtlas curated etymology notes | Project packaging of common-knowledge notes | Yes |

Always retain source attribution in `sources[]` / statistics manifest.

## Ownership

Site code, design and hand-curated entries: © 2026 NameAtlas (sakibhtml323-source) (sakibhtml323@gmail.com), GNU AGPL-3.0 License (18 nameatlas-curated records were also offered under MIT in 2.0.10) (see `LICENSE`).
Third-party datasets listed above are NOT relicensed; they keep their original licenses and attribution requirements.


## Reconciliation (2026-12-13)

Counted from records: 181,032 baby names, 739 with curated meanings (18 added from data/baby/names.json). "Curated"/"verified" is a project label: no per-record external citation is stored, so external verification status is NEEDS SOURCE.


## Open items

- Resolved in 2.0.10: the owner licensed the 18 `nameatlas-curated` records under MIT.
- "Curated profiles" (data/baby/names.json) and "names with a meaning" (739 in the full catalog) are different counts.

## v1.3.3 notes
- Counts: 181,032 unique spellings / 181,179 name+gender rows (generated figures: `data/statistics/catalog-stats.json`). Per source: SSA 103,564 rows (CC0/US-Gov), Wiktionary-derived lists 44,438 (now labelled `CC-BY-SA-4.0` in the records; the packaging repository is MIT), INSEE 21,103 (Licence Ouverte 2.0), UK ONS-derived 12,045 (OGL-UK), curated 29 (11 marked `curated`, 18 without a licence field, flagged `needs_review`).
- A record's `license` field names its primary source. When rows from several sources were folded together (390 folds), every source stays listed in `sources[]` and each folded row is kept whole in `source_history`, so attribution is not lost.
- The public attribution is on `pages/methodology.html`.
- Open questions that need the owner (and, for legal certainty, a lawyer): the Wiktionary-derived lists (packaged under MIT, but Wiktionary text is published under Creative Commons Attribution-ShareAlike), the exact version of the UK Open Government Licence, and the project licence itself (repository `LICENSE` is AGPL-3.0, the project says MIT). See `reports/LICENSE_REVIEW.md`.

## v2.0.0
- Wiktionary-derived rows (`source: wiktionary-appendix`, 44,438): attribution and ShareAlike are now stated on `pages/methodology.html`, in `THIRD_PARTY_NOTICES.md` and here. The per-record `license` strings in the data were **not** edited (original data preserved); this file and the methodology page are the licence overlay.
- Fonts are third-party OFL material, shipped with their licence texts (`THIRD_PARTY_NOTICES.md`). No data source or data file changed in v2.0.0 (the 27 `data/index/seg/*.tsv` files are a re-split of `search-names.tsv`, verified row for row).

## v2.0.16
- The `license` string of Wiktionary-derived records is now `CC-BY-SA-4.0` (it said `MIT`, which is the licence of the packaging repository https://github.com/solvenium/names-dataset, not of the Wiktionary text: https://en.wiktionary.org/wiki/Wiktionary:Copyrights). Only that string changed; names and other fields did not.
- This is a cautious labelling choice, not a legal opinion. Whether bare name lists attract copyright, and the exact UK Open Government Licence version for the ONS-derived file, are still unconfirmed.
