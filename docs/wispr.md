# Wispr Flow in Gloss Voice

## Status: the desktop app is the primary voice path; the API is built and waiting on access

- **Primary (no key needed): the Wispr Flow desktop app.** It dictates into Gloss's question box
  and recheck box like any text box. `web/speech/autosend.js` sends the text 1.5 s after it stops
  changing, so speaking into Wispr Flow drives the whole flow with no API. Tested for app
  dictation: one paste or quick bursts send once, focusing the box or a stray space never sends,
  Wispr's "press enter" sends once, and the same question can be asked again after the box clears.
- **Built, waiting on API access: the Wispr Flow API engine** (`app/wispr.py`,
  `web/speech/wispr.js`). Implemented and unit-tested against the documented protocol (client
  tokens, WebSocket streaming, hard terms as `dictionary_context`), but never run against the live
  API: Wispr's API is exclusive access and we have no `WISPR_API_KEY`. The UI offers it only when
  `/api/health` says `wispr: true`. When access arrives, run the checklist below.

The rest of this file describes the API as read from https://api-docs.wisprflow.ai on
29 Nov 2026 (Introduction, Quickstart, Usage & Billing, Request Schema, WebSocket API, WebSocket
Quickstart, Client Side Auth Basics, Generate Access Token, Warm Up API, REST with Client auth,
and the `cilent_side.yaml` / `rest_api_v2.yaml` OpenAPI files). Items marked **Open** need the
first live run.

## First live run, when API access arrives (about 5 minutes, a few cents of audio)

Do these in order; stop at the first step that fails.

