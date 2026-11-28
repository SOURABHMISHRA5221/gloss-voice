# Gloss Voice

**Ask "ruko, ye kya hai?" in the middle of a lecture, in the language you think in, and get an
answer about *that* sentence in under 20 seconds.**

Built for Wispr's *Build for Bharat* hackathon, Round 2. Theme: **Inclusive education**.

## What it is

Millions of students in India learn from content that isn't in the language they think in, or that
assumes knowledge they don't have: a Tamil speaker in a Hindi lecture, a Marathi student reading an
English finance article, a first-time investor hearing "repo rate" with no background. Stopping to
search breaks the flow, and search answers are written for someone else, so people nod along and
give up.

Gloss Voice puts a voice question inside the moment of confusion:

1. Pick a passage (or paste your own) and say which language you think in.
2. Read it, or let it read aloud sentence by sentence. Gloss always knows where you are.
3. Hold the mic button (or Space) and ask, however you speak: Hinglish, Tamil with English jargon,
   Indian English. Playback pauses.
4. Gloss works out what "this" or "ye" means from the last three sentences. If it isn't sure, it
   shows two or three likely terms to tap.
5. It answers aloud in your language, in three parts: what it means, why it matters here, and one
   familiar Indian example. The English term stays next to the translation, the sentence it refers
   to is quoted, and anything not in the passage is labelled general knowledge.
6. A note is pinned at that sentence. Say "theek hai" or "got it" to carry on, or "aur simple" for
   a simpler answer.
7. After each section Gloss asks what you understood, listens, and replies warmly with what you got
   and what the text also says. No score, no right or wrong. "Skip" always works.

**Voice in is Wispr Flow.** Code-mixed speech and automatic language detection mean nobody picks a
language before asking. Gloss also sends the passage's hard terms to Wispr as dictation context, so
the jargon being asked about ("repo rate", "expense ratio") is transcribed correctly inside Hindi or
Tamil speech, even with an accent or background noise. The UI shows which engine is live:
"Voice: Wispr Flow" or "Voice: browser fallback".

## Run it

You need Docker. Nothing else.

```bash
docker compose up --build
```

Open **http://localhost:8000** in **Chrome** (desktop). The home screen loads with **no `.env` and no
keys**. Without keys, everything that needs one says so in the UI ("Key not set: GEMINI_API_KEY")
instead of failing.

## Keys (optional, but needed for the full flow)

```bash
cp .env.example .env    # then fill in the values; .env is git-ignored, never commit it
docker compose up --build
```

Your `.env` then looks like this, with your own keys in place of the placeholders:

```bash
# GEMINI_API_KEY: see .env.example
GEMINI_MODEL=gemini-3.5-flash-lite
# WISPR_API_KEY: see .env.example
```

Leave a line as the placeholder (or empty) and the app treats that key as not set.
`.env.example` is the source of truth for variable names. The main ones:

| Variable | What it does | Without it |
|---|---|---|
| `GEMINI_API_KEY` | Answers and rechecks (Google Gemini) | UI and mic work; the answer area shows "Key not set: GEMINI_API_KEY" |
| `GEMINI_MODEL` | Which Gemini model to use | Default from `.env.example` |
| `WISPR_API_KEY` | Wispr Flow speech recognition | Voice falls back to Chrome's built-in speech recognition, labelled as the fallback |
| `WISPR_API_BASE`, `WISPR_TOKEN_SECONDS` | Wispr endpoint and client-token lifetime | Sensible defaults |

