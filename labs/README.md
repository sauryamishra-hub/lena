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
