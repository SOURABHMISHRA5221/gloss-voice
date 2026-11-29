# Brief: README v2 (owner: v-docs; review: reviewer agent)

Goal: make README.md look professional on GitHub, with images, a "How we tested it" section and
flow diagrams, and name the hackathon exactly as the organisers do. Due: 29 Nov, 5 pm IST.
Touch only README.md and docs/images/ (new). No code changes.

## 1. Name the hackathon correctly (from https://hackos.scaler.com/wispr/, checked 29 Nov)
- Official name: **India Runs on Voice**, "a Scaler × Wispr Flow hackathon". Use the × sign.
- Organisers: **Scaler** and **Wispr Flow** (not "Wispr's hackathon", not "Wispr Flow hackathon").
- Tagline on their page: "India has a billion voices. Build for them." Hashtag in their footer: #BuildforBharat.
- We are in **Round 2: The build**. Our theme: **Inclusive education** (their tracks include Education).
- Replace every "Wispr's Build for Bharat hackathon" in README.md with this naming. Keep the
  independence line: "Gloss Voice is an independent project and isn't made by Scaler or Wispr Flow."
- No Scaler or Wispr Flow logos or logo files (trademarks). Text and shields.io badges only.

## 2. Header (top of README)
- Centered block: brand/margo-hero-happy.svg (or margo-idle.svg) at ~96px, the title "Gloss Voice",
  one-line pitch, then the line "Built for **India Runs on Voice** · a Scaler × Wispr Flow hackathon · Round 2 · Inclusive education".
- Badges (shields.io, static): "Scaler × Wispr Flow | India Runs on Voice", "Voice | Wispr Flow",
  "Answers | Gemini", "Run | docker compose up", "Languages | हिन्दी · Hinglish · தமிழ் · తెలుగు · English", "Tests | 167 + 62 + 79 passing".
- Links row: Live demo · Demo video (placeholder `VIDEO_URL`, Sourabh fills it) · Deck · Quick start.
- Hero image: web/landing/app-laptop.jpg (a real capture of the app with a real Gemini answer).

## 3. Images (docs/images/, PNG, under 400 KB each, light theme, 1440 wide at 1x)
Take with Playwright against `docker compose up` on :8000 with NO key. Never use ?mock=1: mock
screens say "mock". No Gemini answer is needed for these:
1. landing-hero.png: "/" top of page.
2. knowledge-map.png: the "Your knowledge map" section on "/" (element screenshot).
3. personas.png: /app, English lecture "how the repo rate reaches your EMI", the same paragraph as
   Asha, Ravi and Meena, stitched side by side (or three crops), so the different marks show.
4. Reuse web/landing/app-phone.jpg for a phone shot (real capture).
Every image gets alt text and a one-line caption.

## 4. Flow diagrams (Mermaid, GitHub renders it)
- `flowchart LR`, architecture: Learner → Wispr Flow desktop app (hold key, speak Hinglish/Tamil/…)
  → types into question box → Gloss front end (plain HTML/JS) → after 1.5 s POST /api/explain
  (question + current sentence + 2 before + section hard terms + persona) → FastAPI → Gemini
  (gemini-3.5-flash-lite) → answer card + speechSynthesis + note pinned at the line; localStorage
  holds notes, Knew this/This is new; data/graph.json + personas.json decide which terms are marked.
  Dashed path: "Voice: browser" (Chrome Web Speech) as the fallback; dotted, labelled "built, not
  live": Wispr Flow API (server token → client WebSocket).
- `sequenceDiagram` of one question: Reader presses Space → reading pauses → holds Wispr key →
  "ruko, ye kya hai?" → text lands → auto-send → server resolves "ye" from the last sentences (or
  offers 2–3 choices) → Gemini → answer spoken + pinned → "theek hai" → reading resumes.
Check every arrow against app/ and web/ code before writing it. Nothing in a diagram that the code doesn't do.

## 5. "How we tested it" section (numbers measured 29 Nov on a fresh clone of the GitHub repo, commit 23eb479, no keys)
- API tests (pytest, Gemini and Wispr faked): **167 passed** in about 2 s. Say what they cover by
  file: tests/test_api.py, test_explain.py, test_recheck.py, test_anchor.py, test_graph.py,
  test_limits.py, test_telugu.py, test_wispr.py, test_pages.py, test_brand.py, test_downloads.py
  (read each file and write one honest line per area).
- Front-end logic (node --test): **62 passed** (tests/js 48, tests/web 14): auto-send after 1.5 s,
  Wispr protocol, audio worklet, reader logic.
- Browser end-to-end (Playwright, headless Chromium): busy/rate-limit 10, personas 29, push-to-talk 8,
  Telugu 7, theme 9, Wispr Flow app mode 16 checks, all passing. tests/web/e2e_landing_map.py needs
  the server on :8000; run it and report its number yourself.
- Knowledge-graph check: `python tools/check_graph.py` OK: 48 concepts in 5 domains, 55 hard terms
  across 5 samples, every sample's three personas see different gaps (table from its output).
- Limits checked: the 21st request in a minute gets 429; the daily cap returns 503 with a friendly message.
- Live Gemini checks: Hindi, English, Tamil and Telugu answers and rechecks, about 1–2 s each.
- Review loop: an independent reviewer agent until SHIP; a UX-review agent at 390/768/1440 px,
  light and dark (round 1 FIX, round 2 PASS on 84 screenshots; contrast failures 246 → 0, small tap
  targets 70 → 0). Take these from docs/STATUS.md, don't round them.
- Manual: the voice checklist with the real Wispr Flow app (keep the existing checklist, move it
  under this section, collapsed in <details>).
- Commands block to reproduce all of it.

## 6. Layout and polish
Order: header → The problem (3 lines) → What it does (numbered, keep it short; image) → Personas
and the knowledge map (images) → How it works (diagrams) → Quick start (docker compose up, then
keys) → Set up Wispr Flow → How we tested it → Dependencies, cost and risk (table) → Privacy →
Troubleshooting (<details>) → Team (Sourabh Mishra, Ashritha Akula) → Credits and licence.
Use a short table of contents. Put long sections (troubleshooting, manual checklist, env table) in
<details>. No emojis in headings. Plain words, no hype.

## 7. Facts to fix while you're in there
- The dependency table says Pro is $15/month, $12 annual. Wispr's India page lists ₹400/month, or
  ₹320/month billed annually, students 50% off, UPI. Verify on https://wisprflow.ai/india and
  https://wisprflow.ai/pricing and cite both.
- Keep every claim already sourced. Don't add claims you can't point to in code or a source.

## Done when
README renders on GitHub (check Mermaid with `mmdc` or GitHub preview), images load from relative
paths, the secret grep is clean, reviewer says SHIP. Commit README.md and docs/images/ by path;
Sourabh pushes.