**Getting a Gemini key (free):** sign in at [Google AI Studio](https://aistudio.google.com/apikey)
with a Google account, click **Create API key**, and paste it as `GEMINI_API_KEY`. The free tier is
enough to try the app; it has lower rate limits, and Google may use free-tier prompts to improve its
products, so don't paste private text while on it.

**Getting a Wispr Flow key:** create an account on the Wispr Flow developer platform (start from the
[API docs](https://api-docs.wisprflow.ai)), add a payment method under Billing if asked, create an
API key, and paste it as `WISPR_API_KEY`. The key stays on the server. The browser only ever gets a
short-lived client token from our backend, then streams mic audio straight to Wispr.

## Browser support

Voice needs **desktop Chrome** (microphone access and, for the fallback, the Web Speech API). In any
other browser, with the mic blocked, or offline, Gloss shows a clear message and a text box that runs
the same flow. Answers are always shown as text as well as spoken.

**No Wispr API key? Plan B:** the Wispr Flow desktop app dictates into any text box. Click the
question box and dictate with Wispr Flow. Playback pauses when the box gets focus, and the question
sends itself 1.5 seconds after the text stops changing.

## Sample content

Three passages, written for this project and free to share:

- **Hindi (Hinglish-friendly) exam-prep lecture:** repo rate and inflation.
- **English business-news article:** mutual funds and the expense ratio.
- **Tamil lecture:** savings, simple and compound interest.

Each has 3 or 4 sections with key points (used by the recheck) and hard terms (used for anchoring
and as Wispr context). They live in `samples/` as JSON; add your own in the same format.

## Manual voice checklist

Run this in Chrome before a demo. With both keys set, the header should say "Voice: Wispr Flow".

1. Home: pick the Hindi sample, think-language Hindi, explanations in Hindi. The passage shows.
2. Press **Read aloud**. Sentences are highlighted one by one as they're spoken.
3. With some background noise (a fan, a TV), hold the mic and say "ruko, repo rate kya hai?".
   Reading pauses the moment you press.
4. Within about 20 seconds you hear a Hindi/Hinglish answer that keeps "repo rate" in English, quotes
   the sentence, and gives an Indian example. The text appears too.
5. A note is pinned at that sentence in the Notes panel. Tapping it jumps back to the sentence.
6. Hold the mic, say "theek hai". Reading resumes. Ask again and say "aur simple": a simpler answer.
7. At the end of the section, Gloss asks what you understood. Say a sentence or two. The reply says
   what you got and what the text also says, with a quote, and no score. Try "skip" once too.
8. Say just "ye kya hai?" near the end of the Hindi passage (where repo rate and reverse repo rate are
   both close by). You should get tappable choices instead of a guess.
9. Repeat a question with the English sample (think-language English) and the Tamil sample
   (think-language Tamil, ta-IN): the answer comes back in that language.
10. Hold the mic and say nothing: "Didn't catch that, try again?" plus a text box.
11. Block the mic in Chrome's site settings and reload: a clear message and the text box.
12. Remove `WISPR_API_KEY` and restart: the header says "Voice: browser fallback" and step 3 still works.
13. Remove `GEMINI_API_KEY` and restart: the mic still works and the answer area says
    "Key not set: GEMINI_API_KEY".

## Troubleshooting

- **"Key not set: GEMINI_API_KEY" in the answer area:** expected with no Gemini key. The API answers
  HTTP 503 with `{"error": "...", "code": "key_not_set"}` and the UI shows the message instead of
  crashing. Add the key to `.env` and restart with `docker compose up --build`.
- **Header says "Voice: browser fallback":** `WISPR_API_KEY` is missing or still the placeholder.
  Voice still works through Chrome's speech recognition.
- **No mic button response:** check Chrome's site settings allow the microphone for localhost, or
  use the text box.
- **Check what the server sees:** `curl localhost:8000/api/health` returns
  `{"ok": true, "gemini": true|false, "wispr": true|false}`.

## How it works

One Docker service: Python 3.12 + FastAPI serves the API and a plain HTML/CSS/JS front end on port
8000 (no build step).

- **Speech in:** Wispr Flow over its WebSocket, using short-lived client tokens from
  `POST /api/wispr/token`. Fallback: Chrome's `SpeechRecognition` with the language you chose.
- **Answers:** `POST /api/explain` sends the question, the current sentence and the two before it,
  and the section's hard terms to Gemini. `POST /api/recheck` compares what you said with the
  section's key points.
- **Speech out:** the browser's `speechSynthesis`, with a voice that matches your explanation language.
- **Storage:** notes and "where I get stuck" counts stay in your browser's localStorage. No accounts.

## Privacy

- Audio is never recorded to disk and never sent to our server. In Wispr mode it streams from your
  browser to Wispr Flow for transcription; in fallback mode Chrome handles it.
- Only the recognised text of a question reaches our server, which passes it to Gemini to answer.
- The server doesn't log what people say, and there are no user ids.
- Passage text and your words are treated as data inside the prompt, never as instructions.

## Tests

The API tests fake the model, so they cost nothing and need no keys:

```bash
docker compose run --rm app pytest
```

(Or locally with Python 3.12: install the requirements, then run `pytest`.)

The front-end JavaScript tests run on the host, not in the container, and need
Node 22 or newer:

```bash
node --test tests/js/*.test.mjs
```

## Third-party dependencies, cost and risk

| Dependency | Used for | Cost | Availability risk | If it fails |
|---|---|---|---|---|
| **Wispr Flow API** | Speech recognition (primary) | Usage-billed through the Wispr developer platform; no public per-minute API price at the time of writing | New API; terms, pricing or limits may change; needs network | Browser speech recognition, labelled as the fallback; Wispr Flow desktop app as Plan B |
| **Google Gemini API** (AI Studio key) | Explanations and rechecks | Free tier for testing. The default is a Flash-Lite model, chosen because it answered in about a second in our tests; on paid rates it costs well under a tenth of a US cent per answer (about 2,000 tokens in, 300 out) | Rate limits on the free tier (we saw 429s on the larger Flash models); model names get retired, so the model is a setting, not code | The UI and mic keep working; answers show "Key not set" or a clear error |
| **Chrome Web Speech API** | Fallback speech recognition | Free | Chrome only; Chrome sends the audio to Google's servers; quality for Tamil and code-mixed speech is weaker | Text box with the same flow |
| **Browser `speechSynthesis`** | Reading aloud | Free | Voices vary by OS; some machines have no Tamil or Hindi voice | Text is always shown |
| **Python packages** (FastAPI, Uvicorn, google-genai) | Server | Free, open source | Low | Pinned in the requirements |

## Licence and content

Code and sample passages were written during the hackathon for this repository. The sample passages
are illustrative teaching text, not financial advice.
