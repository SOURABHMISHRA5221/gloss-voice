# v-web report

Branch `worktree-v-web`. Everything is under `web/` (plain HTML/CSS/ES modules, no build step),
plus tests in `tests/web/`. `app/main.py` serves `web/` at `/`; asset paths are relative and the
API is called at absolute `/api/...`.

## Round 3 (30 Nov), branch `worktree-v-web-map`
P0
- **Term notes**: every marked (teal) term is a button (click, tap, Enter or Space) that opens a
  quiet note: `POST /api/explain` with `term`, `question` set to the same term, the clicked
  sentence last in `context`, and `persona`. It's the same note card as a spoken answer, not read
  aloud (Listen is on the card). Asking out loud is unchanged.
- **Notes reopen**: a note stores its full answer (localStorage, 200 notes max). Clicking it in the
  Notes list, or the teal pin after its sentence (now a real button next to the sentence), opens
  the full card again ("Your saved note", "Back to reading"). Older notes without a stored answer
  open with their summary.
- **Read aloud** (`web/speech/say.js`): tries `POST /api/tts` first (MP3 through one `<audio>`, an
  in-memory cache of 40 parts, the next passage sentence prefetched, text split into parts of 600
  characters or fewer). It falls back to `speechSynthesis` on any non-200. A 503 or health
  `tts:false` stops TTS calls for the session, and 422 `nothing_to_say` skips that part. A bar on
  the card, just under the term heading, has Listen, Pause, Resume and Stop (shown by speech
  state), speed 0.9×, 1× or 1.15× (also for the passage), and a "Read answers aloud" switch.
  Speed and the switch are remembered in `gloss.audio.v1`.
- **Explain statuses**: `resume` goes back to reading (and carries on playing). `not_in_content`,
  or any reply with an empty body, shows as a message with "Back to reading", never as an empty
  card. Errors offer "Try again", which resends the last question or term.
- **Hint**: a small inline chip right after its sentence in the passage, dismissible with ×, at
  most once per section. The old bubble in the dock is no longer used.
- **Your map**: a collapsible panel (`<details>`) below "Where you get stuck", closed by default.
  "Knew this" / "This is new" stay on notes.
- **Home**: one "Who's reading?" card (View as, Thinks in, Explanations in) and a two-column sample
  grid with a distinct "Paste your own text" tile. The copy follows the two-layer positioning.

P1
- **Indic fonts**: Noto Sans and Serif for Devanagari, Tamil, Telugu and Bengali are self-hosted in
  `web/fonts/` (OFL, about 870 KB in total). They load through unicode-range only for scripts on
  the page, so Google Fonts is no longer requested at runtime. Those scripts get 0.15 more line height.
- **"Typed by Wispr Flow"**: a small pill on the question box (and in "You asked") only when we can
  tell. That means app mode, the box armed by the mic or Space, and the text arriving as a
  multi-character insert rather than key presses.
- **Wispr "no answer" (client side)**: a focus guard catches a paste that lands outside any box in
  app mode and puts it into the question or recheck box (auto-send then works as usual). Dictated
  noise says "Didn't catch that" instead of silence, text that arrives during a recheck check shows
  a status, and errors offer Try again.
- **One-step first run**: picking a reader on the home card also sets the think-language, so it's
  one card and then Start.

Round 3 addition (briefs/round3-next.md): `web/recs.js` renders suggestion cards. Each card has
a type icon, the source, the length, the language, "Explains <terms>" and the readiness line,
plus "Suggested from YouTube / the web". Links open in a new tab with noopener, only https URLs
are rendered, and a panel is hidden when the API returns no items. The reader gets suggestions in
three places:
- **What's next** at the end of the passage. It loads once the reader is in the last section, and
  again when a new note or a "This is new" mark changes the terms. A compact top 3 also appears in
  the recheck reply.
- **Learn more** on each note card (up to 3).
- **"Or find something to learn"** on home. With neither key it shows "Key not set:
  TAVILY_API_KEY, YOUTUBE_API_KEY" and a disabled box.

Only term labels (what they asked about, then terms marked "This is new") and the typed topic are
sent, never question text. `?mock=1` has fake example.com suggestions, and `&norecs=1` simulates
missing keys.

Tests: `node --test tests/web/logic.test.mjs` (16 pass, including new resume-word and TTS-split
tests). All `tests/web/e2e_*.py` pass against the app (`GLOSS_URL=http://127.0.0.1:8790/app`;
landing map uses `GLOSS_ORIGIN`). `e2e_personas.py` was updated for the collapsible map and the
inline hint chip.

