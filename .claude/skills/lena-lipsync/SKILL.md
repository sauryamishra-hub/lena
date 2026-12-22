---
name: lena-lipsync
description: Turning Lena's German speech into mouth shapes — the 12-shape table for German sounds, test sentences, and the timing check. Read before changing lip-sync code, the mouth chart, or the audio path that feeds the rig.
---

# Lena's lip-sync

Speech to mouth shapes happens on the phone from the real audio (HeadAudio, MIT licence:
https://github.com/met4citizen/HeadAudio). With the phone's own voice the page cannot read the audio, so the mouth is
estimated from the text instead (fallback only).

## The 12 mouth shapes (`mouth` input 0–11)
| # | Shape | German sounds |
|---|---|---|
| 0 | rest / closed | silence |
| 1 | M B P — lips pressed | m, b, p |
| 2 | F V W — lower lip to teeth | f, v, w, pf |
| 3 | open wide | a, ah |
| 4 | mid open, spread | e, ä, eh |
| 5 | narrow spread | i, ie, j |
| 6 | rounded mid | o, oh |
| 7 | rounded tight | u, uh |
| 8 | rounded + spread lips forward (front rounded) | **ü, ö** |
| 9 | teeth close, lips pushed out | **sch**, ch (ich), tsch |
| 10 | tongue/teeth, slightly open | t, d, n, l, s, z, ts |
| 11 | back of mouth, open | k, g, ch (ach), r, ng, h |

ü and ö are the ones most systems get wrong (they become i/e). Check shape 8 by eye on every change.

## Test sentences
1. Über Nacht fährt der Zug nach München. (ü, ä, ch-ach, ü)
2. Schöne Grüße aus Köln, ich schreibe dir morgen. (sch, ö, ü, ö, ich, ch)
3. Möchtest du noch ein Stück Kuchen? (ö, ch, ü, ch-ach)
4. Wir fahren um zwölf Uhr ab. (w, a, u, ts, ö)
5. Pass auf, die Tür ist schon offen! (p, au, ü, sch, o, f)

## Timing check
- Lips must lead or match the sound within ~80 ms (lagging is far more visible than leading).
- Check: record the screen with the audio, step frame by frame through sentence 1 and 3; the closed shape (1) on
  every m/b/p must land on or before the burst. Write the worst offset in the commit message.
