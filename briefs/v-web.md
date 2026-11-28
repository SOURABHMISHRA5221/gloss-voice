# v-web: the voice-first front end
Read CLAUDE.md, BRIEF.md, CONTRACT.md. Build web/ (no build step): home (sample list, paste text,
think-language and explanation-language choice), reader (sentences with the current one highlighted,
Read aloud with speechSynthesis sentence by sentence, big push-to-talk button and Space bar, pause on
talk), the answer card (meaning, why here, example, English term, quoted sentence, general-knowledge
label, Simpler, Resume) spoken aloud, choices chips for status=choose, Notes panel (localStorage,
jump back), voice resume words in en/hi/ta ("okay, got it, continue" / "theek hai, samajh gaya, aage
chalo" / "sari, purinjidhu"), section recheck by voice with Skip, one hint chip per section from
stuck topics, engine label ("Voice: Wispr Flow" / "Voice: browser fallback" / "Voice: type"), and
every failure in BRIEF.md (mic blocked, non-Chrome, offline, key_not_set message). Use
web/speech/browser.js + say.js + pick.js per CONTRACT.md; v-wispr adds wispr.js. Calm, readable,
works at phone and laptop widths, keyboard accessible. Until v-core merges, mock the API in
web/mock.js behind ?mock=1. Report docs/streams/v-web.md, screenshots, READY FOR INTEGRATION. Target: 1 pm.