## What's built
- **Home**: samples from `GET /api/samples` (radio cards), "Paste your own text" (lines starting
  with `#` become headings, otherwise a section every 6 sentences; script detection for Hindi,
  Tamil, Telugu, Bengali), "I think in" (Hindi, Hinglish, Tamil, Telugu, Marathi, Bengali,
  English) and "Explanations in" (my language / English / a mix; a Telugu reader with "My
  language" gets `explain_lang: te`). Choices persist in localStorage. Start is enabled once the
  samples have loaded.
- **Reader**: sections and sentences with the current one highlighted; tap a sentence or use the
  ‹ › buttons / arrow keys. Hard terms are dotted-underlined. **Read aloud** speaks sentence by
  sentence with `speechSynthesis` in the passage language.
- **Voice modes** (header picker, remembered per browser, label always shows the active mode):
  - **"Voice: Wispr Flow app"** (default). The mic button and **Space** focus the question box (or
    the recheck box when a recheck is open), pause playback, and show "Hold your Wispr Flow key and
    ask in any language" in the box. Space does this from Read aloud, the mic button, the empty box
    itself, or with nothing focused; every other button (Next, choices, Simpler, Continue, Skip, the
    hint) keeps native Space, and Space types normally once the box has text. Text
    landing in the box also pauses reading, and every spoken line stops read-aloud first, so an
    answer is never cut off. Typed/dictated questions send the think-language as question_lang.
    v-wispr's `autosend.js` sends whatever lands 1.5 s after it stops changing (both boxes; Enter
    sends at once). Resume, simpler and skip words work when dictated.
  - **"Voice: browser"**: Chrome speech recognition, push-to-talk (hold mic or Space; a quick tap
    or Enter is hands-free; Escape cancels). Live transcript shows while listening; during a
    recheck it shows under the prompt, never in the auto-sent box. If the browser has no
    recognition, the label shows **"Voice: type"**.
  - **"Voice: Wispr Flow"** (API engine) is offered only when `/api/health` says `wispr:true`; the
    default stays app mode. If it can't start, the picker returns to app mode with a message.
- **Answer card**: term + English term chip, what it means, why it matters here, an example from
  home, the quoted sentence, "General knowledge · not from the text" on each part listed in
  `general_knowledge_parts` (bool only → just the example), **Got it, continue**, **Simpler**,
  **Hear again**; spoken in the explanation language. `status=choose` shows 2 to 3 choice chips.
- **No voice for a language**: if the device has no voice for the explanation language (e.g. no
  te-IN voice), nothing is spoken in a wrong voice; the panel shows "No Telugu voice on this
  device" (generic: "No <language> voice on this device"). Read aloud of such a passage is off with
  the same note in the status line.
- **Voice commands** (short utterances only, spoken or dictated): resume "okay / got it /
  continue", "theek hai / samajh gaya / aage chalo", "sari / purinjidhu", "sare / ardhamaindi /
  konasaginchu" (+ native-script forms); simpler "simpler / aur simple / இன்னும் எளிமையா / inka
  simple ga"; skip "skip / chhodo / vendam / vaddu". Resume restarts read-aloud if it was playing.
- **Notes** pinned at the anchor sentence (tap to jump back) and **Where you get stuck** topic
  counts, both in localStorage.
- **Recheck** at each section end: spoken prompt, answer by voice or the box, **Skip** (or say
  skip). Reply shows "You got", "The text also says" with the quote, and "You put it a little
  differently".
- **Hint chip**: at most one per section, for a term related to one asked about before.
- **Failures**: mic blocked, no recognition, offline, recognition network error, `key_not_set`
  ("Key not set: GEMINI_API_KEY"), `empty_question`/`empty_said` ("Didn't catch that"),
  **`rate_limited` / `daily_cap` → "Gloss is busy right now, please try again in a minute"** (calm,
  reading and notes carry on), `model_error`, server down. Never "Something went wrong".
- Engine languages are whitelisted (`apiLang`): hi, en, ta, te, mr, bn, else `auto`.
- Phone (375) and laptop layouts; light and dark; reduced motion; visible focus; text only as text
  nodes.

## Telugu strings for a native speaker to check
Written without a native speaker; please check wording and naturalness.
- Resume: sare / సరే, ardhamaindi / అర్థమైంది, konasaginchu / కొనసాగించు, konasagandi / కొనసాగండి
- Simpler: inka simple ga / ఇంకా సింపుల్‌గా, inka simple / ఇంకా సింపుల్, inka sulabhanga /
  ఇంకా సులభంగా, సులభంగా చెప్పండి
