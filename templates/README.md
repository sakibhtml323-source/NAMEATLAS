# templates/

`pet-record.tmpl` (an extension no page script globs) is the page shell for the noindex pet record pages that `scripts/pet_pages.py` generates (one page per pet record that has no full page of its own). Tokens: `{{TITLE}} {{DESC}} {{CANON}} {{NAME_JSON}} {{ID_JS}} {{NAME_JS}} {{MAIN}}`. It was cut from a real page and `tests/site_audit.py` (PET-6) proves that rendering it with that page's own values gives back that page's bytes, so the shell cannot drift unnoticed. Header, footer and CSP are part of the shell; `scripts/csp_hashes.py` recomputes the script hashes.
