# v-web report

Branch `worktree-v-web`. Everything is under `web/` (plain HTML/CSS/ES modules, no build step).
`app/main.py` should serve `web/` at `/` with `index.html` as the index; all asset paths are
relative and the API is called at absolute `/api/...`.

## What's built
- **Home**: samples from `GET /api/samples` (radio cards), "Paste your own text" (lines starting
  with `#` become headings, otherwise a section every 6 sentences), "I think in" (Hindi, Hinglish,
  Tamil, Marathi, Bengali, English) and "Explanations in" (my language / English / a mix).
  Choices persist in localStorage.
- **Reader**: sections and sentences with the current one highlighted; tap a sentence or use the
  ‹ › buttons / arrow keys. Hard terms are dotted-underlined. **Read aloud** speaks sentence by
  sentence with `speechSynthesis` in the passage language.
- **Ask**: hold the mic button or **Space** (push-to-talk). A quick tap, or Enter on the focused
  button, starts hands-free listening (tap again to send); Escape cancels. Playback pauses on press
  and on focusing the text box. Live transcript shows while listening.
- **Answer card**: term + English term chip, what it means, why it matters here, an example from
  home, the quoted sentence, "General knowledge · not from the text" label, **Got it, continue**,
  **Simpler**, **Hear again**; spoken aloud in the explanation language. `status=choose` shows
  2 to 3 choice chips (spoken prompt in their language). Low browser-recognition confidence
  (< 0.45) with 2+ hard terms near the current sentence shows local choices without a request.
- **Voice commands** (checked in the browser, short utterances only): resume "okay / got it /
  continue", "theek hai / samajh gaya / aage chalo", "sari / purinjidhu" (+ Devanagari, Tamil,
  Marathi, Bengali script forms); simpler "simpler / aur simple / இன்னும் எளிமையா"; skip
  "skip / chhodo / vendam". Resume restarts read-aloud if it was playing when you asked.
- **Notes** pinned at the anchor sentence (tap to jump back; a dot marks the sentence) and
  **Where you get stuck** topic counts, both in localStorage.
- **Recheck** at each section end (sections with ≥3 sentences or key points): spoken prompt,
  answer by mic or the box, **Skip** (or say skip). Reply shows "You got", "The text also says" with
  the quote, and "You put it a little differently". Continue moves into the next section and
  resumes reading if it was playing.
- **Hint chip**: when the current or next 2 sentences hold a section hard term that matches (or
  shares a word with) a term you asked about before, "Want a quick explanation of X?" in your
  language. At most one per section.
- **Engine label**: "Voice: Wispr Flow" / "Voice: browser fallback" / "Voice: type".
  `speech/pick.js` loads `./wispr.js` only when `/api/health` says `wispr:true`, uses
  `createWisprEngine()` (or `new WisprEngine()`), and falls back to the browser engine when
  `available()` is false or throws (any non-200 from the token route). A Wispr error mid-session
  (`wispr`/`unavailable`) switches to the browser engine with a message; "Cancelled" is ignored.
- **Plan B hook**: one call each for the question box and the recheck box:
  `bindAutoSend(el, { send })` from v-wispr's `speech/autosend.js`, imported optionally.
- **Failures**: mic blocked → message + text box; no recognition (non-Chrome) → "Voice: type",
  message, mic greyed; offline → banner and offline message; recognition network error → message;
  `key_not_set` → answer area "Key not set: GEMINI_API_KEY" (name parsed from the error) + README
  pointer; `empty_question`/`empty_said` → "Didn't catch that, try again?" in their language;
  `rate_limited`, `model_error`, server down → plain messages with "Back to reading". With no
  health response the home screen still renders and paste works.
- Phone (375) and laptop layouts; light and dark; reduced motion respected; visible focus rings;
  text always rendered as text nodes (no innerHTML).

## Mock
`?mock=1` answers from `web/mock.js` (two small samples written for the mock, canned answers,
choose on "ye kya hai" with several terms in context). `&nokey=1` → key_not_set, `&wispr=1` →
health says Wispr is on, `&slow=1` → 2.5 s answers. Error shapes and codes match v-core's.

## Tested
- Headless Chrome walk-through against the mock (scripts not committed): 21/21 checks pass —
  home, reader, ask → answer with 3 parts + quote, note pinned at the right sentence, stuck topic
  counted, "aur simple", "theek hai", choices, recheck → reply → continue into section 2, hint
  chip, key_not_set badge and answer text, no-API home + paste + error, no overflow at 375 px.
- With v-wispr's `wispr.js` + `autosend.js` copied in temporarily (not committed): 6/6 —
  Wispr on but token route failing → "Voice: browser fallback"; question box auto-sends after the
  pause, no duplicate; Enter sends once; recheck box auto-sends.
- Node tests for spoken commands, paste parsing and hints: 7/7.
- **Real backend** (main at 2235537 merged, `docker build` + `docker run -p 8010:8000`, no CSP
  violations): with no keys, the 3 real samples list, the badge and the answer area say
  "Key not set: GEMINI_API_KEY". With the worktree's keys (2 Gemini calls, well under a cent):
  Hindi sample, "ruko, repo rate kya hai?" → Hindi answer with English term, quote, note pinned;
  section-end recheck → reply with "You got" and quotes. Screenshots 13–15.
- A fresh code review found 10 state/keyboard issues (recheck prompt cancelled by the
  read-aloud loop, Space dead after "didn't catch that", Space active on home, a late answer
  speaking over the mic or replacing the recheck, spoken "skip" sent as a question, stale
  auto-resume, a hung recogniser, result-handler errors treated as engine failures, bare "simple"
  matching questions). All fixed and re-tested.
- **Not tested here:** a real microphone, real speech recognition, and real voices (headless has
  none). Needs the manual voice checklist in Chrome after integration.

Screenshots: `docs/streams/v-web-shots/` (01 home, 02 reader, 03 answer, 04 choices, 05 recheck,
06 recheck reply, 07 hint, 08 key not set, 09–11 phone, 12 dark).

## For the integrator
- Fonts load from Google Fonts; `main.py`'s CSP already allows them. Offline, system fonts.
- General knowledge is labelled per part ("General knowledge · not from the text" on each of
  meaning / why here / example listed in `general_knowledge_parts`). With an older backend that
  sends only the bool, only the example is labelled.
- Only one sentence is ever `.current`; the highlighter now animates in but snaps off, so a
  screenshot mid-move no longer shows two partly highlighted sentences.
- Tamil/Bengali/Marathi read-aloud depends on the machine having those voices; text always shows.
- The browser fallback recognises one language (from "I think in"); code-mixed speech is Wispr's job.

READY FOR INTEGRATION