- Skip: vaddu / వద్దు, vadileyi / వదిలేయ్, skip cheyyi / స్కిప్ ("tarvata" was left out on
  purpose: it starts real questions)
- "Didn't catch that": సరిగ్గా వినపడలేదు, మళ్ళీ చెప్తారా? లేదా కింద టైప్ చేయండి.
- "Which one did you mean?": వీటిలో దేని గురించి అడుగుతున్నారు?
- Recheck prompt: ఈ భాగం నుండి మీకు ఏమి అర్థమైందో చెప్తారా?
- Hint chip: <term> గురించి చిన్న వివరణ కావాలా?
- Under the answer: కొనసాగించడానికి “సరే, అర్థమైంది” అనండి, లేదా “ఇంకా సింపుల్‌గా”.

## Mock
`?mock=1` answers from `web/mock.js`. Flags: `&nokey=1` (key_not_set), `&wispr=1` (health says
Wispr is on), `&slow=1`, `&busy=1` (429 rate_limited), `&cap=1` (503 daily_cap).

## Tests
- `node --test tests/web/*.test.mjs`: commands in 6 languages incl. Telugu (with and without
  ZWNJ), paste parsing and script detection, hints, per-part general knowledge, `apiLang`
  whitelist incl. te, voice-mode choice, voice finding (no te-IN voice vs a te_IN voice).
  With v-wispr's `tests/js`: 62/62.
- Browser tests (Playwright + Chrome against `python3 -m http.server 8765 --directory web`):
  `e2e_wispr_app.py` 41/41 (Space right after clicking Read aloud focuses the box; Space on Next,
  a choice and Simpler presses that button; Space on the
  empty box pauses reading with focus already there; an answer is heard when the question lands
  while reading plays; ta/te with "A mix" send question_lang ta/te, also for a picked choice;
  dictated question/"aur simple"/"theek hai"/recheck/"skip"; mode remembered; API engine offered
  only with wispr:true and falling back). These final-review cases fail on the previous code. `e2e_push_to_talk.py` 8/8 (browser mode; nothing sent
  mid-hold), `e2e_busy.py` 10/10, `e2e_telugu.py` 7/7 (chip, no-voice note and silence, te-IN
  voice used when present, "sare" resumes).
- Earlier: real backend in docker, no keys and with keys (screenshots 13–15).
- **Not tested here:** the Wispr Flow desktop app itself, a real microphone and real voices.

Screenshots: `docs/streams/v-web-shots/` (01 home, 02 reader, 03 answer, 04 choices, 05 recheck,
06 reply, 07 hint, 08 key not set, 09–11 phone, 12 dark via the toggle, 13–15 real backend,
16 Wispr Flow app ready, 17 busy, 18 Telugu with no voice, 19 phone dark, 20 tablet reply).
All in the Gloss brand.

## Gloss brand pass (brand/BRAND.md)
- Tokens exactly as BRAND.md: paper/surface #ffffff, wash #f7f7f5, ink #1c1c1c, ink-soft, muted
  #5f5f5f, hairline #ececec; dark tokens only under `[data-theme="dark"]`. One teal accent, used
  only for marked terms (thin underline, English-term chip), pinned notes (note cards, the dot on
  a noted sentence) and the active choice (selected chips and sample). Primary buttons and the mic
  are ink. "Where you are" is a wash fill with an ink underline. No gradients, glow, navy, purple
  or mustard.
- Control edges use #858585 (dark #757575) so inputs, chips and buttons meet 3:1 (WCAG 1.4.11);
  cards and panels keep the brand hairline.
- Fonts: Schibsted Grotesk (UI, headlines, -0.018em) and Source Serif 4 (passage 19px/1.62/66ch,
  answers, notes, transcript) via `@font-face` from `/brand/fonts/`, `font-display: swap`. Indic
  scripts use Noto Sans/Serif Devanagari, Tamil, Telugu, Bengali from Google Fonts, whose
  unicode-range subsets download only for scripts on the page (CSP unchanged).
- Logo: `/brand/gloss-mascot.svg` as an `<img>` (not redrawn), also the favicon. `color-scheme`
  follows the theme toggle, so the mascot's own dark styles follow the toggle, not the OS.
- Dark theme: header toggle (`aria-pressed`), remembered in `gloss.theme.v1`, applied before first
  paint by `theme-init.js` (classic script, CSP `script-src 'self'`). The OS setting alone never
  turns it on.
