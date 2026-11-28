# Status

Deadline: working build, README, demo script and deck text **SHIP by 29 Nov, 4 pm IST**.

## Plan: parallel streams
Four streams in their own worktrees, merged by the integrator on `main` (see `CONTRACT.md`,
`briefs/`). Merge order: v-core → v-docs → v-web → v-wispr. Then: no-`.env` check, reviewer agent,
FIX items back to the owning stream, until SHIP.

| Stream  | Target | State |
|---------|--------|-------|
| v-core  | 10 am  | **merged** (e34463c → 07b6928). Default model gemini-3.5-flash-lite. FIX sent: general_knowledge_parts |
| v-docs  | noon   | **merged** (latest a4dcd60: README and deck name Flash-Lite as the default model) |
| v-web   | 1 pm   | **merged** (a95c65e → ab7ac0d). FIX sent: per-part general-knowledge label |
| v-wispr | 1 pm   | **merged** (9697a52 → 341b068) |

## Handoff notes (read before starting)
- **v-core:** `app/` is an early start written before `CONTRACT.md` existed. It does **not** match
  the contract yet: routes are `/api/ask`, `/api/config` and `/api/passage` instead of
  `/api/explain` and `/api/health`; errors aren't `{"error","code"}`; samples are inline Python in
  `app/samples.py` instead of `samples/*.json`; and `app/main.py` mounts a `static/` folder that is
  not committed, so **the app won't import until it serves `web/` instead**. Reusable pieces:
  sentence and term parsing across Indian scripts (`app/text.py`, `app/lexicon.py`), anchoring
  "ye/woh/this" to the latest hard term with choices on low confidence (`app/anchor.py`), the
  resume/simpler/skip words (`app/intents.py`), and injection-safe prompts with the model faked
  behind an interface (`app/prompts.py`, `app/llm.py`, `app/service.py`). Adapt or drop freely.
- **v-core / v-wispr:** `app/wispr.py` exists from that start, but the contract gives it to
  **v-wispr**. v-core: leave it alone and don't mount its route; v-wispr owns it, plus the route.
- **v-web:** `static/` is an early front-end start, kept as a reference. You may reuse or replace
  it, but the target is the contract's `web/` folder. It is incomplete: `index.html` loads
  `js/app.js` and `styles.css`, which were never written. The Wispr engine in `static/js/speech.js`
  belongs to v-wispr (`web/speech/wispr.js`).
- **v-wispr:** an earlier read of the Wispr docs left these open questions: 1 s chunks (docs prose)
  vs 50 ms (docs sample); whether each base64 packet needs a WAV header; what `access_token` goes in
  the `auth` message on `client_ws` when the token is already in the URL; how a multi-language list
  like `["hi","en"]` behaves (one code forces that language); the error message shape. The docs
  give `context.dictionary_context` (a list of strings) for hard terms. Confirm all of this yourself
  in `docs/wispr.md`.

## Risks to clear before recording
- **Wispr Flow has never been called live:** there's no key here yet. The acceptance run needs "Voice: Wispr Flow",
  so the first run with a real key must follow "First live run" at the top of docs/wispr.md (7 steps,
  about 5 minutes). The browser fallback covers the demo if Wispr fails.
- The token route has no Origin check. That's acceptable for a localhost prototype; it's in docs/wispr.md.

## What works (on main, checked by the integrator)
- All four streams merged (main 341b068; contract change dbb3b76).
- No-keys run on a clean `git archive` checkout (no `.env`): `docker compose up --build` starts,
  `/` serves the home page, 3 samples listed, `/api/health` → gemini:false wispr:false, and explain,
  recheck and the Wispr token each return 503 `{"error":"Key not set: <NAME>","code":"key_not_set"}`.
- Tests: pytest 76 passed in the image; `node --test tests/js/*.test.mjs` 42/42.
- v-core's live Gemini smoke test passed 5/5; v-web tested real Hindi answers and a recheck in Docker.
- Not checked by the integrator: the page rendered in a browser (no browser automation here), a real
  mic and voices (README voice checklist), and Wispr live.

## Review round 1 (reviewer on main fcc27e8): FIX
- v-web, blocking: spoken recheck auto-sent mid-speech (interims written into the auto-send box);
  Wispr's detected language passed raw to the API (422 on "ur", "hi-IN").
- v-core: coerce unknown language codes to "auto" server-side; derive the CSP Wispr origin from
  WISPR_API_BASE; collapse duplicate choices (abbreviation + full term).
- Sourabh to decide: delete `static/` (the superseded early front end); remove personal and internal
  details (flight time and GCP project in CLAUDE.md, absolute home paths in .claude/settings.json,
  commit author email) before the repo goes public.
- Held, approved, to merge with the fixes: v-core 828e1af and v-web f81d958 (general_knowledge_parts).
- Passed: organiser rules, core flow on a faked model, failure handling, deliverables, Wispr design,
  privacy. Tests 76 + 42.

## Cost so far
- A few cents: v-core's and v-web's live Gemini tests. The integrator and reviewer made no paid calls.
