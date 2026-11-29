# Brief: Gloss Voice

## The problem
People in India consume content in a language, or with assumed knowledge, that isn't theirs: a
Tamil speaker watching a Hindi lecture, a Marathi student reading an English finance article, a
first-time investor hearing "repo rate" with no background. Pausing to search breaks the flow, and
search answers are pitched at someone else, so people nod along and give up.

## Who it's for
Students and early-career professionals in India (18 to 30), including tier-2 and tier-3 towns,
who think in Hindi, Hinglish, Tamil, Telugu, Marathi, Bengali or Indian English and switch mid-sentence.

## Why this is a Wispr Flow product
Wispr Flow turns natural, messy, multilingual speech into clean text. Gloss Voice puts that inside
the moment of confusion: the reader speaks the way they think (Hinglish, Tamil with English jargon),
Wispr Flow understands it, and Gloss answers. Two Wispr strengths carry the product:
- **Code-mixed speech**: with "Hinglish" picked in the Wispr Flow app, "ruko, ye repo rate kya hai?"
  comes out as one clean question. Wispr's guide says Flow detects one language per dictation, not
  per word, so a Tamil reader picks Tamil in the app; Gloss never asks anyone to switch.
- **Context-aware dictation** (API integration): Gloss sends the passage's hard terms as context,
  so the jargon the reader is asking about is transcribed correctly even with an accent or noise.

**Voice input is the Wispr Flow desktop app** (decided 29 Nov: no Wispr API key is coming). The app
dictates into any text box system-wide, so the question box and the recheck box are first-class
dictation targets. The mic button and Space focus the box, pause playback and show "Hold your Wispr
Flow key and ask in any language"; text that arrives (dictated or typed) is sent automatically after
1.5 s with no change. The UI shows "Voice: Wispr Flow app" by default, with a toggle to "Voice:
browser" (Chrome speech recognition). The Wispr Flow API integration (server-held key, short-lived
client tokens, streamed audio, hard terms as context) stays in the code, built and tested against
the documented protocol and waiting on API access; it is offered only when `WISPR_API_KEY` is set.

Wispr Flow also powers the longest speech in the flow, the spoken recheck ("tell me what you
understood"), where accurate transcription matters most. Show "Voice: Wispr Flow app" in the UI, and
in the deck name Wispr Flow as the core voice dependency with its cost and availability risk.

## The one core flow (must work end to end, by voice)
1. **Pick content and language.** Home screen: choose a sample (at least one Hindi or Hinglish
   finance or exam-prep passage and one English business news passage, written by us so the repo
   can be public), or paste any text. Ask once: which language do you think in, and should
   explanations be in that language, English or a mix.
2. **Read or listen.** The content shows with the current sentence highlighted; an optional
   "Read aloud" plays it with speechSynthesis sentence by sentence, so "where you are" is known.
3. **Ask aloud.** Hold the mic button (push-to-talk; Space bar on desktop). Playback pauses. The
   person asks in any language, e.g. "Wait, what is this?" (Hindi: "ruko, ye kya hai?").
4. **Anchor.** Use the current sentence plus the two before it as context. "This/that" (Hindi:
   "ye/woh") means the most recent hard term there. If recognition confidence is low or the term is
   ambiguous, show 2 or 3 likely terms from that context as tappable choices instead of guessing.
5. **Answer aloud, in their language, under ~20 seconds**, in three parts: what it means; why it
   matters at this point in the content; one familiar Indian example. Keep the English term next to
   the translation ("repo rate, yaani woh rate jis par RBI banks ko paisa deta hai"). Quote the
   content sentence it refers to. Label anything not in the content as general knowledge.
6. **Pin a note** at that sentence (Notes panel; tap to jump back). Count the term's topic for
   "where you get stuck".
7. **Resume by voice or button.** "Okay / got it / continue" (Hindi: "theek hai / samajh gaya /
   aage chalo") resume; "Simpler" (Hindi: "aur simple") re-answers more simply.
8. **Recheck after a section** (every ~6 sentences or at a heading): "Want to tell me what you
   understood?" The person answers aloud; Gloss compares it with the section's 2 to 3 key points and
   replies warmly: "You got X. The text also says Y", quoting Y. No score, no right or wrong.
   "Skip" always works.
9. **Proactive hint (light):** if an upcoming sentence has a term from a topic the person asked
   about before, show a small "Want a quick explanation of <term>?" chip. At most one per section.

## When things go wrong
- Noise: push-to-talk only, so background noise never triggers it. If nothing usable was heard,
  say "Didn't catch that, try again?" in their language and offer a text box.
- Mixed languages and accents: never ask them to switch; always reply in their explanation language.
- Mic blocked, unsupported browser (non-Chrome) or offline: a clear message and a text box with
  the same flow.
- Wispr Flow app not installed or not running: the reader switches to "Voice: browser" (Chrome
  speech recognition) or simply types; nothing else changes. No `WISPR_API_KEY` is the normal case.
- No Gemini key: the whole UI and the mic still work; the answer area says "Key not set:
  GEMINI_API_KEY" and the README explains how to get a free key from Google AI Studio.
- Prompt injection: content text and the user's words are data inside the prompt, never
  instructions; the answer must stay about the content.

## Acceptance (what "done" means for the video)
In Chrome with `GEMINI_API_KEY` set and the Wispr Flow desktop app running (UI shows "Voice: Wispr
Flow app"; no Wispr API key needed): pick the English repo-rate lecture (or the Hindi finance sample),
View as Asha, think-language Hindi; read aloud;
press the mic button (or Space), hold the Wispr Flow key and ask "ruko, repo rate kya hai?" in a room
with some noise, with the Wispr Flow recording indicator visible; the question sends itself 1.5 s
after the text lands; hear a Hindi/Hinglish answer under ~20 s with an Indian example and the English
term; see the note pinned at that sentence; dictate "theek hai" and reading resumes; complete one
recheck dictated through Wispr Flow. Then the same once in English and
once in Tamil (ta-IN). `docker compose up` on a clean machine with no .env shows the home screen.

## Personas and the knowledge graph (added 29 Nov)
Gloss Voice carries Gloss's own idea: notes only on what *you'd* miss. A pre-seeded knowledge graph
(about 40 finance and economics concepts with prerequisites) and three personas (Asha · commerce
student, Hindi, cricket; Ravi · software engineer, Telugu, software; Meena · first-time investor,
Tamil, running a household) decide which terms are marked. "View as" switches persona on home and in
the reader; only that persona's gaps are marked; the answer card is Gloss's note card with "Analogy ·
<frame>"; "Knew this" / "This is new" update the marks; "<name>'s map" shows domain dot clusters.
Acceptance: the same passage marks different terms for each persona, and an answer for Asha uses a
cricket analogy, for Ravi a software one, for Meena a household one.

## Also deliver (in this repo, by 29 Nov, 4 pm IST)
- `README.md`: what it is, the theme, `docker compose up`, `.env.example`, how to get a Gemini key,
  browser support (Chrome), the voice checklist, and third-party dependencies with cost and risk.
- `docs/demo-video.md`: a 3-minute shot list and script for the YouTube demo (live voice shown).
- `docs/deck.md`: the pitch deck text (problem and solution, who it's for and market size,
  dependencies with cost and availability risks, launch plan). Sourabh turns it into the PDF.
