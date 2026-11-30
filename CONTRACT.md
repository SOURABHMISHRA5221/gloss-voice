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
GET  /api/health -> {"ok":true,"gemini":bool,"wispr":bool,"tts":bool,"tts_error":""}   # tts: natural voice configured;
     # tts_error: why it last failed, e.g. "voices:DefaultCredentialsError" or "synthesize:HTTPStatusError:403" ("" = fine)
GET  /api/samples -> [{"id","title","language","kind"}]
GET  /api/samples/{id} -> the sample JSON above
POST /api/explain
  in:  {"question":"ruko ye kya hai", "question_lang":"hi|en|ta|te|mr|bn|auto",
        "explain_lang":"hi|hi-Latn|en|ta|te|mr|bn|mix", "context":["prev sentence","prev","current"],
        "hard_terms":["..."], "stuck_topics":["..."], "simpler":false}
  out: {"status":"answer|choose|not_in_content|resume", "term":"repo rate",
        "choices":["repo rate","reverse repo rate"],              # only when status=choose
        "meaning":"...", "why_here":"...", "example":"...",       # in explain_lang
        "english_term":"repo rate", "quoted_sentence":"...", "general_knowledge":bool,
        "general_knowledge_parts":["example"],   # which of meaning|why_here|example are NOT
                                                 # from the content; general_knowledge = any of them
        "speak":"one string to read aloud, under ~60 words", "topic":"monetary policy"}
