---
name: lena-character
description: Who Lena is and how she looks — personality, model sheet, colours, expressions and what she never does. Read before drawing, describing, prompting an image model for, or animating Lena, and before writing her dialogue style.
---

# Lena, the character

Chosen 23 Dec 2026: concept A "Waldläuferin", a cute, freckled girl in early-Germanic style.
**Source of truth: `tools/lena-art.js`.** It draws every part, expression and mouth shape. Run
`node tools/lena-art.js --png` to rebuild `art/lena/` (model-sheet.svg/.png, lena-front.svg with named layers,
lena-turn.svg). Change her look there, never by editing the SVG output by hand.

## Who she is
- A young woman (about 20), drawn in a cute style: big eyes, round face, freckles, rosy cheeks. Never childlike in
  what she says or does.
- Curious, warm, dry humour. Teases gently, never sneers, never talks down.
- Patient with long pauses: learners think before they speak. She waits; she does not hurry.
- Backstory and setting details are still open (forest at dusk in the art; the first scene is on a night train).
  Ask Saurya before writing a fixed backstory.

## How she looks (see the model sheet for exact shapes)
- Honey-blonde hair: soft bangs with two shine strokes, a darker back mass, two long braids (four links each)
  with red ties and loose tufts.
- Red woven headband with five gold dots across the forehead.
- Blue eyes with two white highlights, a dark lash line, soft brown brows. Freckles across the nose and cheeks;
  pink blush ovals.
- Green wool cloak with a brown fur collar and a round gold brooch with a red centre.
- Background: a dark green forest at dusk with soft golden light spots.
- Flat colour shapes, no outlines on the body (the braids have a thin darker edge). Palette in `C` in lena-art.js.

## Expressions (the rig's `mood` and `state` inputs)
neutral · listening (brows up, small smile, head tilt) · thinking (looks up-left, one brow up, mouth to the side) ·
amused (eyes closed in happy arcs, open grin, stronger blush) · impressed (wide eyes, "oh" mouth) ·
puzzled (uneven brows, wavy mouth, tilt) · sympathetic (inner brows up, soft eyes, soft smile) ·
surprised (wide eyes, brows high, open mouth). Blink: open → half → closed.

## Never
- No horned helmets (a myth) and **no runes or old Germanic symbols** (some are used by extremist groups).
  Woven trims, brooches, beads and fur give the old-Germanic feel.
- Must not resemble a known character (Disney, DreamWorks, Duolingo's cast, game mascots). Check new outfits and
  hair against well-known ones before adding them.
- No big cartoon "bounce": restraint, small movements. Never mocks a mistake; corrections stay on the caption line.

## Better art from other AIs (in progress, 23 Dec 2026)
Saurya wants higher-quality art than the hand-coded drawing. The prompt pack for other image AIs (ChatGPT, Gemini,
Midjourney, Recraft) is `G:\My Drive\German\claude\lena-art-prompts.md`; results land in
`G:\My Drive\German\lena-art\incoming\<tool>\`. Compare them with `art/lena/model-sheet.png` and the rig shots,
then rig the chosen art (SVG parts → `rive svg`; PNG parts → Rive images with pivots/meshes).
