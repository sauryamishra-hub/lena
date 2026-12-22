---
name: lena-rig
description: Building and checking Lena's Rive animation rig — layers, state-machine input names, timing rules and the build/verify/screenshot loop with the Rive CLI. Read before creating or changing any .riv/.rev file or the code that drives the rig.
---

# Lena's rig (Rive)

One live rig in Rive. Nothing is pre-rendered: replies are new every time.

## Layers (all run at the same time)
- Body: breathing, weight shifts, train sway
- Head: tilt, turn, nod, slight depth (features shift against the head)
- Eyes: blinks at irregular intervals, small glances, looks at you when you speak
- Brows and cheeks: mood
- Mouth: 12 shapes blended by the sound, plus a smile/frown amount
- Hair and earring: follow-through so movement never stops dead
- Hands: a few one-off gestures
- Background: passing lights, reflection on the glass

## State machine inputs (names are fixed — the app uses them)
| Input | Type | Values |
|---|---|---|
| `state` | number | 0 ringing, 1 greeting, 2 listening, 3 thinking, 4 speaking, 5 waiting, 6 goodbye |
| `mouth` | number | 0–11 (see `lena-lipsync`) |
| `mouthOpen` | number | 0–1 |
| `mood` | number | 0 neutral, 1 amused, 2 impressed, 3 puzzled, 4 sympathetic, 5 surprised |
| `micLevel` | number | 0–1, she reacts while you talk |
| `nod`, `headShake`, `laugh`, `sip`, `lookAway` | trigger | one-off gestures |

If an input is added or renamed, update this table and the app code in the same commit.

## Quality bar
- No visible loop: 6 head × 6 body idles combine at random.
- Thinking always looks intentional — it hides the wait for the reply.
- Lips within ~80 ms of the sound.
- Steady 60 fps on a OnePlus 13R; a calm version for `prefers-reduced-motion`.
- Rig under 1 MB. Restraint: small movements, big ones rare.
- On slow phones drop grain, reflection and hair physics first.

## The check loop (every change)
1. Build/modify the scene with the Rive CLI.
2. `--verify` — the file loads and every input above exists with the right type.
3. `--screenshot` each state and each mood; put them in `art/rig-shots/`.
4. Compare side by side with the model sheet (`art/model-sheet/`). Look at silhouette, proportions, colour.
5. Play it in `labs/rig-preview.html` on the phone and watch for loops, pops and dead stops.
Do not report a rig change as done without steps 2–4.

Docs: https://rive.app/docs/cli/getting-started · https://rive.app/docs/cli/agents
Free exports show a Rive splash screen; the $9/month plan removes it (Saurya decides).
