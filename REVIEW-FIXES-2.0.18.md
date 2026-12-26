# NameAtlas 2.0.18 release candidate (2026-12-23): fixes from the 2.0.17 code review
- B-01/B-02: an exact id now wins over another record with that name (baby and pet).
- B-03: search no longer merges different spellings (A'isha, Aïsha, Aisha).
- B-04: pet style filter ignores letter case. B-05: "Other" option for non A-Z first/last letters.
- B-06/N-06: statistics page has loading and error states. B-07: offline page is styled from any depth.
- B-09/S-05: staging excludes test reports, manifests and unused build data. B-11: audit.py fails CI on findings. B-12: stricter unit test.
- S-01: one first/last-letter rule in the browser. S-02: Apollo shows in Mythology. S-03, S-07, S-08, S-09, S-10, S-12, N-01, N-02, N-03, N-04 fixed.
- Tests: two regression tests added. V20-S02/S03/A01/A02 and RS-04 now search "Saoirse": "Sophia" now fills the list from the first segment, so no second step happens for it.

Not changed: B-08/N-05 (scripts/set_site_url.py already rewrites the 404 base); B-10 (GitHub Pages ignores _headers files); S-04 (cards already say "Meaning not yet verified"; no meanings invented); S-06 (two indexes serve different features); S-11 (data files left as they are, the browser normalises); S-13 (needs the root repository); S-14 (labelled release candidate).
