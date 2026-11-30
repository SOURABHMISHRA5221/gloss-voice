# Round 3: final changes before submission (30 Nov, deadline 23:59 IST)

Feedback from Ashritha and Sourabh, 30 Nov 18:40 IST. Timeline (IST), hard:
- 21:15 every stream merged by the integrator (P0 must be in; P1 if done; drop P2 rather than slip)
- 21:30 deploy (tools/deploy.sh), live check
- 21:30–21:50 Sourabh records scene 6 on the live app
- 22:45 video final; 23:15 submit. Nothing deploys after 22:30.

Positioning for every surface (landing, app copy, README, video): "Consume content in the language
you think in", two layers. **Gloss = context from your world** (marks only what you'd miss, examples
from your world). **Gloss Voice = context in your language** (ask out loud, answers in kind).
Pitch line: "Wispr Flow made voice work for Hinglish. Gloss Voice makes that voice useful for
learning: ask about the exact sentence you're stuck on, in the language you think in."

Truth rules (checked 30 Nov on wisprflow.ai and docs.wisprflow.ai):
- Wispr Flow supports "100+ languages"; Hinglish is named; **Tamil is supported but must be selected
  in settings; Telugu is NOT listed** → never say Telugu works in Wispr Flow (Telugu = Voice: browser).
- Whispering: OK to claim ("can handle speech as quiet as a whisper", wisprflow.ai FAQ).
- Self-correction: say "change your mind mid-sentence ('5… actually 6') and Flow keeps what you
  meant" (wisprflow.ai: "Catches your corrections"). Don't use the name "Backtrack".
- Wispr Flow runs on Mac, Windows, iPhone and Android (Android 13+). Our app is tested on desktop Chrome.
- Privacy wording: "Gloss Voice never receives your audio. Voice is handled by Wispr Flow under its own
  policy; only the words of your question reach our server." Never "never records your voice".
- No numbers that are goals presented as results. No "first product".

---

## v-core (API) — owner of app/, samples/, data/

P0-1 **Natural voice for answers: /api/tts.** Read-aloud and spoken answers sound robotic (browser
speechSynthesis). Add `POST /api/tts {text, lang}` → audio/mpeg from Google Cloud Text-to-Speech
(the API is already enabled in gloss-voice-wispr-2611; Cloud Run's service account authenticates
with ADC, no key). Use Chirp 3 HD voices where they exist for hi-IN, ta-IN, te-IN, en-IN (check with
the voices list call; fall back to the best Neural2/Wavenet voice for that language). Cache by
sha256(text+voice) in memory (LRU) so repeated sentences cost nothing; cap text at 600 chars;
same per-IP rate limit; add `TTS_DAILY_CHAR_CAP` (default 200000) counted like GEMINI_DAILY_CAP;
past the cap or on any error answer 503 `{code:"tts_unavailable"}` so the front end falls back to
speechSynthesis. Look up the per-character price and put it in the README dependency table.
Tests with a faked TTS client. Contract change → update CONTRACT.md first and tell v-web.

P0-2 **"understood, thanks" must resume, not ask.** Today "understood, thanks" (and similar) is sent as
a question and comes back as an empty "General · NOT IN THIS TEXT · Answer" card (screenshot from
Ashritha: title "Answer", no body). Two fixes: (a) widen resume intents in every language — understood,
got it, thanks, ok thanks, theek hai, samajh gaya/gayi, chalo, aage, puriñjidhu/புரிஞ்சுது, ardham
ayyindi/అర్థమైంది, and combinations with "thanks/shukriya"; keep the rule that a real question
containing these words is still a question (test both); (b) never return an answer card with an
empty body: if the model returns no usable text, return the "Didn't catch that" path. Tests for both.

P0-3 **Term notes (clickable underlines).** v-web will make every underlined term clickable and open a
Gloss-style note for that term. Make sure `POST /api/explain` with an explicit `term` (the existing
choose path) returns the Gloss shape for the reader's persona: what it means, why it matters in this
sentence, the analogy from the persona's frame, English term kept, quoted sentence, general-knowledge
labels. If a term note can be served without a "question" text, document it in CONTRACT.md.

P1-1 **One non-finance sample** so "education" is believable: an NCERT-style English science lesson
(e.g. photosynthesis or how vaccines work), 3 sections, key points, hard terms, written by us. Add its
concepts to data/graph.json and persona knowledge to data/personas.json so tools/check_graph.py passes
(personas see different gaps). Keep it short.

