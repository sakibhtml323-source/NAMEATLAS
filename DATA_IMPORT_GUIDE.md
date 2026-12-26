# Import Guide

## Existing pipeline
1. SSA: `data/sources/ssa-names.zip` → unique catalog + `data/statistics/ssa/{year}.json`
2. INSEE: national CSV zip → unique merge + `data/statistics/insee/{year}.json`
3. Rebuild unique shards after merge: `python3 scripts/build.py` (idempotent; merges same name+gender, rebuilds `data/index/search-names.tsv`, then runs `scripts/stats.py --write`)
4. Run `python3 tests/data_tests.py` - it must pass before release

## Rules
- Document license before import
- Do not invent meanings for frequency-only rows
- Deduplicate unique catalog by normalized name
- Keep observation rows even when name already in catalog (they are different record types)

- Never hard-code a changing total in any file: add the place to the registry in `scripts/stats.py` instead.
- Unknown meaning/origin must be stored as `null`, never as placeholder text (a test enforces it).
- Ids and slugs are never rewritten when a name is cleaned; the old id stays resolvable through `merged_ids`.