1. Put the key in `.env` as `WISPR_API_KEY`, then `docker compose up --build`.
2. `curl -s localhost:8000/api/health` shows `"wispr":true`.
3. `curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8000/api/wispr/token` prints `200`.
   A `502` means Wispr refused the key (wrong key, or the org isn't approved yet).
4. In Chrome, open the app with DevTools > Network > WS open. The UI says "Voice: Wispr Flow".
5. Hold the mic, say "ruko, repo rate kya hai?", release. The text should appear within ~2 s.
6. If it fails, click the `client_ws` row > Messages and read Wispr's reply:
   - Reply to `auth` is an error mentioning `start` or an unknown type: Wispr runs the older
     protocol (Open 1). Stop and hand this back to Claude with the message text.
   - `auth` is fine but the result is empty or an audio error: in `web/speech/wispr.js` set
     `FIRST_PACKET_WAV_HEADER = true`, rebuild, retry. Still failing: set `PACKET_SECONDS = 0.25`.
7. Note whether the Hindi came back in Devanagari or Roman script, and the `detected_language`
   (Open 6). Then ask once in Tamil (`ta`) and once in English.

## How Gloss Voice uses it

```
browser                         our server (FastAPI)               Wispr Flow
  | POST /api/wispr/token  -->    | POST /generate_access_token -->  |
  |                               |   Authorization: Bearer <key>    |
  | <-- {token, expires_in}       | <-- {access_token, expires_in}   |
  | wss://.../client_ws?client_key=Bearer%20<token>  ------------->  |
  | auth {access_token, language, context}  --------------------->   |
  | <-- {"status":"auth"}                                            |
  | append {position, audio_packets{...}} x N  ------------------>   |
  | commit {total_packets: N}  ---------------------------------->   |
  | <-- {"status":"text","final":true,"body":{text,detected_language}}
```

The org API key never leaves the server. Audio goes from the browser straight to Wispr; our
server never sees audio, only the recognised text later sent to `/api/explain` or `/api/recheck`.

## Endpoints

Base: `https://platform-api.wisprflow.ai/api/v1/dash`

| Use | Call | Auth |
|---|---|---|
| Mint client token (server) | `POST /generate_access_token` JSON `{client_id, duration_secs, metadata?}` -> `{access_token, expires_in}` | `Authorization: Bearer <org key>` (format `fl-...`) |
| Stream audio (browser) | `wss://platform-api.wisprflow.ai/api/v1/dash/client_ws?client_key=Bearer%20<JWT>` | JWT in query |
| Warm up (optional) | `GET /warmup_dash` -> `{"status":"warmed"}` | org key |
| REST fallback (not used) | `POST /client_api` with `{audio, language, context}` | `Bearer <JWT>` |

We use `client_id = "gloss-voice-web"` for every reader (the docs say it "should be consistent for
every user"; we hold no reader ids, so one id for the app). `duration_secs` is
`WISPR_TOKEN_SECONDS` (default 300) and the base URL is `WISPR_API_BASE` (default above); the
WebSocket URL is derived from that base and returned to the browser as `ws_url`.

Our route: `POST /api/wispr/token` -> `{"token","expires_in","ws_url"}` (no-store), or
`{"error","code"}` with 503 `key_not_set`, 429 `rate_limited`, 502 `wispr_unreachable` /
`wispr_refused` / `wispr_bad_response`. It has no caller check: fine on localhost, but before a
public deployment add an Origin check, or anyone could spend the Wispr quota.

## Auth

- Server: `generate_access_token` with the org key. 401 means a bad org key.
- Browser: JWT in the WebSocket URL as `client_key=Bearer%20<JWT>`, then the first message is
  `{"type":"auth","access_token":"<JWT>", "language":[...], "context":{...}}`. The server replies
  `{"status":"auth"}`. We send no audio until that reply (we buffer packets until then).
- Token errors (REST shape): `{"detail": "..."}` with 401 (`Token has expired`, `Token has been
  revoked`, ...), 400 malformed, 500 server. On expiry: mint a new token.

## Audio format

- Base64 single-channel 16-bit signed little-endian PCM at 16 kHz (`audio_encoding: "wav"`,
  `byte_encoding: "base64"`).
- The browser records at 44.1 or 48 kHz, so an AudioWorklet (`web/speech/wispr-worklet.js`)
  downsamples to 16 kHz floats; the main thread converts to int16 and base64.
- Packets: every packet must have the **same duration**. We send **1.0 s** packets
  (16000 samples, 32000 bytes) as the WebSocket page recommends ("ideally 1-second chunks"). The
  last packet is zero-padded to full length, so the duration rule holds.
- `append` message, exactly as on the WebSocket API page:
  `{"type":"append","position":<index of first packet>,"audio_packets":{"packets":[b64],
  "volumes":[rms],"packet_duration":1.0,"audio_encoding":"wav","byte_encoding":"base64"}}`.
  `position` counts packets, not messages (4 packets in each of 2 messages -> next position 8).
  We send one packet per message.
- `commit`: `{"type":"commit","total_packets":N}`; the server acks with
  `{"status":"info","message":{"event":"commit_received"}}`, then sends the final text and closes.
- Limit: 25 MB or 6 minutes of audio per request. Push-to-talk questions are a few seconds; we
  also cap one hold at 120 s on the client.

## Context and dictionary (the reason we use Wispr)

Sent once, in the `auth` message:

```json
"language": ["hi", "en"],
"context": {
  "app": {"name": "Gloss Voice", "type": "ai"},
  "dictionary_context": ["repo rate", "inflation", "expense ratio"],
  "content_text": "<current sentence and the two before it>"
}
```

- `dictionary_context`: "uncommon names or words relevant to the context". We send the current
  section's `hard_terms` plus the reader's past stuck terms, deduped, at most 50, each at most 60
  characters.
- `content_text`: plaintext of the page the user dictates in. We send the anchor context (current
  sentence + 2 before), at most 2000 characters.
- `app.type = "ai"`: the reader is asking an AI tutor, which is exactly the documented case.
- No user names or ids are sent (`user_identifier`, `user_first_name` left out).

## Languages

- `language` is a list of ISO 639-1 codes. One code **forces** that language; several codes
  limit detection to those; empty means detect across all languages ("less accurate").
- Gloss sends the reader's think-language plus English, because the point is code-mixed speech:
  `hi -> ["hi","en"]`, `ta -> ["ta","en"]`, `mr -> ["mr","en"]`, `bn -> ["bn","en"]`,
  `en -> ["en","hi"]`, anything else -> `[]`. We never send one code, so we never force a language.
- Responses carry `body.detected_language` (ISO 639-1). `stop()` returns it as `lang`.

## Responses

- `{"status":"auth"}`: authenticated.
- `{"status":"info","message":{"event":"..."}}`: informational (e.g. `commit_received`).
- `{"status":"text","final":false,"body":{"text","detected_language"},"position"}`: interim,
  "roughly every 30 seconds", so short questions usually get only the final one.
- `{"status":"text","final":true,...}`: final text; the socket then closes.
- `{"status":"error", ...}`: unrecoverable; the socket closes. We read the message from `error`,
  `message` or `detail`, whichever is present (see Open 5).

## Cost, limits, availability

- Billing is by "usage tokens"; there is no public per-minute price in the docs. Prepaid credits,
  then monthly invoicing per contract. Usage shows near-real-time in the Developer Platform.
- **No spend limits in the dashboard** ("make sure you use the API in your code responsibly"). So
  our server rate-limits token minting (30 tokens per minute per process) and tokens live 5 min.
- **Exclusive access**: the API needs the organisation to be approved by Wispr
  (enterprise@wisprflow.ai). This is the main availability risk, which is why the app falls back
  to the browser's speech recognition with no key, and why Plan B (Wispr Flow desktop dictating
  into our text boxes with 1.5 s auto-send) exists.

## Open questions (check on the first live run)

1. **Two protocol versions in the docs.** The WebSocket API page and the WebSocket Quickstart use
   `auth` + `append{position, audio_packets}` + `commit{total_packets}`. The `cilent_side.yaml`
   OpenAPI file still describes an older `start{properties}` + `append{audio, chunk_number}` +
   `commit` flow with `session_started` / `chunk_received` / `partial` / `success` responses. We
   implement the newer one (two pages agree on it). If the server answers our `auth` with an error
   about `start`, the old protocol is live; the message builders in `web/speech/wispr.js` are the
   only place to change.
2. **WAV header.** The old OpenAPI file says the first chunk carries a 44-byte WAV header; the
   newer Quickstart sample sends raw int16 PCM with no header. We send raw PCM. A flag in
   `wispr.js` (`FIRST_PACKET_WAV_HEADER`) adds the header to packet 0 if Wispr needs it.
3. **Chunk duration.** The prose says "ideally 1-second chunks"; the Quickstart sample uses 50 ms
   (`BUFFER_SIZE 2400 / 48000`). We use 1 s (`PACKET_SECONDS` in `wispr.js`). If final text comes
   back slowly or truncated, try 0.25 s.
4. **`access_token` in the auth message on `client_ws`.** The token is already in the URL; the
   docs' samples still send `access_token` in `auth`. We send the same JWT in both places.
5. **Error message shape on the socket.** The prose shows only `status: "error"`, the OpenAPI
   file has `{"status":"error","error":"..."}`, the Quickstart sample reads `message.error`. We
   accept `error`, `message` or `detail`.
6. **Multi-language list behaviour.** The docs define one code (force) and empty (detect all),
   but not exactly how `["hi","en"]` treats Hinglish: whether Hindi comes back in Devanagari or
   romanised, and what `detected_language` says for a code-mixed sentence. Gloss's `/api/explain`
   accepts both scripts, so either works; note what we see.
7. **Dictionary size limit.** None documented; we cap at 50 terms.
8. **Tamil, Marathi, Bengali quality.** "100+ languages" is claimed; not verified for ta/mr/bn
   with English jargon mixed in. Test `ta` once for the acceptance run.
9. **Price per minute.** Not public. Ask Wispr, and put the answer in the deck's dependency slide.