P1-2 **"Wispr Flow sometimes gives no answer"** (Ashritha). Reproduce from logs and code: likely the text
lands while the box isn't focused, or the 1.5 s auto-send fires on partial text, or the request
fails silently. Fix what you find on the server side (e.g. a clear error code) and tell v-web the
client side.

## v-web (app) — owner of web/ except the landing files

P0-1 **Every underlined term is clickable** (click, tap, Enter) and opens a Gloss-style note for that
term (P0-3 above) in the reader's language and frame, with the same card as an answer. Asking out loud
still works; clicking is the quiet path. This is the main value-prop fix.
P0-2 **Notes can be revisited.** Every note in the Notes list opens its full card again (not just jumps
to the sentence). Clicking the pinned marker in the passage opens it too.
P0-3 **Read-aloud controls.** After an answer, speech must not take over: a visible Pause / Resume /
Stop on the speaking card, a "Read answers aloud" on/off setting (remember it), and speed (0.9×/1×/1.15×).
Use /api/tts audio when available (play through an <audio> element, sentence by sentence for the
passage), fall back to speechSynthesis on 503. Reading the passage aloud uses the same voice.
P0-4 **Shrink the "Stuck on something?" hint bubble** to a small inline chip that doesn't cover content;
dismissible; never more than once per section.
P0-5 **Asha's knowledge map in the app**: it pulls attention from reading. Move it out of the reading
view into a collapsible "Your map" panel (closed by default) or the home screen. Keep "Knew this / This
is new" on notes.
P0-6 **"Try your own text" is visible** on the home screen (Ashritha couldn't find it): a clear
"Paste your own text" card beside the samples.
P1-1 **Indic typography**: Schibsted Grotesk and Source Serif 4 have no Devanagari/Tamil/Telugu. Add Noto
Sans/Serif Devanagari, Tamil and Telugu (OFL, self-hosted woff2 subsets in brand/fonts, loaded only
via unicode-range) and +0.15 line-height for those scripts.
P1-2 **"Typed by Wispr Flow" tag** on the question box when text arrives from dictation in Wispr Flow
app mode (an insert not from typing keys). Small, honest: only when we can tell.
P1-3 **One-step first run**: language and "View as" reader picked together on one card, then straight
into the sample.
P1-4 Client side of v-core P1-2 (Wispr no-answer): focus guard, visible error state, retry.
Run ux-reviewer at 390/768/1440 light+dark before handing over.

## v-wispr (landing) — owner of web/landing*, web/landing/

P0 Rewrite the landing to the two-layer positioning. Use Ashritha's copy (briefs/round3-landing-copy.md)
with these changes from Sourabh: keep a **"Why Wispr Flow" section**, headline "Voice that understands
how India actually talks", four points (Hinglish as spoken; ask anywhere, even whispering; change your
mind mid-sentence; 100+ languages, Tamil one setting away — NOT Telugu) and the 120-term dictionary
download; plus the demo-credit moment (a "typed by Wispr Flow" tag on the question box in the hero card).
Nav: How it works · Privacy · Try with a sample lecture (GitHub moves to the footer). Footer exactly:
"Built for India Runs on Voice, a Scaler × Wispr Flow hackathon (Round 2, Inclusive education). Gloss
Voice is an independent project." Primary CTA "Try with a sample lecture".
P0 Halve section padding (48–64 px desktop, 32 px mobile), copy and screenshots side by side, 4–5
desktop scrolls total. Lead with "Ask out loud", not "Press Space" (shortcut as a desktop detail).
P0 Privacy line exactly as in the truth rules above.
P1 Interactive hero: language chips (Hindi / Hinglish / Tamil / Telugu / English) re-render the answer
card. Every language's text must be a REAL answer captured from the live app (v-core can run them),
stored as static JSON, labelled "Real answer from the app". If you can't capture one in time, drop that chip.
P1 Problem line above the demo: "You understand the idea in Hindi. The lecture is in English. One word
breaks the sentence." No unsourced stats. Move the "48 concepts · 3 readers" proof line low or cut it.
P2 Short looping demo with captions and a reduced-motion fallback.
Run ux-reviewer before handing over.

## v-docs
P0 README: rewrite the opening around the two layers and the pitch line; update screenshots after the
round-3 deploy; add the TTS dependency (cost, risk, fallback) and the non-finance sample; correct any
Telugu-in-Wispr claim; "Demo video" link once Sourabh sends it.

## integrator
Merge order: v-core → v-web → v-wispr → v-docs. Run every check (pytest, node tests, e2e, check_graph,
docker compose up) on each merge. Deploy at 21:30 with tools/deploy.sh (the readability guard is on),
live-check / and /app, then tell Sourabh it's ready to record.
