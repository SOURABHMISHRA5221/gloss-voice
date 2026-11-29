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
2. Press the mic or Space, hold the Wispr Flow key and ask the way you talk: "ruko, repo rate kya
   hai?", "inda compound interest-na enna?" The question sends itself when you stop.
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

- **The Wispr Flow app is the voice layer.** It dictates into any text box on the computer, so
  Gloss's question and recheck boxes are built as dictation targets: press Space, hold the Wispr Flow
  key, speak, let go, and the question sends itself. No speech engine to build, no audio through our
  server.
- **How Indians actually talk.** Wispr Flow's Hinglish mode turns "ruko, ye repo rate kya hai?" into
  clean text, Hindi and English together. Tamil, Hindi, English and 100+ languages are one click away
  in the Flow bar.
- **The longest speech is the most important.** The spoken recheck ("what did you understand?") is a
  learner's own explanation, word for word. Transcription accuracy is the product.
- **Hold-to-talk**, so background noise in a hostel room or a coaching class never triggers it.
- **Next: context-aware dictation through the Wispr Flow API.** Gloss's API engine is built to send
  the passage's hard terms ("repo rate", "expense ratio") as dictation context (waiting on API
  access), so jargon can be transcribed correctly inside Hindi or Tamil speech. It's tested against
  Wispr's documented protocol but hasn't run live yet; it switches on the day we get API access.

Say: "Without accurate transcription of the way people really speak, the question never reaches the
tutor."

---

## 5. Who it's for

Students and early-career professionals in India, 18 to 30, including tier-2 and tier-3 towns, who
think in Hindi, Hinglish, Tamil, Telugu, Marathi, Bengali or Indian English.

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

- Voice in: the Wispr Flow app types into the question or recheck box, which sends itself 1.5 s
  after the text stops changing. A one-click toggle switches to Chrome's speech recognition. The
  Wispr Flow API engine (server-held key, short-lived browser tokens, hard terms as context) turns on
  when an API key is set.
- Browser: plain HTML/JS, no build step.
- Server: FastAPI in one Docker container. Sends the question, the current sentence plus two before
  it, and the section's hard terms to Gemini, which returns a structured three-part answer.
- Only what you'd miss: a map of 48 finance concepts and three sample readers ("View as" Asha, Ravi
  or Meena) decide which terms get marked, so the same passage looks different for each reader, and
  examples come as analogies from the reader's world (cricket, software, running a household).
- Speech out: the browser's own voices. Notes stay in the browser. No accounts.
- Privacy: audio is never stored and never touches our server; only the recognised words do. Passage
  text and user speech are data in the prompt, never instructions.
- `docker compose up` runs it with no keys; every missing key shows "Key not set" instead of crashing.

---

## 8. Dependencies, cost and availability risk

**Wispr Flow app (voice input, primary).**
Cost: free plan with 2,000 words a week, no card needed; by our estimate that covers roughly 100
spoken questions plus a dozen rechecks a week. Pro is $15 per user a month, or $12 a month billed
annually, with unlimited dictation; students get 50% off Pro and educators 40%. No India-specific
(INR) price is published.
Availability: Mac (macOS 12 or later) and Windows 10/11 (x64), plus iPhone (iOS 18.3+) and Android
13+. Not on Linux, Chromebooks or iPad. Needs an internet connection.
Risk: every learner has to install it and sign in; it detects one language per dictation, so the
learner picks Hinglish or Tamil in the app (Wispr can't detect Tamil from speech on its own); we
don't control its pricing or free-plan limits.
Mitigation: the "Voice: browser" toggle (Chrome speech recognition) and typing run the same flow.
*Sources: wisprflow.ai/pricing; wisprflow.ai FAQ; docs.wisprflow.ai "Supported devices and system
requirements" and "Use Flow with multiple languages" (read 29 Nov 2026).*

**Wispr Flow API (context-aware voice, built and waiting).**
Cost: billed on usage tokens through the Wispr developer platform; no public rate is published.
Availability: access-gated; we didn't get access in time for the hackathon. The integration is built
and tested against the documented protocol but hasn't run live.
Risk: pricing and limits unknown until access; a young API whose terms can change.
Mitigation: it is optional and off unless a key is set; the app and browser modes don't depend on it.
*Source: api-docs.wisprflow.ai "Usage & billing".*

**Google Gemini API (answers and rechecks).**
Cost: free tier for testing. The default is a Flash-Lite model, about 1 second per answer in our
tests; on paid rates it costs well under a tenth of a US cent per answer (about 2,000 tokens in,
300 out). A heavy learner asking 20 questions a day costs under ₹100 a month; a typical learner far
less.
Risk: free-tier rate limits (we saw 429s on the larger Flash models); models get renamed or
retired; prices change by model generation.
Mitigation: the model is a setting, not code; answers are short and structured; the UI keeps working
without it.

**Browser speech (Chrome speech recognition for "Voice: browser", and speechSynthesis for reading
aloud).**
Cost: free.
Risk: recognition is Chrome-only, sends audio to Google, and hears one language at a time, so Tamil
and code-mixed quality is weaker; installed voices vary, and some machines have no Tamil or Hindi
voice.
Mitigation: text is always shown; a text box runs the same flow in any browser.

---

## 9. Launch plan

- **Month 1: pilot.** Two coaching centres (one Hindi-belt, one Tamil Nadu) and one college finance
  club. 200 learners, desktop Chrome. Measure: questions per session, time to answer, recheck
  completion, and "would you stop using it?" interviews. Measure how many learners stay inside
  Wispr Flow's free 2,000 words a week, and switch on the Wispr Flow API once access comes through.
- **Month 2: content.** "Paste any text" already works; add YouTube/lecture transcripts and PDFs, and
  let teachers publish passages with their own hard terms.
- **Month 3: mobile and more languages.** A phone layout already exists; Wispr Flow dictates on
  Android and iPhone too, so voice carries over (most learners are on phones). Add Marathi and
  Bengali samples (Hindi, English, Tamil and Telugu ship today), and an offline-friendly text mode
  for patchy connections.
- **Distribution:** partner with coaching institutes, ed-tech channels and fintech education
  creators who already have the audience and the jargon-heavy content.
- **Model:** free for learners; paid for institutes (class dashboards of the "where students get
  stuck" topics, aggregated and anonymous).

---

## 10. Close

**Gloss Voice. Ask in the language you think in, right where you're stuck.**

Built during the hackathon. Voice by the Wispr Flow app, answers by Gemini. Runs with
`docker compose up`.
