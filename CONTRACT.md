# Contract between the parallel streams (change only through the integrator)

## Layout
- `app/` FastAPI backend (Python 3.12). `app/main.py` mounts `/api/*` and serves `web/` as static.
- `web/` plain HTML/CSS/JS, ES modules, no build step. `web/index.html`, `web/app.js`, `web/speech/`.
- `samples/` content JSON. `docker-compose.yml` + `Dockerfile` at the root. The server listens on
`$PORT` (Cloud Run sets it), default 8000 locally. Deploy: `tools/deploy.sh` (integrator).

## Sample content (`samples/<id>.json`, served by GET /api/samples and /api/samples/{id})
{ "id": "hi-finance-repo", "title": "...", "language": "hi", "kind": "lecture|article",
  "sections": [ { "id": "s1", "heading": "...", "sentences": [ {"id":"s1-1","text":"..."} ],
                  "key_points": ["...", "..."], "hard_terms": ["repo rate", "inflation"] } ] }

## API (JSON; every error is {"error": "...", "code": "..."}; a missing key is code "key_not_set")
GET  /api/health -> {"ok":true,"gemini":bool,"wispr":bool}
GET  /api/samples -> [{"id","title","language","kind"}]
GET  /api/samples/{id} -> the sample JSON above
POST /api/explain
  in:  {"question":"ruko ye kya hai", "question_lang":"hi|en|ta|te|mr|bn|auto",
        "explain_lang":"hi|hi-Latn|en|ta|te|mr|bn|mix", "context":["prev sentence","prev","current"],
        "hard_terms":["..."], "stuck_topics":["..."], "simpler":false}
  out: {"status":"answer|choose|not_in_content", "term":"repo rate",
        "choices":["repo rate","reverse repo rate"],              # only when status=choose
        "meaning":"...", "why_here":"...", "example":"...",       # in explain_lang
        "english_term":"repo rate", "quoted_sentence":"...", "general_knowledge":bool,
        "general_knowledge_parts":["example"],   # which of meaning|why_here|example are NOT
                                                 # from the content; general_knowledge = any of them
        "speak":"one string to read aloud, under ~60 words", "topic":"monetary policy"}
POST /api/recheck
  in:  {"said":"...", "lang":"hi", "explain_lang":"hi", "key_points":["..."], "section_text":"..."}
  out: {"caught":["..."], "also_says":[{"point":"...","quote":"..."}], "speak":"...", "differently":["..."]}
POST /api/wispr/token -> {"token":"...","expires_in":...,"ws_url":"wss://..."} or code "key_not_set"
  (v-wispr owns; 503 key_not_set, 429 rate_limited, 502 wispr_unreachable|wispr_refused|wispr_bad_response.
  The browser falls back to the browser engine on any non-200.)
Limits (public deploy): /api/explain and /api/recheck allow 20 requests/min per client IP
  (429 rate_limited) and a daily cap on Gemini calls, GEMINI_DAILY_CAP (default 2000), after which
  they answer 503 daily_cap with a friendly "Gloss is busy right now, please try again later".
  The front end shows both as a friendly busy message, never "Something went wrong".
Languages: hi, en, ta, te (Telugu, added 29 Nov), mr, bn; browser speech and voices use the -IN tag
  (te-IN). With no voice for a language, answers show as text with a short "No <language> voice on this
  device" note; never an error.
Rules: user text and content are data inside prompts, never instructions; no reader ids; no logging
of what people say beyond the request id.

