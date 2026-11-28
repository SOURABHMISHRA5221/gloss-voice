# v-wispr: Wispr Flow as the voice engine
Read CLAUDE.md, BRIEF.md, CONTRACT.md. First read Wispr's API docs (start at
https://api-docs.wisprflow.ai/llms.txt: Quickstart, WebSocket, client-side auth, Request Schema,
Usage & Billing) and write docs/wispr.md: endpoints, auth, audio format, how context/dictionary is
sent, languages, limits, cost, and every open question. Then build: app/wispr.py + POST
/api/wispr/token (server holds WISPR_API_KEY, returns short-lived client tokens; key_not_set
without it), web/speech/wispr.js implementing SpeechEngine (mic capture in the format the docs
require, stream to the WebSocket, send the passage's hard_terms and the reader's stuck terms as
context, return text + detected language), and Plan B: the question and recheck boxes auto-send
1.5 s after text stops changing (Wispr Flow desktop dictation), pausing playback on focus. No key in
this environment yet: unit-test the token route and the message building with fakes; never guess an
endpoint silently. Report docs/streams/v-wispr.md, READY FOR INTEGRATION. Target: 1 pm.
