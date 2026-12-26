# NameAtlas Database Architecture

## Design goals
- Static hosting (GitHub Pages, python -m http.server, Termux)
- Never load the full statistical layer into mobile browser memory
- Preserve curated etymology and unique-name search

## Layers

### 1. Unique name catalog (search / generators)
- Path: `data/shards/baby/{a-z|other}.json`
- Count: **181,032** unique human spellings
- Detail pages load one shard on demand (`NameAtlas.getBabyById`); names starting with a quote mark, an accent or a non-Latin letter are in the `OTHER` shard even when their id starts with A-Z.
- Search and Browse load `data/index/search-names.tsv` (id, name, gender, origin per row; about 1 MB gzipped) once per visit.
- `length` = letters and combining marks only (spaces, hyphens and apostrophes do not count); `startsWith`/`endsWith` follow the trimmed name; unknown meaning/origin are stored as `null`.

### 2. Pet catalog
- Path: `data/pets/*.json`
- Count: **414** pet-name entries (297 unique names; 81 names are used for more than one animal)

### 3. Statistical observations (name × year × sex × count)
- Path: `data/statistics/ssa/{year}.json`, `data/statistics/insee/{year}.json`
- Count: **2,765,578** year-sex-name rows (SSA 1880-2023, INSEE 1900-2021)
- Load **one year file at a time** for charts / popularity history
- Not loaded by default homepage search

### 4. Indexes & metadata
- `data/index/meta.json` — counts and strategy
- `data/statistics/manifest.json` — year file index
- `data/sources/` — license and import logs

## What is NOT done
- Generating millions of HTML pages
- Inventing names or meanings
- Claiming 10,000,000 unique spellings

## Terms
- Unique name spelling: one distinct spelling. Name+gender record: a spelling for one gender label.
- Curated profile: a record with written profile fields. Curated SEO record: a record with its own page.
- Statistical observation: one count for a name in a source and year. Merged record: one entry combining source rows, keeping their history.
- Pet-name record: a name for one animal type. Unique pet name: one distinct spelling among them.

## Loading order (2.0.16)
Browse and Finder pages render from `data/baby/names.json`, then fetch `data/index/search-names.tsv` in the background (only on user action for data-saver or 2G).