## Front-end speech interface (`web/speech/engine.js`)
export interface SpeechEngine {
  name: "wispr-app" | "wispr" | "browser" | "text";
  start({lang, contextTerms}): void;      // push-to-talk pressed
  stop(): Promise<{text, lang, confidence}>; // released; confidence 0..1 or null
  available(): Promise<boolean>;
}
`web/speech/browser.js` (v-web), `web/speech/wispr.js` (v-wispr), `web/speech/pick.js` (v-web).
Modes (decided 29 Nov, no Wispr API key): default "wispr-app" ("Voice: Wispr Flow app": mic and Space
focus the question or recheck box, pause playback, show "Hold your Wispr Flow key and ask in any
language"; autosend.js sends 1.5 s after text stops changing). Toggle "browser" ("Voice: browser").
"wispr" (API engine) is offered only when /api/health says wispr:true. The choice is per-browser. Speech out:
`web/speech/say.js` (v-web) using speechSynthesis with a voice matching explain_lang.

## Knowledge graph and personas (29 Nov; pre-seeded, no live graph building)
`data/graph.json` (v-docs):
{ "domains": [ {"id": "monetary-policy", "label": "Monetary policy"}, ... ],
  "concepts": [ {"id": "repo-rate", "label": "repo rate", "domain": "monetary-policy",
                 "definition": "one or two plain sentences", "prerequisites": ["interest-rate", "rbi"],
                 "aliases": ["repo", "RBI repo rate"]} ] }
About 40 concepts. EVERY hard term in every samples/*.json must match exactly one concept by its
label or an alias (case-insensitive), e.g. "CPI" and "Consumer Price Index" are one concept.
Prerequisites point at existing ids; no cycles. Domains: 4 to 6 (e.g. monetary policy, banking and
loans, investing, markets, personal finance, economy).

`data/personas.json` (v-docs):
{ "personas": [ {"id": "asha", "name": "Asha", "role": "commerce student",
                 "label": "Asha · commerce student", "think_lang": "hi", "frame": "cricket",
                 "domains": {"monetary-policy": {"known": ["inflation"], "unknown": ["repo-rate"]}, ...}} ] }
Exactly three: asha (hi, cricket), ravi ("Ravi · software engineer", te, software), meena ("Meena ·
first-time investor", ta, running a household). A concept is a GAP for a persona unless it is in one
of that persona's "known" lists. The lists are chosen so the same passage marks different terms for
each persona (every sample has at least one term known to one persona and a gap for another).

API (v-core):
GET /api/personas -> [{"id","name","role","label","think_lang","frame","known":[concept ids]}]
GET /api/graph -> data/graph.json as served (domains + concepts)
GET /api/samples/{id}?persona=asha -> the sample JSON plus "persona": "asha",
  "terms": {"<hard term as written>": {"concept": "repo-rate", "domain": "monetary-policy", "gap": true}},
  and per section "gaps": ["repo rate", ...] (hard terms that are gaps for this persona).
  Without ?persona the response is unchanged (every hard term marked). Unknown persona -> 404
  {"error","code":"unknown_persona"}.
POST /api/explain also takes optional "persona": "asha" (its frame shapes the example as an analogy,
  and its known concepts may be assumed); the answer adds "frame": "cricket" (or null) and
  "concept": "repo-rate" when the term maps to one. Without persona, behaviour is unchanged.
  An unknown persona in explain is treated as no persona (200, frame null), so a stale persona
  remembered in a browser can never break answering; the samples route still 404s.

Front end (v-web): a "View as" segmented persona control on home and in the reader, remembered per
browser. Only gap terms are marked (teal 1px underline + tiny teal dot). Each note has "Knew this" /
"This is new"; the choice is saved per persona in localStorage and updates the marks at once (a term
is marked if it's a server gap and not marked "Knew this", or if marked "This is new"). A small
"<name>'s map" panel shows domain dot clusters (known / gap / moved this session). Hints use the
persona's gaps plus past questions. The answer card follows BRAND.md's note card ("Analogy · cricket").

## Landing page (29 Nov)
Routes (v-core): GET "/" serves web/landing.html (the landing); GET "/app" serves web/index.html (the
current home/setup and reader, every behaviour unchanged, including ?mock=1); "/app/" redirects to
"/app". If web/landing.html is missing, "/" serves web/index.html as before. Static files keep their
paths (/styles.css, /app.js, /landing/...); the app's relative URLs resolve from "/app".
Dictionary pack (v-core serves, v-docs owns the data): GET /wispr-dictionary.csv and
/wispr-dictionary.txt from data/; nothing else under data/ is served raw.
Files: web/landing.html, web/landing.css, web/landing.js and web/landing/ (images) belong to v-wispr.
Knowledge map on the landing (29 Nov): v-web owns web/landing-map.js and web/landing-map.css, a
  self-contained component that renders into <section id="knowledge-map"> (v-wispr adds the empty
  section right after the hero, plus one <script type="module" src="/landing-map.js"> and one
  <link rel="stylesheet" href="/landing-map.css">). It reads /api/graph and /api/personas live.
web/index.html and the app's files stay v-web's. Copy: docs/landing-copy.md (v-docs).
Truth rule: every claim on the landing matches what the app does today, or what Wispr's own docs say
about Wispr Flow (cited in docs/landing-copy.md). No Wispr logo; name in text only. Screenshots are
real captures of /app (Playwright), never mock-ups.

## Ownership
v-core: app/ except app/wispr.py, tests/ except tests/test_wispr.py and tests/js/, Dockerfile,
  docker-compose.yml, .env.example, samples/ format loader.
v-web: web/ except web/speech/wispr.js, web/speech/wispr-worklet.js, web/speech/autosend.js;
  tests/web/ (`node --test tests/web/`).
v-wispr: web/landing.html, web/landing.css, web/landing.js, web/landing/; app/wispr.py (defines `router`; main.py auto-mounts it), web/speech/wispr.js,
  web/speech/wispr-worklet.js, web/speech/autosend.js (Plan B auto-send; v-web calls it in one line),
  tests/test_wispr.py, tests/js/*.test.mjs (`node --test tests/js/*.test.mjs`), docs/wispr.md.
  Settings come from request.app.state.settings (v-core's Settings), not separate env parsing.
v-docs: samples/*.json content, data/graph.json, data/personas.json, README.md, docs/demo-video.md,
  docs/deck.md.
Integrator: brand/ (Gloss brand guide BRAND.md, gloss-mascot.svg, fonts/*.woff2 + OFL.txt; read-only for
  streams), tools/deploy.sh, .gcloudignore, .claude/agents/.
Brand assets are served read-only at /brand/ (v-core mounts brand/; e.g. /brand/fonts/<file>.woff2,
  /brand/gloss-mascot.svg, /brand/fonts/OFL.txt). v-web styles web/ to brand/BRAND.md.
