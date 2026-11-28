# Gloss Voice (Wispr "Build for Bharat", Round 2)

Voice-first prototype for India, theme **Inclusive education**. Deadline for the whole submission:
**30 Nov 2026, 11:59 pm IST**, but **the working build, README, demo script and deck text must be
ready by 29 Nov, 4 pm IST** (the demo is recorded and submitted that evening). Build the core flow first; cut polish, never the flow. One core flow that works end to end, not a full product. Product brief: `BRIEF.md`.

## Hard rules from the organisers (a submission that breaks one fails)
- **Written during the hackathon.** Write every file fresh in this repo. Never copy code, prompts or
  data from any other existing project on this machine; don't read them.
- **`docker compose up` starts the app** and shows its main screen **with no `.env` and no keys**.
  Every variable goes in `.env.example` with a placeholder. A feature that needs a missing key shows
  "Key not set: <NAME>" in the UI instead of crashing.
- **Never commit a real key.** `.env` is git-ignored. Check `git diff --cached` before every commit.
- The repo will be public: no personal data, no internal URLs, no copyrighted content you can't share.

## Isolation from other projects
- Never touch other projects on this machine, their cloud projects, cloud CLI configs, or anything
  deployed from them. No `firebase` commands.
- `gcloud` only through `tools/deploy.sh`, which deploys to Cloud Run in the GCP project
  `gloss-voice-wispr-2611` (region asia-south1) using its own config (`~/.config/gcloud-glossvoice`)
  and refuses any other project. Never run `gcloud` directly, never for any other project.
- The deployed link is public and uses our Gemini key: keep the per-IP rate limit and the daily
  Gemini cap on, and never upload `.env` (`.gcloudignore` excludes it and the worktrees).
- Gemini is called with an AI Studio API key from the environment (`GEMINI_API_KEY`), never through
  Vertex or a service account.

## Stack (keep it small)
- One Docker Compose service: Python 3.12 + FastAPI serving the API and a plain HTML/CSS/JS front
  end (no frontend build step). Port 8000.
- **Speech in: the Wispr Flow desktop app is the primary voice input** (decided 29 Nov: no Wispr API
  key is coming). It dictates into the question and recheck boxes, which auto-send after 1.5 s. The
  UI shows "Voice: Wispr Flow app" by default and offers "Voice: browser" as a toggle.
- **Wispr Flow API (built, waiting on access; offered only when `WISPR_API_KEY` is set).** It uses the Wispr
  Flow API (docs: https://api-docs.wisprflow.ai/llms.txt; read the Quickstart, WebSocket, client-side
  auth and Request Schema pages before coding). The key stays on the server (`WISPR_API_KEY`); the
  browser gets short-lived client tokens from our backend and streams mic audio to Wispr's WebSocket.
  Pass the current passage's hard terms (and the reader's past "stuck" terms) as the dictation
  context or dictionary the Request Schema allows, so jargon like "repo rate" or "expense ratio" is
  recognised inside Hindi or Tamil speech. Wispr's automatic language detection and mid-sentence
  switching are the point: don't force one language.
- **Browser speech (toggle):** the browser's Web Speech API (`SpeechRecognition`, Chrome) with
  `lang` from the user's choice (hi-IN, ta-IN, te-IN, mr-IN, bn-IN, en-IN), labelled "Voice: browser". With no
  keys at all, `docker compose up` still works: Wispr Flow app mode and typing need no key.
- If any Wispr detail can't be confirmed from its docs (audio format, auth, context fields), write
  the open question in docs/STATUS.md, build behind a clean `SpeechEngine` interface, and keep the
  fallback working; never guess an endpoint silently.
- Speech out: the browser's `speechSynthesis` with a matching voice; text always shown too.
- Answers: Gemini through `google-genai`, model from `GEMINI_MODEL` (default in `.env.example`).
- Storage: notes and "where I get stuck" counts in the browser's localStorage. No accounts.
  Audio is never recorded to disk or sent to the server; only the recognised text is.
- Tests: pytest for the API (with the model call faked); a quick manual voice checklist in the README.

## Parallel streams
Four streams build in their own git worktrees (v-core, v-web, v-wispr, v-docs) and an integrator
merges them; see `CONTRACT.md` (API, file ownership) and `briefs/`. Stay inside your files; ask the
integrator for any contract change. `.env` is copied into each worktree; never print or commit it.

## Working agreement
- Plan first (`plan-reviewer`-style self check is fine), build the core flow end to end before any
  polish, then run `reviewer` (in `.claude/agents/`) and fix until it says SHIP.
- Commit small and often with clear messages. Ask Sourabh before `git push` and before creating the
  GitHub repo (he does that himself).
- Stage files by path. Never run `git add -A` or `git add .` in the main checkout. Before every
  commit, check the lines you add for secrets; this must print nothing:
  `git diff --cached -- . ':(exclude).env.example' | grep -E '^\+' | grep -nE 'AI[z]a|AQ[.]|GEMINI_API_KEY[=].|WISPR_API_KEY[=].'`
  Placeholder lines in `.env.example` (obviously fake, like `your_gemini_api_key_here`) are the only
  allowed matches. Never write a key variable followed by `=` and a value anywhere else (README,
  docs, scripts, tests); name the variable instead.
- Keep a short `docs/STATUS.md`: what works, what doesn't, what's left, cost so far.
- Spend: Gemini calls are cents; keep test runs small and say the expected cost before any batch.
