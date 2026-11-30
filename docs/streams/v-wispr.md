# v-wispr: READY FOR INTEGRATION

Branch `worktree-v-wispr` (head in the message to the integrator). Main merged in, no conflicts.

## What's here
- `app/wispr.py`: `router` with `POST /api/wispr/token`. Mints a short-lived Wispr client JWT with
  the org key from `request.app.state.settings` (`wispr_api_key`, `wispr_api_base`,
  `wispr_token_seconds`). Returns `{token, expires_in, ws_url}` or `{error, code}`: 503
  `key_not_set`, 429 `rate_limited` (30 mints/min/process), 502 `wispr_unreachable` /
  `wispr_refused` / `wispr_bad_response`. No env reading, no import of `app.config`.
- `web/speech/wispr.js`: `createWisprEngine()` / `WisprEngine`, the contract's SpeechEngine.
  `start({lang, contextTerms, contextText?, onInterim?})`, `stop() -> {text, lang, confidence:null}`
  (`lang` is Wispr's `detected_language`), `available()` (browser support + a token mint, cached).
  Errors carry `.code`: `mic-blocked | network | wispr | unavailable`. Sends hard terms + stuck terms
  as `dictionary_context`, the anchor sentences as `content_text`, and `language: [think, "en"]`
  (never one code, so code-mixed speech is never forced into one language).
- `web/speech/wispr-worklet.js`: AudioWorklet, mic -> 16 kHz mono floats.
- `web/speech/autosend.js`: Plan B. `bindAutoSend(el, {send})` sends 1.5 s after the text stops
  changing; returns `unbind`. v-web calls it on the question input and the recheck textarea and
  pauses playback on focus itself (agreed with v-web).
- `docs/wispr.md`: the API as documented, our choices, cost/availability, 9 open questions.
- Tests: `tests/test_wispr.py` (20, Wispr faked with httpx MockTransport) and
  `tests/js/*.test.mjs` (42: message building, PCM/WAV encoding, worklet resampling, a full
  push-to-talk session against a fake socket incl. rapid re-press, mid-hold drop, auth failure,
  timeout; auto-send timing, IME, Enter, disabled, programmatic clear).
  Run: `pytest tests/test_wispr.py` and `node --test tests/js/*.test.mjs` (Node 22).

## Verified
- Route mounted inside v-core's real `create_app` (scratch copy of v-core's `app/` + this
  `wispr.py`): no key -> `/api/health` `wispr:false`, token 503 `key_not_set`; with a fake key ->
  `wispr:true`, token 200 with `ws_url`; v-core's CSP already allows `wss://platform-api.wisprflow.ai`.
- Independent code review; fixed: mic left open on a re-press during the permission prompt,
  silent result when Wispr drops the socket mid-hold, AudioContext starting suspended, auto-send
  not resending after the app clears the box, stale interim text, duplicate token fetches.

## Not verified (needs a key, or a person with a mic)
- Nothing has touched the live Wispr API: no key here. First live run: check docs/wispr.md
  Open 1-6 (protocol version, WAV header, chunk size, error shape, Hinglish script).
  The knobs are constants at the top of `wispr.js` (`PACKET_SECONDS`, `FIRST_PACKET_WAV_HEADER`).
- Real mic capture in Chrome (the worklet logic is tested in Node with stubbed globals).

## For the integrator / others
- `WISPR_API_BASE` and `WISPR_TOKEN_SECONDS` are now used; keep them in `.env.example`.
- Token route has no Origin check (fine on localhost; noted in docs/wispr.md for deployment).
- Cost so far: zero; no paid calls made.

## Round 3 (30 Nov): landing rewrite — READY FOR INTEGRATION
Files: `web/landing.html`, `web/landing.css`, `web/landing.js`, new `web/landing/answers.json`.
- Two-layer positioning. Hero: "Consume anything. Understand all of it. In your language.", CTA
  "Try with a sample lecture" (→ /app; the app has no deep link to one sample), "Voice by the Wispr
  Flow app · Answers by Gemini", problem line above the demo, question box with "Typed by Wispr Flow".
