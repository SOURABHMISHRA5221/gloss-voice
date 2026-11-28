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

## Voice decision (29 Nov): Wispr Flow desktop app is the primary voice input
- No Wispr API key is coming. Default mode "Voice: Wispr Flow app" (the app dictates into the
  question and recheck boxes, which auto-send after 1.5 s); "Voice: browser" toggle; the Wispr API
  engine is offered only when WISPR_API_KEY is set. BRIEF.md acceptance, CLAUDE.md, CONTRACT.md and
  the reviewer are updated. v-wispr done (066db5d). v-docs done (1366d3f: README, video at 2:50, deck with cited Wispr pricing). v-web (modes) in progress.

## Cloud Run deploy (Sourabh, 29 Nov)
- Project gloss-voice-wispr-2611, asia-south1, service gloss-voice, secret gemini-api-key.
  `tools/deploy.sh` is the only gcloud path. It refuses another project, a dirty tree, or a
  .gcloudignore that doesn't exclude .env and the worktrees.
- v-core's limits are merged (c5d8ecb): $PORT (checked on 8000 and 8080), RATE_LIMIT_PER_MINUTE=20
  per IP (checked: 20 then 429), GEMINI_DAILY_CAP=2000 (503 daily_cap). pytest 99.
- Before deploying, still needed: v-docs README fix (key lines), then a reviewer SHIP, then the
  history rewrite.
- On main (ee1815f): pytest 118 in the image, node 62, all 25 web files serve, 4 samples.
- After deploying: check /api/health, the home page and one Hindi explain on the live URL.
- Sourabh to add `"Bash(tools/deploy.sh)"` to the allow list in .claude/settings.json himself if he
  wants no prompt; the integrator doesn't widen its own permissions.
- The caps are in memory per instance: with max-instances 2 the real ceiling is up to 2× the cap,
  and scale-to-zero resets the count. A budget alert on the GCP project or a Gemini quota is the
  hard stop.

## Telugu (Sourabh, 29 Nov)
- te / te-IN everywhere: contract 1e801c1. v-core (API codes, prompts, script, lexicon), v-web (chips,
  te-IN speech, voice, "No Telugu voice on this device" note, resume words), v-docs (sample
  te-savings-interest, README, whether Wispr Flow supports Telugu). A Telugu speaker tests on the live link.
- v-docs done (68debef): Telugu sample (3 sections, all hard terms verbatim), README Telugu step.
  Wispr's language guide doesn't list Telugu, so the README says Telugu readers use "Voice: browser"
  (Chrome te-IN) or type.
- v-core done (a1111b3): "te" accepted and coerced, Telugu prompts and fixed phrases, lexicon, tests
  (pytest 109). Live: Telugu explain in 1.6 s, recheck in 1.1 s.
- v-core named-term fix merged (012b9c4): the longest named term wins; wrong-script guard.
- v-web merged (ee1815f): Wispr Flow app mode (default), "Voice: browser" toggle, busy messages,
  Telugu chip and words, "No <language> voice on this device". Explanation row stays relative
  (My language / English / A mix), so it has no separate Telugu chip.

## History rewrite (Sourabh's answers, 29 Nov; after the last stream merge; no push)
- Author and committer on every commit become his GitHub noreply address, keeping dates (already set
  as this repo's user.email). Old file contents are scrubbed: flight time, other project names, home
  paths. Then a full-history scan must show zero matches; placeholder lines in .env.example are the
  only allowed secret-pattern matches (ee42af0). Dry run on a clone: zero on every term, dates kept.
- The other-project deny rules moved to the git-ignored .claude/settings.local.json (1452d7d).

## Risks to clear before recording
- The Wispr Flow app must be installed and signed in on the recording machine, with its recording
  indicator visible in the video.
- Auto-send fires 1.5 s after text stops changing. If Wispr Flow ever pastes one question in two
  bursts with a longer gap, the first half sends alone; fix with delayMs on v-web's autosend call.
  Check it in rehearsal.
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

## Review round 1 (reviewer on main fcc27e8): FIX, now fixed and merged
- v-web (1b056ea): spoken recheck sent only on release; engine languages whitelisted to the API's codes.
- v-core (2aca87a): unknown language codes coerced, never a 422; CSP Wispr origin follows
  WISPR_API_BASE; abbreviation and full term count as one choice; per-part general knowledge.
- Merged at dcb4907. Checked: pytest 86 in the image; node 51 (tests/js + tests/web); README's
  "ye kya hai" choices step still gives choices with the terms the front end really sends.
- `static/` deleted (Sourabh's call). CLAUDE.md made generic; settings.json uses home-relative paths.

## Next
- Reviewer round 3 on main after the voice-mode change lands (round 2 was stopped as stale).
- Public-repo prep (Sourabh's request, not pushed): rewrite author and committer on every commit to
  his GitHub noreply address, keeping dates, after the last stream merge. Waiting on: the real noreply
  address, and whether old file contents (flight time, other project names, home paths) are also
  rewritten out of history.

## Cost so far
- A few cents: v-core's and v-web's live Gemini tests. The integrator and reviewer made no paid calls.
