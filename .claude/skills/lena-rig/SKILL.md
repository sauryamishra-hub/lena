---
name: lena-rig
description: Building and checking Lena's Rive animation rig — the view model the app drives (names are fixed), layers, timing rules and the build/verify/screenshot loop with the Rive CLI. Read before creating or changing any .riv/.rml file or the code that drives the rig.
---

# Lena's rig (Rive)

One live rig in Rive. Nothing is pre-rendered: replies are new every time.

## Files
- `rig/lena/scene.rml` — **the source of the rig.** Edit it by hand (`rive docs` explains the format). It was
  converted once from `art/lena/rig-parts.svg` (`node tools/lena-art.js --rig-svg`, then `rive svg`); do not
  convert again, or the hand-made rig is lost. Changing her look: change `tools/lena-art.js` for the model sheet
  AND the matching shapes in scene.rml.
- `rig/lena/build/lena.riv` — built with `rive rig/lena --publish` (needs `rive login`; free plan adds a Rive splash).
  Copy it to `labs/rig/lena.riv` for the test page `labs/rig-preview.html`.
- Ids: art nodes are `1:n` (from the conversion), the view model, state machine and animations are `0:n`.

## What the app drives: view model `Lena` (names are fixed)
Rive's state machine inputs are deprecated, so the app sets view model properties instead
(web: `r.viewModelInstance.number('mood').value = 1`, `.trigger('nod').trigger()`, with `autoBind: true`).
| Property | Type | Values | Done? |
|---|---|---|---|
| `state` | number | 0 ringing, 1 greeting, 2 listening, 3 thinking, 4 speaking, 5 waiting, 6 goodbye | 2 and 3 have poses; 4 switches to the speech mouth; others: no pose yet |
| `mouth` | number | 0–11 (see `lena-lipsync`); shown only while `state` = 4 | yes |
| `mouthOpen` | number | 0–1 | not wired yet |
| `mood` | number | 0 neutral, 1 amused, 2 impressed, 3 puzzled, 4 sympathetic, 5 surprised | yes (180 ms blend) |
| `micLevel` | number | 0–1, she reacts while you talk | not wired yet |
| `nod`, `headShake`, `laugh` | trigger | one-off gestures | yes |
| `sip`, `lookAway` | trigger | one-off gestures | not wired yet |
If a property is added or renamed, update this table and the app code in the same commit.

## Layers (state machine `Lena`, all run at once; a later layer wins where two key the same thing)
1. Idle — breathing (`breath` scaleY about her base), head bob, braid sway; 4 s loop.
2. Blink — irregular blinks and one double blink on the outer eye Solos; 7 s loop.
3. Mood — brows (y, rotation), eye variant (inner eye Solos), expression mouth, blush, head tilt.
4. State — listening/thinking poses override the mood face; other states leave the mood alone.
5. Gesture — nod/headShake/laugh move `head-tilt` x/y (nothing else keys those), then return.
6. Mouth — expression mouth unless speaking; while speaking, the speech mouth Solo shows `mouth`.

## Still to come
Head turn, eye glances (pupils), hands, `mouthOpen`, `micLevel`, sip/lookAway, ringing/greeting/goodbye poses,
idle variations so there is no visible loop, a calm version for `prefers-reduced-motion`.

## Quality bar
- No visible loop: several head and body idles combined at random.
- Thinking always looks intentional — it hides the wait for the reply.
- Lips within ~80 ms of the sound.
- Steady 60 fps on a OnePlus 13R. Rig under 1 MB (now 27 KB). Restraint: small movements, big ones rare.

## The check loop (every change)
1. Edit `rig/lena/scene.rml`.
2. `rive rig/lena --verify` and `rive inspect rig/lena --summary` — no errors or problems.
3. Screenshot every mood, state and mouth into `art/rig-shots/`, e.g.
   `rive rig/lena --screenshot=art/rig-shots/mood-1.png --data=mood=1 --advance=30`
   (speech mouth: `--data=state=4 --data=mouth=8 --advance=5`; gesture: `--advance=10 --data=nod=1 --advance=9`).
4. Compare with the model sheet (`art/lena/model-sheet.png`): silhouette, proportions, colour. `rig-sheet.png`
   is the last full set.
5. Rebuild the .riv, copy it to `labs/rig/`, and play `labs/rig-preview.html` on the phone: watch for loops, pops
   and dead stops.
Do not report a rig change as done without steps 2–4.

## AI-art puppet rigs (ChatGPT, Gemini)

`rig/lena-chatgpt` and `rig/lena-gemini` are image cut-out puppets with the same view model and layers as `rig/lena`. Their `scene.rml` is generated: edit `rig/lena-<set>/layout.json` (part file, scale `s`, position, `blend` to melt part skin into the face, `fadeTop`, `mode: multiply`, mouth `band` per sheet row) and run `node tools/lena-puppet.js <set> preview <poses>` / `build`. Mouth shapes switch only while `state` is 4 (speaking). Compare page: `labs/rig-compare.html`; the user's pick is in `localStorage.lenaArtPick`.
