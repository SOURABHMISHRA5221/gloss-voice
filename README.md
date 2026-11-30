<div align="center">

<img src="brand/margo-hero-happy.svg" alt="Margo, the Gloss mascot: a smiling page" width="96">

# Gloss Voice

**Consume content in the language you think in.**

Wispr Flow made voice work for Hinglish. Gloss Voice makes that voice useful for learning: ask
about the exact sentence you're stuck on, in the language you think in.

Built for **India Runs on Voice** · a Scaler × Wispr Flow hackathon · Round 2 · Inclusive education

<img alt="Scaler × Wispr Flow: India Runs on Voice" src="https://img.shields.io/badge/Scaler%20%C3%97%20Wispr%20Flow-India%20Runs%20on%20Voice-0f766e">
<img alt="Voice: Wispr Flow app" src="https://img.shields.io/badge/Voice-Wispr%20Flow%20app-134e4a">
<img alt="Answers: Gemini" src="https://img.shields.io/badge/Answers-Gemini-134e4a">
<img alt="Run: docker compose up" src="https://img.shields.io/badge/Run-docker%20compose%20up-134e4a">
<img alt="Languages: Hindi · Hinglish · Tamil · Telugu · English" src="https://img.shields.io/badge/Languages-Hindi%20%C2%B7%20Hinglish%20%C2%B7%20Tamil%20%C2%B7%20Telugu%20%C2%B7%20English-134e4a">
<img alt="Tests: 280 + 64 + 120 passing" src="https://img.shields.io/badge/Tests-280%20%2B%2064%20%2B%20120%20passing-15803d">

