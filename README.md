# Gloss Voice

**Ask "ruko, ye kya hai?" in the middle of a lecture, in the language you think in, and get an
answer about *that* sentence in under 20 seconds.**

Built for Wispr's *Build for Bharat* hackathon, Round 2. Theme: **Inclusive education**.

**Live demo:** <https://gloss-voice-1039654112969.asia-south1.run.app> (shared Gemini key, so it's rate limited; run it locally for heavy use).

## What it is

Millions of students in India learn from content that isn't in the language they think in, or that
assumes knowledge they don't have: a Tamil speaker in a Hindi lecture, a Marathi student reading an
English finance article, a first-time investor hearing "repo rate" with no background. Stopping to
search breaks the flow, and search answers are written for someone else, so people nod along and
give up.

Gloss Voice puts a voice question inside the moment of confusion:

1. Pick a passage (or paste your own) and say which language you think in.
2. Read it, or let it read aloud sentence by sentence. Gloss always knows where you are.
3. Press the mic button (or Space). Reading pauses and the question box is ready. Hold your Wispr
   Flow key and ask however you speak: Hinglish, Tamil, Indian English. (Telugu works through
   "Voice: browser" or typing; see below.) When you let go, Wispr Flow
   types your words into the box, and Gloss sends them 1.5 seconds later.
4. Gloss works out what "this" or "ye" means from the last three sentences. If it isn't sure, it
   shows two or three likely terms to tap.
5. It answers aloud in your language, in three parts: what it means, why it matters here, and one
   familiar Indian example. The English term stays next to the translation, the sentence it refers
   to is quoted, and anything not in the passage is labelled general knowledge.
6. A note is pinned at that sentence. Say "theek hai" or "got it" to carry on, or "aur simple" for
   a simpler answer.
7. After each section Gloss asks what you understood, listens, and replies warmly with what you got
   and what the text also says. No score, no right or wrong. "Skip" always works.

