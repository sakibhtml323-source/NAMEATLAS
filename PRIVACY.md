# Privacy (v2.0.17) - summary of what the site really does

The binding text is `pages/privacy.html` (kept in step with the code by tests). This is the same in short form.

- **No accounts, cookies, analytics, ads or trackers.** The site makes **no request to any other server** (checked by test V20-F01).
- **Fonts are served from this site** (since v2.0.0). In v1.4.0 each page view made the browser fetch fonts from Google, which exposes the visitor's IP address and page to Google; that is gone.
- **Hosting:** GitHub Pages serves the files. Like any host it may log requests (IP address, page, time) under its own privacy statement; NameAtlas cannot see those logs.
- **Stored in your browser only (localStorage), never sent anywhere:** `nameatlas_favorites` (shortlist), `nameatlas_compare` (names to compare), `nameatlas_recent` (your last 8 search words), `nameatlas_viewed` (the last 8 name pages you opened, shown as "Recently viewed"; new in v2.0.0). Each can be cleared from the page ("Clear recent searches", "Clear list") or by clearing site data. A service-worker cache keeps pages you visited for offline use.
- **Not collected:** names of children, any form data, location, device identifiers.
- **Owner/controller details:** the owner's legal name and contact are "to be supplied by the site owner" in `pages/privacy.html`; nothing was invented. Fill them in before launching in a place where the law requires it (for example GDPR-type rules if you target EU visitors).
- This is not legal advice.
