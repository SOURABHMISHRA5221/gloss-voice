# Gloss Voice: pitch deck text

Wispr *Build for Bharat*, Round 2. Theme: Inclusive education.
One slide per heading. Body text is what goes on the slide; "Say" is the speaker line.

---

## 1. Gloss Voice

**Ask in your language, right where you're stuck.**

A voice-first study companion for Indian learners. Hold a button, ask "ruko, ye kya hai?" in Hindi,
Tamil, English or all three, and get a short spoken answer about that exact sentence, in the language
you think in.

Say: "Gloss Voice turns the moment you get lost into a ten-second conversation."

---

## 2. The problem: learning in someone else's language

- A Tamil speaker watching a Hindi lecture. A Marathi student reading an English finance article. A
  first-time investor hearing "repo rate" with no background.
- Stopping to search breaks the flow. Search answers are pitched at someone else, in someone else's
  language.
- So people nod along, lose the thread, and give up. The gap isn't intelligence, it's language and
  assumed knowledge.

Say: "Most explanations in India are written for someone who already knows."

---

## 3. The solution: one voice question, at the exact sentence

1. Read or listen. Gloss always knows which sentence you're on.
2. Hold the mic and ask the way you talk: "ruko, repo rate kya hai?", "inda compound interest-na enna?"
3. Gloss works out what "this" or "ye" means from the last three sentences, or offers 2–3 choices if
   it isn't sure.
4. A spoken answer in under ~20 seconds, in your language: what it means, why it matters here, one
   familiar Indian example. The English term stays alongside, the sentence is quoted, and anything
   from outside the text is labelled.
5. A note pins itself at that sentence. Say "theek hai" to carry on, "aur simple" for simpler.
6. After each section: "Tell me what you understood." Gloss replies with what you got and what the
   text also says. No score, no right or wrong.

Say: "It's a patient tutor that speaks your language and only talks about what you're reading."

---

## 4. Why this needs Wispr Flow

- **Code-mixed speech, automatic language detection.** Indians switch languages mid-sentence. Wispr
  Flow handles "ruko, ye repo rate kya hai?" without anyone picking a language first.
- **Context-aware dictation.** Gloss sends the passage's hard terms ("repo rate", "expense ratio",
  "compound interest") as Wispr dictation context, so jargon is transcribed correctly inside Hindi or
  Tamil speech, with an accent, in a noisy room.
- **The longest speech is the most important.** The spoken recheck ("what did you understand?") is a
  learner's own explanation, word for word. Transcription accuracy is the product.
- Push-to-talk only, so background noise never triggers it.

Say: "Without accurate code-mixed transcription, the question never reaches the tutor."

---

## 5. Who it's for

Students and early-career professionals in India, 18 to 30, including tier-2 and tier-3 towns, who
think in Hindi, Hinglish, Tamil, Marathi, Bengali or Indian English.

First wedge: **exam preparation and first-time investors**, where jargon-heavy content in English or
formal Hindi meets learners who think in another language.

---

## 6. Market size

- **886 million** active internet users in India in 2024; **98%** of them (about 870 million) used
  the internet in an Indian language. One in five already use voice commands to get online.
  *Source: IAMAI & Kantar, "Internet in India 2024" (ICUBE), reported January 2025.*
- **4.33 crore (43.3 million)** students enrolled in higher education in 2021–22, gross enrolment
  ratio 28.4% for ages 18–23, so the pool is still growing.
  *Source: Ministry of Education, All India Survey on Higher Education 2021–22 (released January 2024).*
- **About 21 crore (210 million)** demat accounts by late 2025, with 3 to 4.6 crore new accounts a
  year: tens of millions of first-time investors meeting financial jargon.
  *Source: NSDL and CDSL data via SEBI monthly bulletins, as reported by Business Standard (December
  2025) and Motilal Oswal (January 2026). Counts accounts, not unique people.*

Serviceable starting market: Hindi- and Tamil-first college students and early investors on desktop
Chrome, tens of millions of people, reachable through the coaching and fintech-education content they
already use.

Say: "The internet in India is already Indian-language and increasingly voice. Learning content
hasn't caught up."

---

## 7. How it works

- Browser: plain HTML/JS. Mic audio streams straight to Wispr Flow with a short-lived token; the
  Wispr key never leaves our server.
- Server: FastAPI in one Docker container. Sends the question, the current sentence plus two before
  it, and the section's hard terms to Gemini, which returns a structured three-part answer.
- Speech out: the browser's own voices. Notes stay in the browser. No accounts.
- Privacy: audio is never stored and never touches our server; only the recognised words do. Passage
  text and user speech are data in the prompt, never instructions.
- `docker compose up` runs it with no keys; every missing key shows "Key not set" instead of crashing.

---

## 8. Dependencies, cost and availability risk

**Wispr Flow API (speech in, primary).**
Cost: usage-billed through the Wispr developer platform; no public per-minute API rate at the time
of writing, so cost per learner is an open number we will measure in the pilot.
Risk: a young API whose pricing, limits or terms can change; needs a network connection.
Mitigation: a clean speech-engine interface; Chrome's speech recognition as a labelled fallback; the
Wispr Flow desktop app can dictate into Gloss's question box with no API at all.

**Google Gemini API (answers and rechecks).**
Cost: free tier for testing. The default is a Flash-Lite model, about 1 second per answer in our
tests; on paid rates it costs well under a tenth of a US cent per answer (about 2,000 tokens in,
300 out). A heavy learner asking 20 questions a day costs under ₹100 a month; a typical learner far
less.
Risk: free-tier rate limits (we saw 429s on the larger Flash models); models get renamed or
retired; prices change by model generation.
Mitigation: the model is a setting, not code; answers are short and structured; the UI keeps working
without it.

**Browser speech (Chrome speech recognition and speechSynthesis).**
Cost: free.
Risk: recognition is Chrome-only and sends audio to Google; Tamil and code-mixed quality is weaker;
installed voices vary, and some machines have no Tamil or Hindi voice.
Mitigation: text is always shown; a text box runs the same flow in any browser.

---

## 9. Launch plan

- **Month 1: pilot.** Two coaching centres (one Hindi-belt, one Tamil Nadu) and one college finance
  club. 200 learners, desktop Chrome. Measure: questions per session, time to answer, recheck
  completion, and "would you stop using it?" interviews. Measure the real Wispr cost per learner.
- **Month 2: content.** "Paste any text" already works; add YouTube/lecture transcripts and PDFs, and
  let teachers publish passages with their own hard terms.
- **Month 3: mobile and more languages.** Android web app (most learners are on phones), Marathi,
  Bengali and Telugu, offline-friendly text mode for patchy connections.
- **Distribution:** partner with coaching institutes, ed-tech channels and fintech education
  creators who already have the audience and the jargon-heavy content.
- **Model:** free for learners; paid for institutes (class dashboards of the "where students get
  stuck" topics, aggregated and anonymous).

---

## 10. Close

**Gloss Voice. Ask in the language you think in, right where you're stuck.**

Built during the hackathon with Wispr Flow and Gemini. Runs with `docker compose up`.
