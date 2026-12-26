# NameAtlas 2.1.1: SEO-AUDIT
Date: 2026-12-25 (release candidate, not deployed)

Generator, site and SEO checks pass. JSON-LD vocabulary check was run on 2.1.0. No Google indexing or Rich Results claim.

robots.txt: crawlers read it only at the domain root. For this project site, put it in the repository sakibhtml323-source.github.io as /robots.txt:

    User-agent: *
    Allow: /
    Sitemap: https://sakibhtml323-source.github.io/NAMEATLAS/sitemap.xml

If that repository already has a robots.txt, add only the Sitemap line.
