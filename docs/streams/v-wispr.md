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
