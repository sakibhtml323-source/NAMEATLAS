# NameAtlas 2.1.0: BUILD-AND-DEPLOYMENT-GUIDE
Date: 2026-12-25

No build step is needed to serve the site.
1. Copy all files, including .github and .nojekyll, into the repository root.
2. git add -A && git commit -m "Release 2.1.0" && git push origin main
3. Open the site and check the release label shows 2.1.0.

Tests: python3 tests/run_all.py (needs Playwright and axe-core). Cross engine: python3 tests/cross_engine.py firefox|webkit. Integrity: python3 scripts/checksums.py --check
