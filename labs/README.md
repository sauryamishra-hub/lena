# Labs

Throwaway experiments for the video call work. Not linked from the app.

## voice-test.html (phase 1)
Talk to Gemini Live by voice, with no animation. It answers the phase 1 questions: is it quick and natural enough,
and do the free limits hold?

- Open it on the phone at https://sauryamishra-hub.github.io/lena/labs/voice-test.html once it is on `main`.
  It runs on the same site as Lena, so it finds Lena's saved Gemini key by itself. The microphone needs https,
  so it cannot be opened as a file on the phone.
- Setup: model (`gemini-live-1` by default), voice, learner level, turn-taking (tap to send, or hands-free), and
  an optional `set_mood` tool call. That tests whether Lena's mood can come from a tool call (plan section 3).
- Stats show the time from the end of your turn to Lena's first sound (median and worst), the seconds of audio
  each way with the paid-tier price, and how often the mood tool fired. "Copy results" copies the stats and the
  recent event log.
- Plumbing check with a fake Live server and microphone: `node tests/voice-lab.js`.

## scene.html: scripted scenes with no AI while playing
A scripted Pre-A1 conversation ("Hallo im Nachtzug", about 3 minutes): hallo → ich heiße → wie geht's → Kaffee
oder Tee → danke → tschüss. It tests how far Lena can go without Gemini.

- **Lena's lines** are recorded once with her AI voice and stored as `scene-audio/<scene>/<line>.wav`, plus
  `manifest.json`. Record or update them on the PC:
  `$env:GEMINI_API_KEY = "<key>"; node tools/make-scene-audio.js hallo`. The script only records new or changed
  lines, and continues where it stopped if a free limit is hit. Without stored files, the page can record
  missing lines on the phone (Lena's voice → Record missing lines; kept on that phone). Otherwise it uses the
  phone voice, then text.
- **Your answers** are heard by the phone's own speech recognition (Web Speech, de-DE, 5 guesses) and checked
  against the scene's expected answers offline: accents folded, one-letter slips allowed, the longest match wins,
  "*" for names. An English answer gets the German back. The first miss gets a hint; on the second, Lena shows
  the answer and moves on. Answer buttons and typing work everywhere.
- **Your words**: answers feed the same word list as the voice test. Names are left out.
- The page shows a counter of AI requests while playing (should stay 0) and where each line's audio came from.
- Write new scenes as `scenes/<id>.js` (format at the top of `scenes/hallo.js`); open `scene.html?scene=<id>`.
- Checks: `node tests/scene-lab.js` plays the whole scene with fake speech recognition (13/13).
- Size: WAV clips are about 50 KB a second, so the hallo scene comes to a few MB. Compress them (e.g. to Opus)
  before scenes go into the app.

## rig-preview.html: the animated Lena (phase 3)
Plays `rig/lena.riv` (27 KB) with the Rive web runtime. Buttons set her mood, call state and mouth shape, and fire
the nod, head-shake and laugh gestures. "Say it" speaks a test sentence with the phone voice and moves her mouth
from a text estimate (the real call will take the shapes from her audio). The rig's source is `rig/lena/scene.rml`;
rebuild the file with `rive rig/lena --publish` and copy `rig/lena/build/lena.riv` here.

## rig-compare.html — ChatGPT vs Gemini Lena

Two cut-out puppet rigs built from AI art (`rig/lena-chatgpt`, `rig/lena-gemini`), side by side, driven by the same buttons. "I like this one" saves the pick in `localStorage.lenaArtPick`.
Rebuild: `node tools/lena-puppet.js <set> preview neutral,amused` to check the layout, `node tools/lena-puppet.js <set> build`, then `rive rig/lena-<set> --publish` and copy `build/lena-<set>.riv` to `labs/rig/`. The source art and cuts live in Google Drive (`German/lena-art`), not in the repo; `tools/cut-parts.js` makes the cuts.