- Long words wrap everywhere (no sideways scroll with long URLs or Telugu/Tamil compounds); the
  side panel has room so focus rings are never clipped at 1440.
- UX review round 1 fixes: `scroll-padding-bottom` in the reader keeps focused sentences and
  notes above the dock; below 960px the passage and the notes/stuck panels are `inert` while the
  answer sheet is open (focus can't land under it); the home example question is italic ink, not
  teal; the question box shows the full "Hold your Wispr Flow key and ask in any language" where it
  fits (laptop) and "Ask in any language" where it would clip (phone, tablet), with the help line
  above always saying "Hold your Wispr Flow key and ask · it sends itself after a short pause".
  Also: theme-color follows the toggle, the general-knowledge badge no longer indents when it
  wraps, the recheck box asks "Hold your Wispr Flow key and say what you understood", and the
  "No <language> voice" note sits at the top of the card.
- Self-check matrix (8 states × 390/768/1440 × light/toggled dark): 0 text or control-edge
  contrast failures, 0 targets under 44px at 390, 0 overflow, focus ring on every element, brand
  fonts loaded. `tests/web/e2e_theme.py`: 9/9.

## Personas and the knowledge graph (CONTRACT.md "Knowledge graph and personas")
- **View as** segmented control on home and in the reader (from `/api/personas`; hidden if the
  call fails), remembered in `gloss.persona.v1`. Picking a persona on home also sets the
  think-language (Asha hi, Ravi te, Meena ta); switching in the reader refetches the sample with
  `?persona=` and keeps the reader's place. Default: the first persona.
- **Only gap terms are marked**: every hard term is wrapped, `web/knowledge.js` decides
  (server `terms[...].gap`, overridden by the persona's "Knew this" / "This is new"); marked terms
  get a teal 1px underline and a tiny teal dot, and the term of the open note gets accent-wash.
  Without a persona or with an older server, every hard term is marked as before.
- **Note card** (BRAND.md): teal domain label (from `/api/graph`), bold term, dash row with "New to
  you, so this note starts from zero" (or a refresher line for known terms), a Background panel on
  accent-wash with "Analogy · <frame>", "What the speaker is saying" (why_here) in serif italic,
  the quote, Got it / Simpler / Hear again, and a footer with "Knew this" / "This is new" and
  "Explanation — not the speaker's words". Margo: idle in the empty panel, thinking while waiting,
  happy (hero) on the card. `persona` is sent with /api/explain; `frame` and `concept` are used.
- **Knew this / This is new** saved per persona in `gloss.marks.v1`; marks and the map update at
  once.
- **"<name>'s map"** panel: per-domain dot clusters (filled = known, hollow = new to you, ringed =
  moved this session) with a legend and a count.
- **Hints**: a term related to a past question first, otherwise the persona's next gap term (still
  at most one per section).
- Mock in the contract shapes (`web/mock-graph.js`): 3 personas, 12 concepts in 5 domains,
  `?persona=` samples with `terms` and `gaps`, `frame` and `concept` in answers.
- Real backend check (main cd13c8a, `/app`, no keys): 3 personas, 48 concepts on the map, English
  lecture gaps Asha 4 / Ravi 5 / Meena 7 (matches the data). Note for v-docs: on
  `hi-finance-repo`, Ravi and Meena get the same 15 gaps (that's the data, not the UI).
- `tests/web/e2e_personas.py`: 29/29. App URLs are relative and work at `/app` (`?mock=1` too).
- UX review (persona UI) fixes: "View as" keeps keyboard focus (arrow keys move the selection in
  place instead of rebuilding the group; ArrowRight twice reaches Meena with a visible ring, home
  and reader); segments show the name with the role on a small second line and stay on one row on
  desktop (14px radius when they wrap on phones); a marked term never leaves its dot alone on a new
  line; the card's "New to you…" line follows Knew this / This is new; the map's Known dots are ink,
  so teal keeps meaning "new to you" (hollow) and "moved" (ringed).

## For the integrator
- Labels match the README exactly: "Voice: Wispr Flow app", "Voice: browser", "Hold your Wispr
  Flow key and ask in any language". Two more exist: "Voice: type" (browser mode with no
  recognition) and "Voice: Wispr Flow" (API engine, only with a key).
- Fonts: Fraunces + Hind family (incl. Hind Guntur for Telugu) from Google Fonts; CSP allows them.
- No hint text promises mid-sentence language switching.
