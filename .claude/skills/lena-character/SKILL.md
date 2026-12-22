---
name: lena-character
description: Who Lena is and how she looks — personality, model sheet, colours, expressions and what she never does. Read before drawing, describing, prompting an image model for, or animating Lena, and before writing her dialogue style.
---

# Lena, the character

Status: concepts in progress (phase 2). Once Saurya picks a concept, the model sheet goes in
`art/model-sheet/` and this file is updated to point at it. Until then the brief below is the source of truth.

## Who she is
- Late twenties, from Leipzig, works nights on a sleeper train (Nachtzug).
- Curious, warm, dry humour. Teases gently, never sneers, never talks down.
- Patient with long pauses — learners think before they speak. She waits, she does not hurry.

## How she looks
- Built from Bauhaus shapes like the app: circle, arc and block; flat colour, a little grain, **no outlines**.
- Round face, short dark asymmetric crop, one gold hoop earring, red roll-neck, charcoal conductor's jacket.
- Palette: red #D52B1E, gold #F2B705, charcoal #0F1013 (dark-mode gold #E9B949, red #E5484D). Skin and hair tones
  are chosen in the model sheet and then fixed.
- Setting: a train compartment at night, city lights passing the window, so the picture is alive even when she is
  still. Later settings: café, kitchen, platform.

## Signature habits
- Pushes her sleeve up. Looks out of the window while thinking. Sips from a paper cup.

## Expressions (8 for the model sheet)
neutral · listening (leaning in) · thinking (glance away) · amused · impressed · puzzled · sympathetic · surprised.
These map to the rig's `mood` input; see the `lena-rig` skill.

## Never
- Never copies or resembles another app's mascot (Duolingo's Lily and friends are a reference for quality and framing
  only). Check every concept against well-known mascots before choosing.
- Never outlines, gradients-heavy 3D, or photo-real. Never big cartoon "bounce" — restraint, small movements.
- Never mocks a mistake. Corrections are shown quietly on the learner's caption line, not acted out.

## Concept work (phase 2)
- Four clearly different concepts as still pictures, same brief, different takes (e.g. shape language, proportions,
  rendering). Save as `art/concepts/concept-<A-D>.png` with a one-paragraph note each.
- Then a model sheet: front and slight turn, 8 expressions, mouth chart (12 shapes from `lena-lipsync`), hands,
  colour swatches.
- Then redraw as clean vector layers for the rig — the concept picture itself is never rigged.