**Voice in is the Wispr Flow app.** Wispr Flow dictates into any text box on your computer, so the
question box and the recheck box are built as dictation targets. The header shows the voice mode:
**"Voice: Wispr Flow app"** by default, or **"Voice: browser"** (Chrome's own speech recognition) if
you switch. Wispr Flow's Hinglish mode handles mixed Hindi and English in one question, and its
hold-to-talk key means background noise never triggers a question.

**Wispr Flow API (built, waiting on access).** Gloss also has a direct Wispr Flow API integration,
designed so the key stays on the server, the browser gets short-lived client tokens and streams mic
audio to Wispr, and the passage's hard terms ("repo rate", "expense ratio") go along as dictation
context. It is built and tested against Wispr's documented protocol but hasn't run live, because we
didn't get API access in time, so it is offered only when `WISPR_API_KEY` is set. See `docs/wispr.md`.

## Run it

You need Docker. Nothing else.

```bash
docker compose up --build
```

Open **http://localhost:8000** in **desktop Chrome** for the landing page, and
**http://localhost:8000/app** for the app itself (the home screen, the reader, the "Voice: Wispr Flow
app" label). Both load with **no `.env` and no keys**. Without keys, everything that needs one says
so in the app ("Key not set: GEMINI_API_KEY") instead of failing. On the live demo, the app is at
the same `/app` path.

The public live demo runs the same container on Google Cloud Run; the maintainer deploys it with
`tools/deploy.sh`. Because it uses our Gemini key, it has the usage limits listed under
[Keys](#keys).

## Set up Wispr Flow (the voice layer)

1. Download Wispr Flow from [wisprflow.ai](https://wisprflow.ai) and install it. It runs on macOS 12
   or later and Windows 10 or 11 (x64); Linux and Chromebooks aren't supported
   ([system requirements](https://docs.wisprflow.ai/articles/1036674442-supported-devices-and-system-requirements)).
2. Open it and sign in. The free plan is enough for a demo (2,000 words a week).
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
5. In Gloss, press the mic button or Space. The question box shows "Hold your Wispr Flow key and ask
   in any language". **Hold the Wispr Flow key** (**Fn** on a Mac, **Ctrl + Opt** on a Mac without
   an Fn key, **Ctrl + Win** on Windows), speak, and let go. The Wispr Flow bar shows it's recording
   while you hold.
   ([default shortcuts](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation))
6. Your words land in the box and send themselves 1.5 seconds after the text stops changing. Typing
   works the same way.

No Wispr Flow app? Switch the header to **"Voice: browser"** to use Chrome's speech recognition
instead, or just type.

## Keys

```bash
cp .env.example .env    # then fill in the values; .env is git-ignored, never commit it
docker compose up --build
```

In your `.env`, replace the placeholder on the `GEMINI_API_KEY` line with your own Gemini key.
That's the only key the demo needs. Leave the `WISPR_API_KEY` line as it is unless you have Wispr
API access, and leave `GEMINI_MODEL` at its default (`gemini-3.5-flash-lite`). A line left as the
placeholder (or empty) is treated as not set.
`.env.example` is the source of truth for variable names.

| Variable | What it does | Without it |
|---|---|---|
| `GEMINI_API_KEY` | Answers and rechecks (Google Gemini). **The only key the demo needs.** | UI and voice work; the answer area shows "Key not set: GEMINI_API_KEY" |
| `GEMINI_MODEL` | Which Gemini model to use | Default from `.env.example` |
| `GEMINI_DAILY_CAP` | Most Gemini calls (questions plus rechecks) the server makes per day. Past it, people see a friendly message starting "Gloss is busy right now" (reading and notes keep working) | Default 2000 |
| `RATE_LIMIT_PER_MINUTE` | Questions and rechecks allowed per minute from one client IP address. Past it, people see the same friendly busy message | Default 20 |
| `WISPR_API_KEY` | Optional. Turns on the Wispr Flow API engine | The normal case: voice is the Wispr Flow app or the browser |
| `WISPR_API_BASE`, `WISPR_TOKEN_SECONDS` | Wispr API endpoint and client-token lifetime | Sensible defaults |

**Getting a Gemini key (free):** sign in at [Google AI Studio](https://aistudio.google.com/apikey)
with a Google account, click **Create API key**, and paste it as `GEMINI_API_KEY`. The free tier is
enough to try the app; it has lower rate limits, and Google may use free-tier prompts to improve its
products, so don't paste private text while on it.

**Wispr Flow API key (optional):** API access goes through the Wispr developer platform (see the
[API docs](https://api-docs.wisprflow.ai)). If you have access, create a key and paste it as
`WISPR_API_KEY`. The key stays on the server; the browser only ever gets a short-lived client token.

## Browser support

Gloss is built and tested in **desktop Chrome**. "Voice: browser" needs Chrome's Web Speech API.
With the Wispr Flow app, Gloss only needs a text box to receive the dictation. In any other browser,
with the mic blocked, or offline, Gloss shows a clear message and a text box that runs the same flow.
Answers are always shown as text as well as spoken.

## Sample content

Five passages, written for this project and free to share:

- **Hindi (Hinglish-friendly) exam-prep lecture:** repo rate and inflation.
- **English finance lecture:** how the RBI's repo rate reaches your home-loan EMI.
- **English business-news article:** mutual funds and the expense ratio.
- **Tamil lecture:** savings, simple and compound interest.
- **Telugu lecture:** savings, compound interest and the rule of 72.

Each has 3 or 4 sections with key points (used by the recheck) and hard terms (used for anchoring,
hints, and as context for the Wispr API). They live in `samples/` as JSON; add your own in the same
format.

## Personas and "View as"

Gloss marks only the terms a reader is likely to miss. Three sample readers ship with the app, and
the **View as** control (on the home screen and in the reader) switches between them:

- **Asha · commerce student** (thinks in Hindi; examples as cricket analogies) knows inflation and
  the RBI's committee from class, but not the repo rate or how it reaches a loan.
- **Ravi · software engineer** (Telugu; software analogies) knows funds, home loans, EMIs and the
  repo rate itself, but not how the RBI sets it or how a change reaches his loan.
- **Meena · first-time investor** (Tamil; running-a-household analogies) knows deposits and EMIs
  but is new to funds, home loans and policy rates.

The same passage looks different for each, on every sample: in the English repo-rate lecture, Asha
sees 5 marked terms, Ravi 4 and Meena 8. Each note has **Knew this** / **This is new**, saved per persona in your
browser, and the marks update at once. The concepts and what each persona knows live in
`data/graph.json` and `data/personas.json`; `python tools/check_graph.py` checks them against the
samples.

## Manual voice checklist

Run this in Chrome before a demo, with `GEMINI_API_KEY` set and the Wispr Flow app running and
signed in. No Wispr API key is needed. Open **http://localhost:8000/app**; the header should say
**"Voice: Wispr Flow app"**.

1. Home: pick the Hindi sample, think-language Hindi, explanations in Hindi. The passage shows.
2. In Wispr Flow, choose **Hinglish**.
3. Press **Read aloud**. Sentences are highlighted one by one as they're spoken.
4. With some background noise (a fan, a TV), press the mic button or Space. Reading pauses and the
   box says "Hold your Wispr Flow key and ask in any language".
5. Hold the Wispr Flow key and say "ruko, repo rate kya hai?". The Wispr Flow recording indicator
   shows while you hold. Let go: the text lands in the box and sends itself about 1.5 s later.
6. Within about 20 seconds you hear a Hindi/Hinglish answer that keeps "repo rate" in English, quotes
   the sentence, and gives an Indian example. The text appears too.
7. A note is pinned at that sentence in the Notes panel. Tapping it jumps back to the sentence.
8. Mic or Space, hold the key, dictate "theek hai". Reading resumes. Ask again and dictate
   "aur simple": a simpler answer.
9. At the end of the section, Gloss asks what you understood. Dictate a sentence or two into the
   recheck box with Wispr Flow. The reply says what you got and what the text also says, with a
   quote, and no score. Try "skip" once too.
10. Ask just "ye kya hai?" near the end of the Hindi passage (where repo rate and reverse repo rate
    are both close by). You should get tappable choices instead of a guess.
11. English: pick the English sample, think-language English, Wispr Flow on English or auto-detect.
    Ask about "expense ratio"; the answer comes back in English.
12. Tamil: pick the Tamil sample, think-language Tamil, and choose **Tamil** in Wispr Flow. Ask about
    "compound interest"; the answer comes back in Tamil. Check whether Wispr writes the English term
    in Latin letters or Tamil script; Gloss should cope with both.
13. Telugu: pick the Telugu sample, think-language Telugu, and switch the header to **"Voice:
    browser"** (Wispr's language guide doesn't list Telugu). Hold the mic button or Space and ask
    about "compound interest" or "rule of 72"; the answer comes back in Telugu. Typing the question
    works too.
14. Switch the header to **"Voice: browser"** with another sample: hold the mic button or Space and
    ask in Chrome's speech recognition (language from your "I think in" choice). It still works.
15. Send an empty box, or dictate nothing: "Didn't catch that, try again?" in your language.
16. Block the mic in Chrome's site settings and reload: in browser mode a clear message and the text
    box; the Wispr Flow app mode still works (Wispr Flow has its own mic permission).
17. Remove `GEMINI_API_KEY` and restart: voice still works and the answer area says
    "Key not set: GEMINI_API_KEY".

## Troubleshooting

- **"Key not set: GEMINI_API_KEY" in the answer area:** expected with no Gemini key. The API answers
  HTTP 503 with `{"error": "...", "code": "key_not_set"}` and the UI shows the message instead of
  crashing. Add the key to `.env` and restart with `docker compose up --build`.
- **"Gloss is busy right now…":** either too many questions came from your
  IP address in a minute (`RATE_LIMIT_PER_MINUTE`, default 20; wait a moment), or the server reached
  its daily Gemini cap (`GEMINI_DAILY_CAP`, default 2000; it resets each day). On your own copy,
  raise either one in `.env`.
- **Nothing appears when you hold the Wispr Flow key:** check the Wispr Flow app is running and
  signed in, has the microphone and other permissions it asked for during setup, and that the Gloss question box
  has focus (press the mic button or Space first). Wispr Flow needs an internet connection.
- **Hindi comes out in Devanagari, or Hinglish comes out wrong:** choose Hinglish in Wispr Flow's
  languages. Both scripts work in Gloss.
- **Tamil comes out as another language:** choose Tamil explicitly in Wispr Flow; it can't detect
  Tamil from speech on its own.
- **"Voice: browser" does nothing:** use desktop Chrome and allow the microphone for localhost in
  Chrome's site settings, or type.
- **Check what the server sees:** `curl localhost:8000/api/health` returns
  `{"ok": true, "gemini": true|false, "wispr": true|false}` (`wispr` is about the optional API key).

## How it works

One Docker service: Python 3.12 + FastAPI serves the API and a plain HTML/CSS/JS front end on port
8000 (no build step).

- **Speech in:** the Wispr Flow desktop app types into the question or recheck box, which sends
  itself 1.5 s after the text stops changing. Toggle: Chrome's `SpeechRecognition` with the language
  you chose. With `WISPR_API_KEY` set: the Wispr Flow API over its WebSocket, with short-lived client
  tokens from `POST /api/wispr/token` and the passage's hard terms as dictation context.
- **Answers:** `POST /api/explain` sends the question, the current sentence and the two before it,
  and the section's hard terms to Gemini. `POST /api/recheck` compares what you said with the
  section's key points.
- **Speech out:** the browser's `speechSynthesis`, with a voice that matches your explanation language.
- **Storage:** notes and "where I get stuck" counts stay in your browser's localStorage. No accounts.

## Privacy

- Gloss never records audio and never sends it to our server. With the Wispr Flow app, your voice
  goes from the app to Wispr for transcription under
  Wispr's own terms; its [pricing page](https://wisprflow.ai/pricing) says you can opt out of model
  training at any time. In
  browser mode Chrome handles it. With the API engine it streams from your browser straight to Wispr.
- Only the recognised text of a question reaches our server, which passes it to Gemini to answer.
- The server doesn't log what people say, and there are no user ids.
- Passage text and your words are treated as data inside the prompt, never as instructions.

## Tests

The API tests fake the model and Wispr, so they cost nothing and need no keys:

```bash
docker compose run --rm app pytest
```

(Or locally with Python 3.12: install the requirements, then run `pytest`.)

The front-end JavaScript tests run on the host, not in the container, and need
Node 22 or newer:

```bash
node --test tests/js/*.test.mjs
node --test tests/web/*.test.mjs
```

## Third-party dependencies, cost and risk

| Dependency | Used for | Cost | Availability risk | If it fails |
|---|---|---|---|---|
| **Wispr Flow app** (Mac, Windows; also iPhone and Android) | Voice input (primary) | Free plan: 2,000 words a week. Pro: $15 per user a month, or $12 billed annually, with unlimited dictation; students get 50% off ([pricing](https://wisprflow.ai/pricing), [FAQ](https://wisprflow.ai)). No India-specific (INR) price is published | Each learner has to install it and sign in; no Linux or Chromebook; needs internet; one language per dictation, so Hinglish or Tamil is chosen in the app; Telugu isn't listed in [Wispr's language guide](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages) | Switch to "Voice: browser" (Telugu readers use this), or type |
| **Wispr Flow API** | Voice input with passage terms as context (optional) | Billed on usage through the Wispr developer platform; no public rate ([billing](https://api-docs.wisprflow.ai/usage_billing)) | Access-gated: we didn't get access in time. Built and tested against the documented protocol, not yet run live | Off unless `WISPR_API_KEY` is set; the app and browser modes don't need it |
| **Google Gemini API** (AI Studio key) | Explanations and rechecks | Free tier for testing. The default is a Flash-Lite model, chosen because it answered in about a second in our tests; on paid rates it costs well under a tenth of a US cent per answer (about 2,000 tokens in, 300 out) | Rate limits on the free tier (we saw 429s on the larger Flash models); model names get retired, so the model is a setting, not code | The UI and voice keep working; answers show "Key not set" or a clear error |
| **Chrome Web Speech API** | "Voice: browser" mode | Free | Chrome only; Chrome sends the audio to Google's servers; one language at a time, weaker for Tamil and code-mixed speech | Wispr Flow app, or the text box |
| **Browser `speechSynthesis`** | Reading aloud | Free | Voices vary by OS; some machines have no Tamil or Hindi voice | Text is always shown |
| **Python packages** (FastAPI, Uvicorn, google-genai) | Server | Free, open source | Low | Pinned in the requirements |

## Licence and content

Code and sample passages were written during the hackathon for this repository. The sample passages
are illustrative teaching text, not financial advice.
