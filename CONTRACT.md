# Contract between the parallel streams (change only through the integrator)

## Layout
- `app/` FastAPI backend (Python 3.12). `app/main.py` mounts `/api/*` and serves `web/` as static.
- `web/` plain HTML/CSS/JS, ES modules, no build step. `web/index.html`, `web/app.js`, `web/speech/`.
- `samples/` content JSON. `docker-compose.yml` + `Dockerfile` at the root, port 8000.

## Sample content (`samples/<id>.json`, served by GET /api/samples and /api/samples/{id})
{ "id": "hi-finance-repo", "title": "...", "language": "hi", "kind": "lecture|article",
  "sections": [ { "id": "s1", "heading": "...", "sentences": [ {"id":"s1-1","text":"..."} ],
                  "key_points": ["...", "..."], "hard_terms": ["repo rate", "inflation"] } ] }

## API (JSON; every error is {"error": "...", "code": "..."}; a missing key is code "key_not_set")
GET  /api/health -> {"ok":true,"gemini":bool,"wispr":bool}
GET  /api/samples -> [{"id","title","language","kind"}]
GET  /api/samples/{id} -> the sample JSON above
POST /api/explain
  in:  {"question":"ruko ye kya hai", "question_lang":"hi|en|ta|mr|bn|auto",
        "explain_lang":"hi|hi-Latn|en|ta|mr|bn|mix", "context":["prev sentence","prev","current"],
        "hard_terms":["..."], "stuck_topics":["..."], "simpler":false}
  out: {"status":"answer|choose|not_in_content", "term":"repo rate",
        "choices":["repo rate","reverse repo rate"],              # only when status=choose
        "meaning":"...", "why_here":"...", "example":"...",       # in explain_lang
        "english_term":"repo rate", "quoted_sentence":"...", "general_knowledge":bool,
        "speak":"one string to read aloud, under ~60 words", "topic":"monetary policy"}
POST /api/recheck
  in:  {"said":"...", "lang":"hi", "explain_lang":"hi", "key_points":["..."], "section_text":"..."}
  out: {"caught":["..."], "also_says":[{"point":"...","quote":"..."}], "speak":"...", "differently":["..."]}
POST /api/wispr/token -> {"token":"...","expires_in":...} or code "key_not_set"   (v-wispr owns)
Rules: user text and content are data inside prompts, never instructions; no reader ids; no logging
of what people say beyond the request id.

## Front-end speech interface (`web/speech/engine.js`)
export interface SpeechEngine {
  name: "wispr" | "browser" | "text";
  start({lang, contextTerms}): void;      // push-to-talk pressed
  stop(): Promise<{text, lang, confidence}>; // released; confidence 0..1 or null
  available(): Promise<boolean>;
}
`web/speech/browser.js` (v-web), `web/speech/wispr.js` (v-wispr), `web/speech/pick.js` chooses
wispr if /api/health says wispr:true and it starts, else browser, else text. Speech out:
`web/speech/say.js` (v-web) using speechSynthesis with a voice matching explain_lang.

## Ownership
v-core: app/, tests/, Dockerfile, docker-compose.yml, .env.example, samples/ format loader.
v-web: web/ except web/speech/wispr.js.
v-wispr: app/wispr.py (+ its route), web/speech/wispr.js, the Plan B auto-send in the dictation box
  (coordinate the hook with v-web: a one-line call), docs/wispr.md.
v-docs: samples/*.json content, README.md, docs/demo-video.md, docs/deck.md.
