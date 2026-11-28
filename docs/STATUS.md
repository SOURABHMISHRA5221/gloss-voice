# Status

Deadline: working build, README, demo script and deck text **SHIP by 29 Nov, 4 pm IST**.

## Plan: parallel streams
Four streams in their own worktrees, merged by the integrator on `main` (see `CONTRACT.md`,
`briefs/`). Merge order: v-core → v-docs → v-web → v-wispr. Then: no-`.env` check, reviewer agent,
FIX items back to the owning stream, until SHIP.

| Stream  | Target | State |
|---------|--------|-------|
| v-core  | 10 am  | not started |
| v-docs  | noon   | ready at 8700a47, reviewed and approved; merges after v-core. Open with v-core: compose service name / test command, GEMINI_MODEL default, env var names in README |
| v-web   | 1 pm   | not started |
| v-wispr | 1 pm   | ready at c67aaae, reviewed and approved; merges last. Tests pass on a clean copy: pytest tests/test_wispr.py 20/20, node --test tests/js 42/42 |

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
  so the first run with a real key must follow the checklist in docs/wispr.md (audio format, chunk size,
  auth message, language list). The browser fallback covers the demo if Wispr fails.
- The token route has no Origin check. That's acceptable for a localhost prototype; it's in docs/wispr.md.

## What works
- Nothing merged yet.

## Cost so far
- No paid API calls yet.