Round 3 changes to /api/explain (30 Nov, v-core):
  - optional "term": "repo rate" = a TERM NOTE (the reader clicked an underlined term). "question" may
    then be empty or missing; the server explains exactly that term for the sentence in "context"
    (send the clicked sentence LAST), never answers "choose" or "resume", and returns the same answer
    shape as a spoken question: meaning, why_here, example (an analogy from the persona's frame when
    "persona" is sent), english_term, quoted_sentence, general_knowledge(_parts), frame, concept, speak.
  - status "resume": the question was only a carry-on phrase ("understood, thanks", "theek hai
    shukriya", "got it", "புரிஞ்சுது", "అర్థమైంది"...). No model call; every other field is empty.
    The front end treats it exactly like its own resume intent (back to reading, carry on playing).
    A real question containing these words ("ok, what is repo rate?") is still a question.
  - status "not_in_content" now also fills "meaning" with the same fixed message as "speak", so no
    renderer can show an empty card. Front ends should show it as a message, not as a note.
  - an "answer" never has an empty body: if the model gives no usable text the server answers 422
    {"code":"empty_question","error":"Didn't catch that. Try again, or type it."} (the retry path).
POST /api/tts (30 Nov, v-core): natural voice for answers and read-aloud.
  in:  {"text":"one sentence or one answer, 1..600 chars", "lang":"hi|hi-Latn|en|ta|te|mr|bn|mix"}
       (an -IN tag such as "ta-IN" is accepted too)
  out: 200 audio/mpeg (MP3 bytes). Headers: X-TTS-Voice (the Google voice used),
       Cache-Control: private, max-age=86400. Play it through an <audio> element; change speed with
       audio.playbackRate (the server always synthesises at 1x).
  errors: 422 invalid_request (empty, or over 600 chars: split by sentence first),
       422 nothing_to_say (only punctuation or emoji: skip it, don't fall back),
       429 rate_limited (60 TTS requests/min per client IP, separate from the question limit),
       503 tts_unavailable (no Google credentials, e.g. local docker compose; TTS_DAILY_CHAR_CAP
       reached; or any Google error). The front end falls back to speechSynthesis on ANY non-200,
       and after a 503 may stop calling /api/tts for the rest of the page session.
  Voice: Google Cloud Text-to-Speech, picked per language from the live voices list: Chirp 3 HD
       where it exists, else Neural2, else WaveNet, else Standard. Text written in Devanagari, Tamil,
       Telugu or Bengali script gets that script's voice whatever "lang" says; Latin-script text for
       hi-Latn or mix gets the en-IN voice. Repeated text comes from an in-memory cache and doesn't
       count against the daily character cap. Nothing is stored on disk.
What's next, Learn more, Search (30 Nov 19:40, v-core; briefs/round3-next.md). Sources: YouTube Data
  API v3 (YOUTUBE_API_KEY) and Tavily (TAVILY_API_KEY). A missing key just removes that source.
  These routes NEVER fail because of a source: no key, a cap reached or an upstream error all give
  200 with fewer items (possibly {"items": []}); the UI hides the panel when items is empty.
  Item: {"type":"video|article|podcast", "title":"...", "url":"https://...", "source":"YouTube ·
         <channel>" or the site's domain, "duration_s":754 or null, "lang":"hi|ta|te|en|..." or null,
         "covers":["repo rate"],   # the reader's terms (as written in the lesson) this pick explains
         "readiness":{"ready":true|false, "prerequisite":"interest rate" or null,
                      "text":"Ready for you" | "A stretch: read up on interest rate first"},
         "provider":"youtube|web"}   # label honestly: "Suggested from YouTube" / "from the web"
  GET /api/next?sample=<id>&persona=<id>&terms=<comma list>&lang=<hi|ta|te|en|mr|bn|hi-Latn|mix>
    -> {"items":[3..6 items], "terms":["repo rate", ...]}   ("terms" = the gaps it searched for)
    terms = what the reader asked about or marked "This is new", most recent or most important
    first. Only terms that are hard terms of that sample or graph concepts are used; anything else
    is dropped (privacy). With no usable terms: the persona's gap terms in the sample; with no
    persona: all hard terms. Picks: up to 2 videos for the top term, 1 article for each of the top
    3 terms, 1 podcast if found. readiness comes from the graph (no model): a stretch when the
    covered concept has a prerequisite the persona doesn't know. Unknown sample -> 404 not_found;
    unknown persona -> treated as none.
  GET /api/learn-more?term=<term>&lang=<code>&persona=<id optional>
    -> {"items":[up to 3: 1 video, 2 articles]}. term must be a graph concept (label or alias) or a
    lexicon term, else {"items": []}.
  GET /api/search?q=<typed topic, 1..80 chars>&lang=<code>
    -> {"items":[up to 3 videos + 5 web results]}, readiness {"ready":true,...}, covers [].
    Over 80 chars or empty -> 422 invalid_request. Typed search may use at most a quarter of the
    day's YouTube cap and half of the Tavily cap, so it can't starve What's next. What's next
    tops up to 3 items from leftover results when a topic is thin (fewer only if nothing came back).
    A failed upstream query is remembered as empty for 10 minutes (no retry burning the cap).
  Language: YouTube relevanceLanguage = the reader's language (hi/ta/te/mr/bn, else en); Tavily
    adds "in Hindi/Tamil/Telugu/Marathi/Bengali" to the query, with an English query as fallback
    only when that finds no article. Videos (30 Nov fix): kept ONLY if their detected language is
    the reader's or English, the reader's first; others and unknown are dropped (relevanceLanguage
    is just a hint). Detection: YouTube's audio language, else the title's script, else a language
    named in the title ("in Malayalam"), else Latin = English. Any youtube.com / youtu.be result
    from Tavily is type "video", source "YouTube", under the same rule. "lang" on each item is the detected language (script of the
    title, or YouTube's audio language), null if unknown.
  Limits: 20 requests/min per client IP shared by the three routes (429 rate_limited);
    YOUTUBE_DAILY_SEARCHES (default 40; one search costs 100 of the key's 10,000 daily units) and
    TAVILY_DAILY_SEARCHES (default 150), reset at midnight IST; every query cached 24 h in memory
    by (source, query, lang). Response header X-Searches: "youtube=N,web=M" = fresh upstream
    searches this request spent (0 when served from cache); tools/prewarm.py sums it.
  Privacy: only term labels (the graph's English label), the words typed into the search box and
    fixed words ("explained", "podcast episode", a language name) go to YouTube and Tavily. Never
    a question, a recheck answer, an IP or an id.
  /api/health adds "youtube":bool and "web_search":bool (keys present).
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
