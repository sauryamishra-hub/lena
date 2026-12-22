// Scripted scene: "Hallo im Nachtzug" — Pre-A1, about 3 minutes, no AI calls while playing.
// Lena's lines are recorded once (tools/make-scene-audio.js) and stored in labs/scene-audio/<scene>/<line>.wav.
//
// lines:  id → { say: what Lena says (mixed English/German), de: German caption, en: English caption }
// steps:  Lena says `lena`, then waits for an answer:
//   expect   German answers. m = patterns (lower case, ä→a ö→o ü→u ß→ss), "*" = one or more words (e.g. a name).
//            reply = lines Lena says back; next = the step to go to (default: the step's own `next`); stay = repeat this step.
//            maxWords = only match short answers (for "just a name").
//   english  English answers: Lena gives the German and asks again (does not count as a miss).
//   hint     said after the first miss; model: said after the second miss, then the scene moves on.
//   chips    answer buttons for when speaking isn't possible. words = the words this step teaches.
window.LENA_SCENES = window.LENA_SCENES || {};
window.LENA_SCENES.hallo = {
  id: "hallo",
  title: "Hallo im Nachtzug",
  level: "preA1",
  voice: "Kore",
  style: "Read this aloud as Lena, a warm, friendly young woman from Leipzig on a video call with a complete beginner. Speak slowly and clearly. Say German words in clear standard German and English words in natural English. Text: ",
  lines: {
    hi:          { say: "Hallo! Ich bin Lena. In German, hello is: Hallo. Now you. Say: Hallo!", de: "Hallo! Ich bin Lena.", en: "Hello! I'm Lena. Say: Hallo!" },
    hi_ok:       { say: "Super! Hallo!", de: "Super! Hallo!", en: "Great! Hello!" },
    hi_en:       { say: "Almost! That's English. In German we say: Hallo. Your turn. Hallo!", de: "Hallo!", en: "That's English. In German: Hallo." },
    hi_hint:     { say: "Just say: Hallo.", de: "Hallo.", en: "Just say: Hallo." },
    hi_model:    { say: "Listen. Hallo. Hallo! Good. Let's go on.", de: "Hallo. Hallo!", en: "Listen: Hallo. Let's go on." },

    name:        { say: "Ich heiße Lena. That means: my name is Lena. Now you. Say: Ich heiße, and then your name.", de: "Ich heiße Lena.", en: "My name is Lena. Say: Ich heiße … and your name." },
    name_ok:     { say: "Schön! Freut mich. That means: nice to meet you.", de: "Schön! Freut mich.", en: "Lovely! Nice to meet you." },
    name_part:   { say: "Nice name! Now the whole sentence. Ich heiße, and your name.", de: "Ich heiße …", en: "Now the whole sentence: Ich heiße … and your name." },
    name_en:     { say: "In German, that's: Ich heiße. Try it. Ich heiße, and your name.", de: "Ich heiße …", en: "In German: Ich heiße …" },
    name_hint:   { say: "Ich heiße. Ich, heiße. Then your name.", de: "Ich heiße …", en: "Ich heiße … then your name." },
    name_model:  { say: "Listen. Ich heiße Lena. Next time, you say yours. Weiter! Let's go on.", de: "Ich heiße Lena. Weiter!", en: "Listen: Ich heiße Lena. Let's go on." },

    how:         { say: "Wie geht's? That means: how are you? You can say: Gut! That means good.", de: "Wie geht's?", en: "How are you? You can say: Gut! (good)" },
    how_good:    { say: "Gut! Mir auch. Me too.", de: "Gut! Mir auch.", en: "Good! Me too." },
    how_bad:     { say: "Oh nein! Oh no. Maybe a Kaffee helps.", de: "Oh nein!", en: "Oh no! Maybe a coffee helps." },
    how_en:      { say: "In German, good is: Gut. Say: Gut!", de: "Gut!", en: "Good is: Gut." },
    how_hint:    { say: "Just one word. Gut.", de: "Gut.", en: "Just one word: Gut." },
    how_model:   { say: "Listen. Gut. Gut! Okay, weiter.", de: "Gut. Gut!", en: "Listen: Gut. Okay, let's go on." },

    drink:       { say: "Ich trinke Kaffee. I drink coffee. And you? Kaffee, oder Tee? Coffee or tea?", de: "Ich trinke Kaffee. Kaffee oder Tee?", en: "I drink coffee. Coffee or tea?" },
    drink_kaffee:{ say: "Kaffee! Wie ich. Like me.", de: "Kaffee! Wie ich.", en: "Coffee! Like me." },
    drink_tee:   { say: "Tee! Sehr gut. Very good.", de: "Tee! Sehr gut.", en: "Tea! Very good." },
    drink_wasser:{ say: "Wasser. Water. Gesund! Healthy.", de: "Wasser. Gesund!", en: "Water. Healthy!" },
    drink_beide: { say: "Beides! Both! Ha, gut.", de: "Beides!", en: "Both! Ha, good." },
    drink_en_coffee: { say: "Coffee, in German, is: Kaffee. Say: Kaffee!", de: "Kaffee!", en: "Coffee is: Kaffee." },
    drink_en_tea:    { say: "Tea, in German, is: Tee. Say: Tee!", de: "Tee!", en: "Tea is: Tee." },
    drink_en_water:  { say: "Water, in German, is: Wasser. Say: Wasser!", de: "Wasser!", en: "Water is: Wasser." },
    drink_hint:  { say: "Kaffee, or Tee. Just one word.", de: "Kaffee … oder Tee?", en: "Just one word: Kaffee or Tee." },
    drink_model: { say: "Listen. Kaffee. Or: Tee. Okay, weiter.", de: "Kaffee. Tee.", en: "Listen: Kaffee. Or Tee. Let's go on." },

    thanks:      { say: "Hier, für dich. Here, for you. Now say thank you. Danke!", de: "Hier, für dich.", en: "Here, for you. Say thank you: Danke!" },
    thanks_ok:   { say: "Bitte! That means: you're welcome.", de: "Bitte!", en: "You're welcome!" },
    thanks_en:   { say: "Thank you is: Danke. Say: Danke!", de: "Danke!", en: "Thank you is: Danke." },
    thanks_hint: { say: "Danke. Dan, ke.", de: "Danke.", en: "Danke. (dan-ke)" },
    thanks_model:{ say: "Listen. Danke. Danke! And I say: Bitte.", de: "Danke! Bitte.", en: "Listen: Danke. And I say: Bitte." },

    bye:         { say: "Toll! Today you said: Hallo. Ich heiße. Gut. Kaffee or Tee. And Danke. The train stops soon. Say goodbye: Tschüss!", de: "Toll! Tschüss?", en: "Great! Today: Hallo, Ich heiße, Gut, Kaffee/Tee, Danke. Say goodbye: Tschüss!" },
    bye_ok:      { say: "Tschüss! Bis morgen! See you tomorrow!", de: "Tschüss! Bis morgen!", en: "Bye! See you tomorrow!" },
    bye_en:      { say: "Bye, in German, is: Tschüss. Say: Tschüss!", de: "Tschüss!", en: "Bye is: Tschüss." },
    bye_hint:    { say: "Tschüss. Like: choos.", de: "Tschüss.", en: "Tschüss (like 'choos')." },
    bye_model:   { say: "Listen. Tschüss! Bis morgen!", de: "Tschüss! Bis morgen!", en: "Listen: Tschüss! See you tomorrow!" },

    again:       { say: "Sorry, I didn't hear you. Once more?", de: "Noch einmal?", en: "I didn't hear you. Once more?" },
  },
  start: "hallo",
  steps: {
    hallo: { lena: ["hi"], next: "name", words: ["hallo"],
      expect: [{ m: ["hallo", "hallo lena", "hi", "hey", "servus", "guten tag", "moin"], reply: ["hi_ok"] }],
      english: [{ m: ["hello", "hello lena", "hi there"], reply: ["hi_en"] }],
      hint: "hi_hint", model: "hi_model", chips: ["Hallo!", "Hello!"] },
    name: { lena: ["name"], next: "wiegehts", words: ["ich", "heißen"],
      expect: [
        { m: ["ich heisse *", "ich heisse", "ich bin *", "mein name ist *", "ich heis *"], reply: ["name_ok"] },
        { m: ["*"], maxWords: 2, reply: ["name_part"], stay: true },
      ],
      english: [{ m: ["my name is *", "i am *", "im *", "i m *"], reply: ["name_en"] }],
      hint: "name_hint", model: "name_model", chips: ["Ich heiße …", "My name is …"] },
    wiegehts: { lena: ["how"], next: "trinken", words: ["gut"],
      expect: [
        { m: ["gut", "sehr gut", "super", "toll", "prima", "mir geht es gut", "mir gehts gut", "gut danke", "danke gut", "es geht mir gut"], reply: ["how_good"] },
        { m: ["schlecht", "nicht gut", "nicht so gut", "mude", "es geht", "geht so", "so lala"], reply: ["how_bad"] },
      ],
      english: [{ m: ["good", "fine", "great", "bad", "tired", "ok", "okay", "not good", "i am good", "im good", "i am fine", "im fine"], reply: ["how_en"] }],
      hint: "how_hint", model: "how_model", chips: ["Gut!", "Schlecht", "Good"] },
    trinken: { lena: ["drink"], next: "danke", words: ["Kaffee", "Tee", "oder"],
      expect: [
        { m: ["kaffee", "ich trinke kaffee", "einen kaffee", "kaffee bitte"], reply: ["drink_kaffee"] },
        { m: ["tee", "ich trinke tee", "einen tee", "tee bitte"], reply: ["drink_tee"] },
        { m: ["wasser", "ich trinke wasser"], reply: ["drink_wasser"] },
        { m: ["beide", "beides", "kaffee und tee"], reply: ["drink_beide"] },
      ],
      english: [{ m: ["coffee"], reply: ["drink_en_coffee"] }, { m: ["tea"], reply: ["drink_en_tea"] }, { m: ["water"], reply: ["drink_en_water"] }],
      hint: "drink_hint", model: "drink_model", chips: ["Kaffee", "Tee", "Wasser", "Coffee"] },
    danke: { lena: ["thanks"], next: "tschuess", words: ["danke", "bitte"],
      expect: [{ m: ["danke", "danke schon", "dankeschon", "vielen dank", "danke sehr"], reply: ["thanks_ok"] }],
      english: [{ m: ["thank you", "thanks"], reply: ["thanks_en"] }],
      hint: "thanks_hint", model: "thanks_model", chips: ["Danke!", "Thank you"] },
    tschuess: { lena: ["bye"], next: null, words: ["tschüss"],
      expect: [{ m: ["tschuss", "tschus", "tschau", "ciao", "auf wiedersehen", "bis bald", "bis morgen", "tschuss lena"], reply: ["bye_ok"] }],
      english: [{ m: ["bye", "goodbye", "good bye", "see you"], reply: ["bye_en"] }],
      hint: "bye_hint", model: "bye_model", chips: ["Tschüss!", "Bye"] },
  },
};
