# NameAtlas 2.0.20: data quality

Date: 2026-12-24

- Name+gender rows: 181,179. Unique spellings: 181,032 ignoring case, 181,034 case-sensitive.
- 181,204 is the old manifest figure; the current manifest says 181,179.
- 390 folded records: 181,179 + 390 = 181,569 (arithmetic from the stored reconciliation file; merge history not re-derived).
- 25 curated profiles "missing": all 25 names exist in the catalog under another gender class. Not orphaned; unchanged.
- 200 of 3,310 profiles differ between origin and language (e.g. Hebrew / English). Read as root vs. usage language; not checked record by record; unchanged.
- One digit name (Roxan1) and one "(א" remain. Lowercase names found by this audit: 6 (ilo, io and four in non-Latin scripts). All-capital names: 76, largely initials and Latin forms; unchanged.
- The brief's figures of 163 lowercase and 48 uppercase did not match this method. The 5,876 variant groups were not rechecked.
- Meanings have no per-record external citation; profile pages say so.
- scripts/db_audit.py exited 0 before the two name edits. Data tests pass after them.
