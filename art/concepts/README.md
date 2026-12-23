# Lena concepts (phase 2, step 1)

Four clearly different takes on the same brief (see `.claude/skills/lena-character/SKILL.md`). The SVGs are quick
vector sketches by Claude. They show the direction, not the final drawing quality. `concepts-sheet.png` shows all four
side by side; `sheet.html` rebuilds it.

Pick one, or mix them (for example "C's shapes with D's lighting"). Then comes the model sheet.

| | Concept | Idea | Strengths | Risks |
|---|---|---|---|---|
| A | **Kreis** | Pure circle + block geometry, big head on a small body | Closest to the app; simplest to rig; reads well small | Can look childish or like a generic avatar |
| B | **Schaffnerin** | Grown-up editorial proportions: oval face, long neck, conductor's lapels and gold buttons, paper cup | Feels like a real person you call; suits dry humour | Most drawing detail; hardest to keep clean when animated |
| C | **Plakat** | A Bauhaus poster come alive: two-tone face, triangle nose, semicircle eyes and mouth, flat colour fields | Most distinctive; strongly "Lena"; unlike any mascot | Expressions are harder to read; mouth shapes must stay geometric |
| D | **Nachtzug** | Softer and warmer, lit by the train window with a gold rim light, eyes with highlights | Most emotional and friendly; the night-train mood carries her | Lighting adds layers; closest of the four to the usual app-mascot look |

## Prompts for an image model (optional, for richer concept pictures)
Use any image tool (ChatGPT, the Gemini app, or the Gemini API at about $0.05–0.15 a picture). Give the matching SVG as a
reference image if the tool accepts one. Shared part for every prompt:

> Original character design, waist-up, facing the viewer as if on a video call, in a sleeper-train compartment at night
> with city lights streaking past the window. Woman in her late twenties from Leipzig: round face, short dark
> asymmetric haircut, one gold hoop earring, red roll-neck under a charcoal conductor's jacket. Flat vector
> illustration built from Bauhaus shapes (circle, arc, block), flat colour with subtle grain, **no outlines**.
> Palette: red #D52B1E, gold #F2B705, charcoal #0F1013. Calm, warm, a hint of dry humour. Not resembling any existing
> mascot or brand character.

- **A Kreis:** + "Head a perfect circle, larger than usual; features are dots, arcs and small blocks; very minimal."
- **B Schaffnerin:** + "Realistic adult proportions, oval face, long neck, almond eyes; lapels and two gold buttons;
  holding a paper cup; editorial-magazine illustration."
- **C Plakat:** + "Like a 1920s Bauhaus poster: face split into two flat skin tones, triangle nose, semicircle eyes and
  mouth, big flat red and gold colour fields behind her."
- **D Nachtzug:** + "Lit from the side by the window, warm gold rim light on her cheek and shoulder, soft blue night
  shadows, eyes with small highlights, friendly."

Before choosing, check the pick against well-known mascots (Duolingo's characters especially) so Lena is clearly her own.

## Round 2 (23 Dec 2026)
The first four were too plain. Saurya asked for a cute, freckled, German-looking girl in early-Germanic style; four
new concepts were shown in the chat: A Waldläuferin (forest, twin braids, fur cloak), B Am Feuer (red hair, flower
crown), C Wintermantel (fur hood with ears), D Mini-Lena (big head, buns). **A was chosen.** Her model sheet is in
`art/lena/`, drawn by `tools/lena-art.js`.