[Live demo](https://gloss-voice-1039654112969.asia-south1.run.app) ·
Demo video: coming soon ·
[Deck](docs/deck.md) ·
[Quick start](#quick-start)

<img src="docs/images/app-note.png" alt="The Gloss Voice reader: the English repo-rate lecture viewed as Asha, with repo rate underlined, and a note card for repo rate in Hindi with a cricket analogy, labelled general knowledge, and Listen and speed controls" width="900">

<sub>A real capture of the live app with a real Gemini answer: Asha clicked the underlined "repo
rate", and the note explains it in Hindi with a cricket analogy, the English term kept.</sub>

</div>

## Contents

[Two layers](#two-layers) ·
[The problem](#the-problem) ·
[What it does](#what-it-does) ·
[Personas and the knowledge map](#personas-and-the-knowledge-map) ·
[How it works](#how-it-works) ·
[Quick start](#quick-start) ·
[Set up Wispr Flow](#set-up-wispr-flow) ·
[How we tested it](#how-we-tested-it) ·
[Dependencies, cost and risk](#dependencies-cost-and-risk) ·
[Privacy](#privacy) ·
[Troubleshooting](#troubleshooting) ·
[Team](#team) ·
[Credits and licence](#credits-and-licence)

## Two layers

**Gloss is context from your world.** It doesn't underline every hard word, only the ones *you*
would miss, and it explains them with examples from your world: cricket for a commerce student,
software for an engineer, running a household for a first-time investor.

**Gloss Voice is context in your language.** In the middle of a lecture, ask out loud the way you
talk ("ruko, ye kya hai?") and get a short answer about *that* sentence, in kind: Hinglish in,
Hinglish out; Tamil in, Tamil out.

## The problem

You understand the idea in Hindi. The lecture is in English. One word breaks the sentence: "repo
rate", "expense ratio", "chlorophyll". Stopping to search breaks the flow, the search result
doesn't know which sentence you were on, and it explains the word for someone else. So people nod
along and give up.

## What it does

1. **Pick a passage and who's reading.** One card on the home screen sets the language you think in
   and the reader you're viewing as. Six samples ship (finance in Hindi, English, Tamil and Telugu,
   and a science lesson), or use **Paste your own text**.
2. **Read or listen.** Gloss reads aloud sentence by sentence (Read aloud / Pause), in a natural
   Google voice on the live demo and your browser's voice otherwise, and always knows where you
   are. Answer cards have Listen, Pause, Resume, Stop, a 0.9× / 1× / 1.15× speed and a "Read
   answers aloud" switch.
3. **Only your gaps are underlined.** Click or tap one (or Tab to it and press Enter) and a note
   opens for that term. That's the quiet path; no microphone needed.
4. **Or ask out loud.** Press Space, hold your Wispr Flow key and ask the way you talk, in Hinglish,
   Hindi, Tamil or English. Wispr Flow types it into the box (the box shows "Typed by Wispr Flow"),
   and Gloss sends it 1.5 seconds later. For Telugu, switch the header to "Voice: browser" (Chrome's
   speech recognition); Wispr Flow doesn't list Telugu.
5. **Gloss finds "this".** It reads "this" or "ye" from the sentence you're on and the two before
   it, and offers two or three choices when it isn't sure.
6. **A short answer in your language**: what it means, why it matters in this sentence, and an
   analogy from your world, with the English term kept, the sentence quoted, and anything not in
   the text labelled general knowledge. It's spoken too, unless you turn "Read answers aloud" off.
7. **A note is pinned at that sentence**, and every note in the Notes list opens its full card
   again. Say "theek hai" or "understood, thanks" to carry on, or "aur simple" for a simpler answer.
8. **A recheck after each section**: say what you understood, and Gloss tells you what you got and
   what the text also says. No score, no right or wrong.
9. **What's next.** In the last section and after the recheck (not for pasted text): a few videos, articles and podcasts for the terms you asked about or marked
   "This is new", each labelled "Suggested from YouTube" or "Suggested from the web", and marked
   "Ready for you" or "A stretch: read up on interest rate first" from the concept map (no model
   involved). A note's **Learn more** and the home screen's "Or find something to learn" search
   box use the same sources.

<table border="0">
  <tr>
    <td valign="top"><img src="docs/images/landing-hero.png" alt="The Gloss Voice landing page: the headline 'Consume anything. Understand all of it. In your language.' beside a real Hinglish answer card for repo rate with a cricket analogy and a 'Typed by Wispr Flow' tag on the question" width="620"></td>
    <td valign="top"><img src="docs/images/app-phone.png" alt="The Gloss Voice reader on a phone: the repo rate note card in Hindi with a cricket analogy, above the ask bar" width="220"></td>
  </tr>
</table>

<sub>Left: the landing page at <code>/</code> (the app itself is at <code>/app</code>). Right: the
same note on a phone. Both are real captures of the live app, 30 Nov.</sub>

## Personas and the knowledge map

Gloss doesn't underline every hard word. It keeps a map of 56 concepts in six areas (five in
finance, one in plant science), and marks only the ones a reader is likely to miss. Three sample readers ship with the app, and **View
as** switches between them:

- **Asha · commerce student** (thinks in Hindi; cricket analogies) knows inflation and the RBI's
  committee from class, but not the repo rate or how it reaches a loan.
- **Ravi · software engineer** (Telugu; software analogies) knows funds, home loans, EMIs and the
  repo rate itself, but not how the RBI sets it or how a change reaches his loan.
- **Meena · first-time investor** (Tamil; running-a-household analogies) knows deposits and EMIs
  but is new to funds, home loans and policy rates.

<img src="docs/images/personas.png" alt="The first section of the English repo-rate lecture three times: for Asha only repo rate is underlined; for Ravi Monetary Policy Committee and basis points; for Meena all three. Each shows a small inline hint chip in the reader's language" width="620">

<sub>The same section of the English lecture, top to bottom, as Asha (1 marked term), Ravi (2) and
Meena (3), each with a small hint chip in their own language.
Across the whole lecture: Asha 5, Ravi 4, Meena 8.</sub>

Each note has **Knew this** / **This is new**. The choice is saved per persona in your browser, and
the marks and the map update at once. Asking a question pins a note; only these two buttons move
the map.

<img src="docs/images/knowledge-map.png" alt="The knowledge map section of the landing page: concept dots grouped into six areas, filled for known and hollow for new, with a View as control and a sample line marked for Asha" width="900">

<sub>The knowledge map on the landing page: filled dots are known, hollow dots are new to the
chosen reader.</sub>

The concepts live in `data/graph.json` and what each persona knows in `data/personas.json`;
`python tools/check_graph.py` checks them against the samples.

## How it works

One Docker service: Python 3.12 and FastAPI serve the API and a plain HTML/CSS/JS front end (no
build step) on port 8000.

```mermaid
flowchart TB
  subgraph PC["Your computer"]
    L([Learner])
    W[Wispr Flow app]
    B[Chrome Web Speech]
    FE[Gloss front end]
    LS[(localStorage)]
  end
  subgraph SV["Gloss server"]
    API[FastAPI]
    D[(graph + personas)]
  end
  subgraph GG["Google"]
    GM[Gemini]
    TTS[Cloud Text-to-Speech]
  end
  WA[Wispr Flow API]

  L -->|"holds key, speaks"| W
  W -->|"types into the box"| FE
  L -.->|"browser voice"| B
  B -.->|"sent on release"| FE
  FE -->|"POST /api/explain"| API
  D -->|"gaps and frame"| API
  API -->|"prompt"| GM
  GM -->|"three-part answer"| API
  API -->|"answer"| FE
  FE -->|"POST /api/tts"| API
  API -->|"text"| TTS
  TTS -->|"audio"| API
  FE -->|"card, voice, note"| L
  FE <-->|"notes and marks"| LS
  FE -.->|"token: built, not live"| API
  FE -.->|"audio: built, not live"| WA
```

Solid arrows are the path the demo uses:

- **Wispr Flow app → front end:** Wispr Flow types your words into the question box, and the box
  sends itself 1.5 seconds after the text stops changing.
- **Front end → FastAPI:** `POST /api/explain` carries the question, the current sentence and the two
  before it, the hard terms in view, and the persona.
- **Graph and personas:** `data/graph.json` and `data/personas.json` decide which terms are gaps for
  the persona, and supply its frame (cricket, software, running a household), its known concepts and
  our definition of the term for the prompt.
- **Gemini:** `gemini-3.5-flash-lite` by default. The answer comes back with the English term and the
  quoted sentence; the front end shows the card and pins a note at the line.
- **Cloud Text-to-Speech:** the front end asks `POST /api/tts` for each sentence it reads aloud and
  for spoken answers; the server picks a Chirp 3 HD voice for the language where one exists (else Neural2 or WaveNet), caches the audio, and
  answers 503 when it can't, so the browser falls back to `speechSynthesis`.
- **localStorage:** notes, "where I get stuck" counts, and Knew this / This is new per persona.

Dotted arrows are the fallback and the unused engine. "Voice: browser" uses Chrome's speech
recognition: hold Space or the mic, and the words are sent once, on release. The Wispr Flow API
engine (the front end asks `POST /api/wispr/token` for a short-lived client token, then streams audio
to Wispr over a WebSocket) is built and tested against Wispr's documented protocol but hasn't run
live, because we didn't get API access in time. It's offered only when `WISPR_API_KEY` is set (see
`docs/wispr.md`).

One question, end to end:

```mermaid
sequenceDiagram
  actor R as Reader
  participant W as Wispr Flow
  participant F as Front end
  participant S as Server
  participant G as Gemini
  R->>F: Space
  F->>F: pause, focus box
  R->>W: "ruko, ye kya hai?"
  W->>F: types into the box
  F->>F: 1.5 s quiet, send
  F->>S: POST /api/explain
  S->>S: "ye" = latest term
  alt several terms there
    S-->>F: 2-3 choices
    R->>F: taps one
    F->>S: asks again
  end
  S->>G: prompt
  G-->>S: three-part answer
  S-->>F: answer
  F->>R: speaks it, pins a note
  R->>W: "theek hai"
  W->>F: types into the box
  F->>F: resume word: keep reading
```

"ye" means the latest hard term in the last three sentences. If that sentence holds several, the
server offers two or three choices without calling Gemini, and tapping one asks again about that
term. The prompt carries the language, the persona's frame and known concepts, and our definition
of the term; the answer has what it means, why it matters here and an analogy, with the English
term and the quoted sentence. "theek hai" is checked as a resume word before anything is sent as a
question.

The recheck works the same way: `POST /api/recheck` compares what you said with the section's key
points. Notes and "where I get stuck" counts stay in your browser's localStorage. No accounts.

## Quick start

You need Docker. Nothing else.

```bash
docker compose up --build
```

Open **http://localhost:8000** in desktop Chrome for the landing page, and
**http://localhost:8000/app** for the app (the home screen, the reader, the "Voice: Wispr Flow app"
label). Both load with **no `.env` and no keys**; anything that needs a key says "Key not set:
GEMINI_API_KEY" instead of failing. The live demo uses the same paths, and the maintainer deploys
it to Google Cloud Run with `tools/deploy.sh`. It shares our Gemini key, so it's rate limited; run
it locally for heavy use.

To get answers, add a Gemini key:

```bash
cp .env.example .env    # .env is git-ignored; never commit it
docker compose up --build
```

In `.env`, replace the placeholder on the `GEMINI_API_KEY` line with your own key. That's the only
key the demo needs. Get one free at [Google AI Studio](https://aistudio.google.com/apikey) (Create
API key). The free tier is enough to try the app; it has lower rate limits, and Google may use
free-tier prompts to improve its products
([Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)), so don't paste private text
while on it.

<details>
<summary>All environment variables</summary>

`.env.example` is the source of truth. A line left as the placeholder (or empty) is treated as not
set.

| Variable | What it does | Without it |
|---|---|---|
| `GEMINI_API_KEY` | Answers and rechecks (Google Gemini). The only key the demo needs. | UI and voice work; the answer area shows "Key not set: GEMINI_API_KEY" |
| `GEMINI_MODEL` | Which Gemini model to use | Default `gemini-3.5-flash-lite` |
| `GEMINI_DAILY_CAP` | Most Gemini calls (questions plus rechecks) the server makes per day. Past it, people see a friendly message starting "Gloss is busy right now" (reading and notes keep working) | Default 2000 |
| `RATE_LIMIT_PER_MINUTE` | Questions and rechecks allowed per minute from one client IP address. Past it, the same friendly busy message | Default 20 |
| `TTS_ENABLED` | Turns on Google Cloud Text-to-Speech outside Cloud Run (uses your default Google credentials; on automatically on Cloud Run) | Default false: read-aloud uses the browser's voice |
| `TTS_DAILY_CHAR_CAP` | Most characters sent to Google Cloud Text-to-Speech per day. Past it, read-aloud falls back to the browser's voice | Default 200000 |
| `YOUTUBE_API_KEY` | Optional. Videos in What's next, Learn more and Search | No videos |
| `YOUTUBE_DAILY_SEARCHES` | Most YouTube searches per day (each costs 100 of the key's 10,000 daily units) | Default 40 |
| `TAVILY_API_KEY` | Optional. Articles and podcasts in What's next, Learn more and Search | No articles or podcasts |
| `TAVILY_DAILY_SEARCHES` | Most Tavily searches per day | Default 150 |
| `WISPR_API_KEY` | Optional. Turns on the Wispr Flow API engine (API access goes through the Wispr developer platform; see the [API docs](https://api-docs.wisprflow.ai)). The key stays on the server; the browser only gets a short-lived client token | The normal case: voice is the Wispr Flow app or the browser |
| `WISPR_API_BASE`, `WISPR_TOKEN_SECONDS` | Wispr API endpoint and client-token lifetime | Sensible defaults |

</details>

<details>
<summary>Sample content and browser support</summary>

Six passages, written for this project and free to share, in `samples/` as JSON (add your own in
the same format):

- **Hindi (Hinglish-friendly) exam-prep lecture:** repo rate and inflation.
- **English finance lecture:** how the RBI's repo rate reaches your home-loan EMI.
- **English business-news article:** mutual funds and the expense ratio.
- **Tamil lecture:** savings, simple and compound interest.
- **Telugu lecture:** savings, compound interest and the rule of 72.
- **English science lesson (NCERT-style):** how plants make their food, photosynthesis, so the same
  flow works beyond finance.

Each has 3 or 4 sections with key points (used by the recheck) and hard terms (used for anchoring,
marks, hints, and as context for the Wispr API).

Gloss is built and tested in **desktop Chrome**. "Voice: browser" needs Chrome's Web Speech API.
With the Wispr Flow app, Gloss only needs a text box to receive the dictation. In any other browser,
or with the mic blocked, Gloss shows a clear message and a text box that runs the same flow.
Offline, reading still works and Gloss says you're offline; voice and answers need the internet.
Answers are always shown as text as well as spoken.

</details>

## Set up Wispr Flow

1. Download Wispr Flow from [wisprflow.ai](https://wisprflow.ai) and install it. It runs on macOS 12
   or later and Windows 10 or 11 (x64); Linux and Chromebooks aren't supported
   ([system requirements](https://docs.wisprflow.ai/articles/1036674442-supported-devices-and-system-requirements)).
2. Open it and sign in. The free plan is enough for a demo (2,000 words a week, per the FAQ on
   [wisprflow.ai](https://wisprflow.ai)).
3. Grant the permissions it asks for during setup (the microphone, and whatever it needs to type
   into other apps).
4. Pick your language in Wispr Flow (Settings → General → Languages, or the language picker in the
   Flow bar). Wispr detects **one language per dictation**, not per word, so:
   - for mixed Hindi and English, choose **Hinglish** (Hindi in Latin letters, English as normal);
   - for Tamil, choose **Tamil** (Wispr can't detect Tamil from speech on its own);
   - for **Telugu**, Wispr's language guide doesn't list Telugu, so we don't claim Wispr Flow
     supports it: Telugu readers switch the header to **"Voice: browser"** (Chrome's Telugu
     recognition, te-IN) or type;
   - for English, choose English or auto-detect.
   ([Wispr's multi-language guide](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages))
5. In Gloss (`/app`), press the mic button or Space. The question box shows "Hold your Wispr Flow
   key and ask in any language". **Hold the Wispr Flow key** (**Fn** on a Mac, **Ctrl + Opt** on a
   Mac without an Fn key, **Ctrl + Win** on Windows), speak, and let go. The Wispr Flow bar shows
   it's recording while you hold.
   ([default shortcuts](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation))
6. Your words land in the box and send themselves 1.5 seconds after the text stops changing. Typing
   works the same way.

No Wispr Flow app? Switch the header to **"Voice: browser"** to use Chrome's speech recognition
instead, or just type.

## How we tested it

Measured on 30 Nov 2026 at commit `de48b61`, with no keys (the model and Wispr are faked in the
automated tests).

**API tests (pytest): 280 passed**, in a few seconds.

- `test_api.py`: routes, the `{error, code}` shape, sample loading (broken and misnamed files
  skipped, unsafe ids refused), static files and security headers.
- `test_explain.py`: the explain contract, a missing key giving `key_not_set`, terms spoken in
  Devanagari, "this" meaning the most recent hard term, and ambiguous questions offering choices
  without calling the model.
- `test_recheck.py`: what you caught, missed or put differently, out-of-range answers ignored, and
  no score or right/wrong words.
- `test_anchor.py`: a named term beats recency, longer terms aren't mistaken for shorter ones, Tamil
  pointing words, and the fallback when no hard term is in view.
- `test_graph.py`: the graph and persona loaders, `/api/personas`, `/api/graph`, persona-aware
  samples and explain, and that every persona sees different gaps on every sample.
- `test_limits.py`: the per-IP rate limit (including forged forwarding headers), the sliding
  window, the daily Gemini cap and `$PORT`.
- `test_telugu.py`: Telugu codes, script, spoken spellings, explain and recheck end to end.
- `test_wispr.py`: the Wispr token route against a faked Wispr (no key, documented request,
  settings, the org key never reaching the browser).
- `test_pages.py`: the landing at `/`, the app at `/app`, the redirect, HEAD requests and static
  paths.
- `test_brand.py`: `/brand/` content types and caching, no directory listing, no path traversal, no
  `.env` through it.
- `test_downloads.py`: the Wispr dictionary downloads, and that nothing else in `data/` is served.
- `test_tts.py`: `/api/tts` against a faked Google client: voice choice (Chirp 3 HD first), the
  cache, the daily character cap, the rate limit and the 503 fallback.
- `test_round3.py`: "understood, thanks", "theek hai, shukriya" and similar resume in every language
  while real questions containing those words still get answered; no answer card with an empty body;
  clicked terms get a full note.
- `test_recs.py`: What's next, Learn more and Search against faked YouTube and Tavily: caps, the
  24-hour cache, readiness from the graph, and that only term labels and typed words are sent.
- `test_files_readable.py`: every served file is readable by the app's non-root user.

**Front-end logic (node --test): 64 passed.** `tests/js` (48): auto-send after 1.5 s, the Wispr
message protocol and audio encoding, the audio worklet. `tests/web` (16): resume, simpler and skip
words (Hindi, Tamil, Telugu, English), questions not mistaken for commands, the default voice mode,
language codes, general-knowledge labels per part, Telugu voice detection, paste parsing and hints.

**Browser end-to-end (Playwright, headless Chrome): 120 checks passed.** Wispr Flow app mode 41,
personas 29, landing knowledge map 16, busy and rate-limit messages 10, theme 9, push-to-talk 8,
Telugu 7. The landing map test runs against the real server with no key: the live graph, keyboard
focus, "Knew this", and contrast, tap-target and overflow checks at 390 and 768 px (light) and 390
and 1440 px (dark). The others run against the app's mock mode.

**Knowledge graph:** `python tools/check_graph.py` prints OK: 56 concepts in 6 domains, all 63 distinct
hard terms across the 6 samples matched to exactly one concept, no prerequisite cycles, and on every
sample the three personas see different gaps:

| Sample | Hard terms | Asha | Ravi | Meena |
|---|---:|---:|---:|---:|
| English lecture: repo rate and your EMI | 11 | 5 | 4 | 8 |
| English news: mutual funds | 19 | 15 | 3 | 19 |
| English science: photosynthesis | 8 | 3 | 2 | 5 |
| Hindi lecture: repo rate and inflation | 19 | 8 | 13 | 16 |
| Tamil lecture: savings and interest | 11 | 1 | 1 | 3 |
| Telugu lecture: savings and the rule of 72 | 10 | 3 | 2 | 4 |

The numbers are gap terms per persona; on the Tamil lecture Asha and Ravi each miss one term, but
different ones (real return, recurring deposit).

**Limits:** the 21st request in a minute from one IP gets 429; past the daily cap the server answers
503 with a friendly busy message.

**Live Gemini checks:** Hindi, English, Tamil and Telugu answers and rechecks, about 1 to 2 seconds
each.

**Review loop:** an independent reviewer agent ran until it said SHIP. A UX-review agent checked
every main state at 390, 768 and 1440 px in light and dark: round 1 FIX, round 2 PASS on 84
screenshots. Against the old look, text contrast failures went from 246 to 0, control edges from 150
to 0 and small tap targets from 70 to 0.

**Reproduce it:**

```bash
docker compose run --rm app pytest            # 280 API tests (or: pip install -r requirements-dev.txt && pytest)
node --test tests/js/*.test.mjs               # 48 (Node 22+, on the host)
node --test tests/web/*.test.mjs              # 16
python tools/check_graph.py                   # graph and personas against the samples
# Browser tests need Playwright and Google Chrome on the host, and the app on :8000:
python tests/web/e2e_landing_map.py
GLOSS_URL=http://localhost:8000/app python tests/web/e2e_personas.py   # likewise e2e_busy, e2e_push_to_talk, e2e_telugu, e2e_theme, e2e_wispr_app
```

<details>
<summary>Manual voice checklist (real microphone and the Wispr Flow app)</summary>

Run this in Chrome before a demo, with `GEMINI_API_KEY` set and the Wispr Flow app running and
signed in. No Wispr API key is needed. Open **http://localhost:8000/app**; the header should say
**"Voice: Wispr Flow app"**.

1. Home: View as **Asha** (think-language Hindi), pick the English repo-rate lecture, explanations
   in "My language". "repo rate" is underlined.
2. In Wispr Flow, choose **Hinglish**.
3. Press **Read aloud**. Sentences are highlighted one by one as they're spoken.
4. With some background noise (a fan, a TV), press the mic button or Space. Reading pauses and the
   box says "Hold your Wispr Flow key and ask in any language".
5. Hold the Wispr Flow key and say "ruko, repo rate kya hai?". The Wispr Flow recording indicator
   shows while you hold. Let go: the text lands in the box and sends itself about 1.5 s later.
6. Within about 20 seconds you hear a Hindi answer that keeps "repo rate" in English, quotes the
   sentence, and gives a cricket analogy ("Analogy · cricket"). The text appears too.
7. A note is pinned at that sentence in the Notes panel. Tapping it jumps back to the sentence.
8. Mic or Space, hold the key, dictate "theek hai". Reading resumes. Ask again and dictate
   "aur simple": a simpler answer.
9. At the end of the section, Gloss asks what you understood. Dictate a sentence or two into the
   recheck box with Wispr Flow. The reply says what you got and what the text also says, with a
   quote, and no score. Try "skip" once too.
10. Switch View as to **Ravi**: "repo rate" loses its underline; "Monetary Policy Committee" and
    "basis points" are marked.
11. Ask just "ye kya hai?" near the end of the Hindi passage (where repo rate and reverse repo rate
    are both close by). You should get tappable choices instead of a guess.
12. English: pick the English news sample, think-language English, Wispr Flow on English or
    auto-detect. Ask about "expense ratio"; the answer comes back in English.
13. Tamil: View as **Meena**, pick the Tamil sample, and choose **Tamil** in Wispr Flow. Ask about
    "compound interest"; the answer comes back in Tamil. Check whether Wispr writes the English term
    in Latin letters or Tamil script; Gloss should cope with both.
14. Telugu: pick the Telugu sample, think-language Telugu, and switch the header to **"Voice:
    browser"** (Wispr's language guide doesn't list Telugu). Hold the mic button or Space and ask
    about "compound interest" or "rule of 72"; the answer comes back in Telugu. Typing works too.
15. Switch the header to **"Voice: browser"** with another sample: hold the mic button or Space and
    ask in Chrome's speech recognition (language from your "I think in" choice). It still works.
16. Send an empty box, or dictate nothing: "Didn't catch that, try again?" in your language.
17. Block the mic in Chrome's site settings and reload: in browser mode a clear message and the text
    box; the Wispr Flow app mode still works (Wispr Flow has its own mic permission).
18. Remove `GEMINI_API_KEY` and restart: voice still works and the answer area says
    "Key not set: GEMINI_API_KEY".

</details>

## Dependencies, cost and risk

| Dependency | Used for | Cost | Availability risk | If it fails |
|---|---|---|---|---|
| **Wispr Flow app** (Mac, Windows, iPhone and Android 13+, per [wisprflow.ai](https://wisprflow.ai); Gloss is tested on desktop Chrome) | Voice input (primary) | Free plan: 2,000 words a week (FAQ on [wisprflow.ai](https://wisprflow.ai)). Pro in India: ₹400 per user a month, or ₹320 a month billed annually; students get 50% off; UPI and cards accepted ([India page](https://wisprflow.ai/india)). Elsewhere: $15 a month or $12 billed annually ([pricing](https://wisprflow.ai/pricing)) | Each learner has to install it and sign in; no Linux or Chromebook; needs internet; one language per dictation, so Hinglish or Tamil (supported, but chosen in settings) is picked in the app; Telugu isn't listed in [Wispr's language guide](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages) | Switch to "Voice: browser" (Telugu readers use this), or type |
| **Wispr Flow API** | Voice input with passage terms as context (optional) | Billed on usage through the Wispr developer platform; no public rate ([billing](https://api-docs.wisprflow.ai/usage_billing)) | Access-gated: we didn't get access in time. Built and tested against the documented protocol, not yet run live | Off unless `WISPR_API_KEY` is set; the app and browser modes don't need it |
| **Google Gemini API** (AI Studio key) | Explanations and rechecks | Free tier for testing. The default is a Flash-Lite model, chosen because it answered in about 1 to 2 seconds in our tests; at Google's published paid rates an answer (about 2,000 tokens in, 300 out) costs a fraction of a US cent ([pricing](https://ai.google.dev/gemini-api/docs/pricing)) | Rate limits on the free tier (we saw 429s on the larger Flash models); model names get retired, so the model is a setting, not code | The UI and voice keep working; answers show "Key not set" or a clear error |
| **Chrome Web Speech API** | "Voice: browser" mode | Free | Chrome only; Chrome sends the audio to Google's servers; one language at a time, weaker for Tamil and code-mixed speech | Wispr Flow app, or the text box |
| **Google Cloud Text-to-Speech** (`POST /api/tts`; Chirp 3 HD voices where they exist) | Natural voice for reading aloud and spoken answers | Chirp 3 HD: first 1 million characters a month free, then US$30 per million (Neural2 US$16, WaveNet US$4) ([pricing](https://cloud.google.com/text-to-speech/pricing)). A 60-word answer is roughly 350 characters: free within the monthly million, about one US cent after it. Repeated sentences come from an in-memory cache and cost nothing; `TTS_DAILY_CHAR_CAP` (default 200,000 characters, at most about US$6 a day) bounds the spend | Needs Google Cloud credentials (on Cloud Run, the service account; elsewhere it's off unless `TTS_ENABLED=true`); per-IP rate limit and the daily cap | The server answers 503 `tts_unavailable` and the browser falls back to `speechSynthesis` |
| **YouTube Data API v3** (`YOUTUBE_API_KEY`, optional) | Videos in What's next, Learn more and Search | Free quota: 10,000 units a day, and one search costs 100 ([quota costs](https://developers.google.com/youtube/v3/determine_quota_cost)). `YOUTUBE_DAILY_SEARCHES` (default 40) keeps us well inside it; every query is cached for 24 hours | Quota runs out or the key is missing | No videos; the panel shows what's left, or hides when empty. The reader never sees an error |
| **Tavily search** (`TAVILY_API_KEY`, optional) | Articles and podcasts in What's next, Learn more and Search | Free plan: 1,000 credits a month, and a basic search costs one; then US$0.008 a credit pay-as-you-go ([pricing](https://www.tavily.com/pricing)). `TAVILY_DAILY_SEARCHES` (default 150) and a 24-hour cache bound it | At the full daily cap the free month's credits last about a week; then Tavily refuses until they reset | No articles or podcasts; same as above |
| **Browser `speechSynthesis`** | Reading aloud when Cloud TTS is off or unavailable | Free | Voices vary by OS and sound robotic; some machines have no Tamil or Hindi voice | Text is always shown, with a note such as "No Tamil voice on this device" |
| **Python packages** (FastAPI, Uvicorn, google-genai) | Server | Free, open source | Low | Pinned in the requirements |

## Privacy

- **Gloss Voice never receives your audio. Voice is handled by Wispr Flow under its own policy;
  only the words of your question reach our server.** Wispr's
  [pricing page](https://wisprflow.ai/pricing) says you can opt out of model training at any time.
  In "Voice: browser" mode Chrome handles the audio under Google's policy instead. With the API
  engine it would stream from your browser straight to Wispr.
- The server passes the words of your question to Gemini to answer.
- What's next, Learn more and Search send only term labels from the lesson (for example "repo
  rate"), the words you type into the search box, and fixed words like "explained" to YouTube and
  Tavily. Never your question, your recheck answer, your IP address or any id.
- Read-aloud sends the text being spoken (passage sentences and answers, never anything you said
  aloud) to Google Cloud Text-to-Speech, and plays the audio it returns.
- The server doesn't log what people say, and there are no user ids.
- Passage text and your words are treated as data inside the prompt, never as instructions.

## Troubleshooting

<details>
<summary>Common problems and fixes</summary>

- **"Key not set: GEMINI_API_KEY" in the answer area:** expected with no Gemini key. The API answers
  HTTP 503 with `{"error": "...", "code": "key_not_set"}` and the UI shows the message instead of
  crashing. Add the key to `.env` and restart with `docker compose up --build`.
- **"Gloss is busy right now…":** either too many questions came from your IP address in a minute
  (`RATE_LIMIT_PER_MINUTE`, default 20; wait a moment), or the server reached its daily Gemini cap
  (`GEMINI_DAILY_CAP`, default 2000; it resets each day). On your own copy, raise either one in
  `.env`.
- **Nothing appears when you hold the Wispr Flow key:** check the Wispr Flow app is running and
  signed in, has the microphone and other permissions it asked for during setup, and that the Gloss
  question box has focus (press the mic button or Space first). Wispr Flow needs an internet
  connection.
- **Hindi comes out in Devanagari, or Hinglish comes out wrong:** choose Hinglish in Wispr Flow's
  languages. Both scripts work in Gloss.
- **Tamil comes out as another language:** choose Tamil explicitly in Wispr Flow; it can't detect
  Tamil from speech on its own.
- **"Voice: browser" does nothing:** use desktop Chrome and allow the microphone for localhost in
  Chrome's site settings, or type.
- **Check what the server sees:** `curl localhost:8000/api/health` returns
  `ok`, and true/false for `gemini`, `wispr` (the optional API key), `tts`, `youtube` and
  `web_search`, plus `tts_error` naming why natural voice last failed.

</details>

## Team

- Sourabh Mishra
- Ashritha Akula

## Credits and licence

- Built during **India Runs on Voice**, a Scaler × Wispr Flow hackathon ("India has a billion voices.
  Build for them."), Round 2: The build, in the Inclusive education theme. Gloss Voice is an independent
  project and isn't made by Scaler or Wispr Flow.
- Voice input by the [Wispr Flow](https://wisprflow.ai) app; answers by Google Gemini; read-aloud
  voices by Google Cloud Text-to-Speech.
- Fonts: Schibsted Grotesk and Source Serif 4, under the SIL Open Font License (`brand/fonts/OFL.txt`).
- Code, sample passages and the concept map were written during the hackathon for this repository. The sample passages are illustrative teaching text, not financial advice. The
  repository doesn't include a licence file yet.
