---
name: lena-release
description: Releasing a new version of the Lena web app (and, rarely, the Android app) — run the checks, bump versions, merge and push to main, confirm it is live. Use whenever asked to release, publish, deploy or ship Lena.
---

# Releasing Lena

`main` is the live app (GitHub Pages from the repo root). Saurya approves every release.

1. **Checks.** `npm test` on the release branch. Every test passes; a new feature has its own new test.
   Paste the `N/N passed` line in the summary.
2. **Versions — both places.** `const VERSION = "x.y.z"` in `index.html` and `const CACHE = "lena-vx.y.z"` in `sw.js`.
   `grep -n 'VERSION = \|CACHE = ' index.html sw.js` to confirm they match.
3. **Notes.** Add the release to `G:\My Drive\German\claude\german-app-plan.md` (roadmap line, a short section,
   tests added, the Versions line).
4. **Merge and push** to `main` (only after Saurya's go-ahead). Pages redeploys in about a minute
   (`gh run list --repo sauryamishra-hub/lena` shows the pages build).
5. **Confirm live.** Fetch https://sauryamishra-hub.github.io/lena/index.html and sw.js and check the new version
   strings. raw.githubusercontent.com/…/main can be minutes stale — check by commit id if in doubt. Phones show the
   new version after one reload (the old service worker serves the first open).
6. **Android app** (rare; source in the private repo `sauryamishra-hub/lena-android`): bump versionCode/versionName →
   push → GitHub Actions builds → check the APK (same signing cert, SHA-256 starts bd4875c8; new versionCode) →
   publish as `lena-<ver>.apk` and `lena.apk` → update `app-version.json` **last**. Always give people the
   versioned link (phones cache APK downloads).