- P1 language chips (Hindi / Hinglish / Tamil / Telugu / English) swap the note between five REAL
  answers, captured 30 Nov from `POST /api/explain` on the live app (persona asha, question
  "ruko, ye repo rate kya hai?"), stored unedited in `answers.json`, labelled "Real answer from the
  app, viewed as Asha". Per-part pills follow `general_knowledge_parts` ("General knowledge" /
  "From the text"). If the JSON can't load, the chips are removed and the static Hinglish answer
  stays. Note: the vaguer "ruko, ye kya hai?" made the app ask "repo rate or inflation?", so the
  hero uses the explicit question. One Hinglish capture was cut off mid-sentence; I used a second
  capture (6 Gemini calls in all, well under ₹1).
- Sections: hero → knowledge map (v-web, unchanged position) → "Understanding is context" two layers
  → How it works (3 steps beside the real /app capture) → Why Wispr Flow (headline, four points,
  dictionary download, platforms line) → Privacy and trust → close → footer (verbatim).
  Nav: How it works · Privacy · Try with a sample lecture; GitHub is in the footer.
- Truth rules: no Telugu-in-Wispr claim (Telugu → browser speech or typing), no "Backtrack", privacy
  line verbatim, no goal numbers. "Asha 5, Ravi 4, Meena 8" re-checked against the API today.
  Cut: the old persona demo (the knowledge map already has View as), the 6-step flow, the
  "48 concepts" proof line, and the choices/notes/recheck screenshots.
- Size: section padding 32 px (phone) to 64 px (desktop); 1440x900 = 4.5 scrolls.
- One cross-stream touch: `landing.css` overrides `#knowledge-map` block padding (v-web's 96 px →
  our 48–64 px) with `main > #knowledge-map`; nothing in v-web's files changed.
- Screenshot `web/landing/app-laptop.jpg` is the 29 Nov capture of /app (still accurate, but before
  v-web's round-3 changes). Recapture after the 21:30 deploy if time allows.
- Not done: P2 looping demo (dropped). Indic fonts come from v-web's P1-1; until then Indic text uses
  system fonts with +0.15 line height.
- Checks: `tests/test_pages.py` + `tests/test_files_readable.py` pass; no console errors or
  horizontal overflow at 390/768/1440, light and dark.
- ux-reviewer: **PASS** (no P0/P1). P2s fixed: the note keeps its tallest height across languages
  (no page jump), Hinglish no longer gets the Indic line height, Margo clears the question box on
  phones, footer links 44 px, inactive chips have a visible border. Left as is: Tamil/Telugu label
  "why it matters" as general knowledge while Hindi/English say "from the text" (real data, not edited).
- For v-web (from the review, their files): the map's "Knew this" buttons share one accessible
  name; `aria-label="Knew this: <term>"` would fix it. (Done by v-web, 6f41345.)
- Later on 30 Nov: the "What's next" line (f36746b, integrator-approved wording).
- Looping hero demo (d12b11d): the question lands, then the note fills in part by part
  (term → meaning → why → example), holds 5 s, and repeats (~13 s). It uses the answer already on
  the card, so no new data. Captions and a step counter are in the DOM. "Pause demo" shows the
  full note. The loop suspends off-screen and in hidden tabs. Under prefers-reduced-motion it's a
  static full frame with no controls; with no JS the full card shows. Margo goes idle → think →
  happy. A chip click shows that answer in full, and an sr-only live region announces it; the note
  no longer has aria-live, so the loop is silent for screen readers.
- `web/landing/app-laptop.jpg` recaptured (e8e2e4e) from the live deploy f995aff: Asha, the
  repo-rate lecture, and the repo rate note opened by tapping the term (one term note, one Gemini
  call; a trial capture a minute earlier cost one more).
