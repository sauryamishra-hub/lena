# Lena — working notes for Claude

Lena is a conversation-first German practice app: static files served by GitHub Pages from the root of `main`
(https://sauryamishra-hub.github.io/lena/). There is no build step. `main` is the live app — work on a branch
(the video call work is on `video-call`) and merge only for a release.

The full product history and roadmap live in `G:\My Drive\German\claude\german-app-plan.md`; the video call plan in
`G:\My Drive\German\claude\lena-video-call-plan.md`. Keep this repo off Google Drive (sync damages `.git`).

## Files
- `index.html` — the whole app (HTML, CSS, JS in one file, ~210 KB)
- `vocab.js` word bank · `dict.js` offline dictionary (TU Chemnitz "ding", GPL v2+ — keep the credit) · `stories.js` stored stories
- `sw.js` service worker · `manifest.webmanifest` · `app-version.json` (Android app version; publish it last)
- `lena-<ver>.apk` and `lena.apk` — Android app builds (source in the private repo `sauryamishra-hub/lena-android`)
- `tests/` — the automated suite (Playwright). `labs/` — throwaway experiments, never linked from the app

## Rules
- **One shared scope.** Every function in `index.html` shares one global scope. Before adding a helper, grep for the
  name (`function name`, `const name`, `let name`) so it does not clash.
- **Version bump in two places** for every release: `const VERSION = "x.y.z"` in `index.html` and
  `const CACHE = "lena-vx.y.z"` in `sw.js`. Forgetting the second one keeps old files cached on phones.
- **Never empty a file by accident.** Do not write `open(f,"w").write(open(f).read()...)` — it truncates first
  (this emptied `sw.js` twice). Use the Edit tool or read fully, then write.
- **Never write the account copy directly.** Several devices share one account: `syncNow()` combines through `mergeState()`.
  A new key in `SYNCED` is treated as a single value (last change wins); if it is a counter or a list, add its rule there.
- **No secrets in the repo.** It is public. No API keys, no real email addresses in tests (use `example.com`).
  The Gemini key lives on each user's phone; Firebase web config is public by design.
- **Keep the look** (new since 26 Dec 2026, approved by Saurya). Three places in the bottom bar: Lena, Words, You. One main button per
  screen (`.big1`/`.send`, honey #FFC83D); everything else goes in a panel (`openSheet`) or behind an existing place, never as another
  button on the home screen. Gabarito titles, Figtree text; white or #101A14, soft green #EDF3EC cards, green #2F7A4B; red only for stop
  and mistakes. No outlined boxes, no capitals, no text under 13px, nothing to tap under 44px.
- **Firestore rules** are changed only with Saurya's approval (collections: invites, users/{uid}, news/{day_level},
  widgets/{code}).

## Tests
- `npm install` once (and `npx playwright install chromium`), then `npm test` — or `npm test -- T26` for one test
  (prefix match on the test name).
- `tests/prepare.js` builds two copies in `tests/.build/`: `app` (sign-in off) and `app-fb` (sign-in on, Firebase
  faked). Both swap the admin address for `admin@example.com`. Screenshots go to `tests/.build/shots/`.
- The suite fakes Gemini, news feeds, speech, microphone and Firebase on a phone-sized screen. Run it before every
  release and after any change to `index.html`; add a test for each new feature (next free number after the last `T`).

## Release (see the `lena-release` skill)
1. `npm test` — all pass. 2. Bump both versions. 3. Merge to `main`, push. 4. Pages redeploys in about a minute.
5. Check the live site from a github.io page: `VERSION` shown, new files served (raw.githubusercontent.com can be
   minutes stale — check by commit id). 6. Android app releases: publish `lena-<ver>.apk` and `lena.apk`, then
   `app-version.json` last; phones cache APK downloads, so always give the versioned link.
