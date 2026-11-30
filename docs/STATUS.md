# Status

Deadline: working build, README, demo script and deck text ready by **29 Nov, 4 pm IST**.

## Where things stand
All four streams (v-core, v-web, v-wispr, v-docs; see `CONTRACT.md` and `briefs/`) are merged on
`main`, and the reviewer returned **SHIP** (29 Nov). The re-review verified every earlier FIX item,
including in headless Chrome; Space keeps native behaviour on reader buttons in app mode.

Done: history rewritten (full-history scan clean), deployed to Cloud Run and checked live (see
Deployments). Nothing is pushed; Sourabh pushes.

## Brand restyle (Sourabh, 29 Nov; visual pass only)
- brand/ committed (a9702f3): BRAND.md, mascot, OFL fonts; served at /brand/ (CONTRACT.md).
- v-web restyles web/ to BRAND.md on a fresh branch from the rewritten main; v-core serves /brand/.
- ux-reviewer agent (.claude/agents/ux-reviewer.md): 390/768/1440, light and dark, every state;
  contrast, focus, targets, overflow, brand match; runs until no P0/P1. A baseline run on the old
  look captures the "before" screenshots. Then redeploy and send before/after.
- v-core /brand/ route merged (b3117f0); v-web brand pass merged (27ed544).
- ux review round 1 (27ed544): FIX, four P1s for v-web (focus hidden under the dock, focus under
  the answer sheet below 960px, a decorative teal underline, a clipped ask placeholder). Versus the
  old look: text contrast failures 246 → 0, control edges 150 → 0, small targets 70 → 0.
- ux review round 2 (af90083): PASS, no P0/P1 (84 screenshots, focus, sheet, accent and placeholder
  fixes measured). Two P2s left: focus goes to the page body after Continue; on phones the answer
  actions start below the sheet's fold (they scroll into view on focus).
- New sample: en-lecture-repo-emi (English lecture, repo rate and your EMI; worked numbers checked).

## Personas and knowledge graph (Sourabh, 12:40; target live by 3 pm)
- Contract 58d28e1. v-docs: data/graph.json (~40 concepts covering all 55 sample hard terms) and
  data/personas.json (Asha hi/cricket, Ravi te/software, Meena ta/household), due 1:30. v-core: persona
  and graph API, persona frame in explain, due 2:00. v-web: "View as", gap-only marks, Gloss note card,
  Knew this / This is new, <name>'s map, due 2:20. Then reviewer SHIP and deploy.
- brand/reference/ screenshots stay local (git-ignored): they contain third-party content.

- Merged: v-core API (dfb02cc) and v-docs data (20740ad): 48 concepts in 5 domains; personas Asha
  (hi, cricket), Ravi (te, software), Meena (ta, running a household). Lecture gaps: Asha 4, Ravi 5,
  Meena 7, all different. pytest 157 incl. real-data tests.
- v-web persona UI merged (d2952dc): View as, gap-only marks, Gloss note card with Margo moods, Knew
  this / This is new per persona, <name>'s map, persona hints. ux review running on /app.
- Data fix in progress (v-docs): hi-finance-repo (Ravi = Meena) and ta-savings-interest (Asha = Ravi)
  had identical gap sets; every sample's three sets must differ. v-core tightens the real-data test.
- Fixed and merged: every sample's three gap sets differ (min 2 terms); landing captures from the real
  app; explain grounded in the graph's checked definition (faa8ab6). pytest 167, node 62.
- Final review (faa8ab6): FIX, text only. Landing recheck example misquotes the sample; Ravi's
  description contradicts his data (fix the wording, keep the data); README and demo script still
  say the app is at "/" (it's /app); demo script predates personas. Optional: persona prompt wording.
- Persona ux review (d2952dc): FIX, one P1 for v-web (arrow keys on View as drop focus) plus
  P2 polish. Everything else passed. Fixes due 1:45, then a quick re-check, deploy, live check.
- All fixes merged (7bd80a5). Focused re-review: SHIP (13:3x). pytest 167, node 62, graph check OK,
  e2e personas 29 in headless Chrome, secret scans clean. Deployed and checked live (below).

## Landing review fixes (Sourabh, ~13:40; target 3 pm)
- v-docs: "repo rate" becomes a gap for Asha (the video's story), gap sets kept distinct, numbers and
  demo script updated. v-wispr: hero feature rows with Margo and a true proof line, continuous headline
  underline, fill the empty columns in How it works and Trust, View as on one row. Then ux review, deploy.
- Plus: "Your knowledge map" (v-web, live SVG from /api/graph) and "What happens when you ask" (6
  steps, copy checked against the code). All merged (f06d9ba). Landing ux review: PASS, no P0/P1;
  P2 polish left (orphaned mark dot, focus after Knew this on the map, label wrap at 1024).

## Landing page (Sourabh, 12:44; with everything else by 3 pm)
- "/" becomes the landing (web/landing.*), the app moves to "/app" (contract 1e5d689). v-wispr builds
  the landing (v-web is on the persona UI), v-docs writes docs/landing-copy.md with Wispr claims cited
  and a real dictionary pack (data/wispr-dictionary.txt), v-core adds the routes. Screenshots are real
  /app captures. The ux-reviewer runs on the landing too.
- Merged: landing copy with cited Wispr claims and the 120-term dictionary pack (served at
  /wispr-dictionary.csv), and landing v1 (1748d28). Landing ux review: FIX, two P1s for v-wispr (teal
  used as decoration in two lists; captures show mock labels, recapture from real samples after the
  persona UI merges). Everything else passed, including every claim against the copy's sources.

## README v2 and hackathon name (29 Nov, afternoon)
- The hackathon is **India Runs on Voice**, a Scaler × Wispr Flow hackathon (Round 2, Inclusive
  education). README v2 (v-docs, reviewer SHIP; brief in briefs/readme.md) merged at 7d893f7 with
  images, Mermaid diagrams and "How we tested it". The landing footer uses the same name (6e10cf6);
  it goes live with the next deploy (the live footer still has the old name).

## What works (on main, checked by the integrator)
- No keys, clean `git archive` checkout: `docker compose up --build` starts; `/` serves the home
  screen; `/api/health` gives gemini:false and wispr:false; explain, recheck and the Wispr token route
  return 503 `{"error":"Key not set: <NAME>","code":"key_not_set"}`.
- Five samples: Hindi (repo rate), English lecture (repo rate and your EMI), English news (mutual
  funds), Tamil and Telugu (savings and interest).
- Tests: pytest 119 in the image; `node --test tests/js/*.test.mjs tests/web/*.test.mjs` 62;
  e2e in headless Chrome: Wispr app mode 41, push-to-talk 8, busy 10, Telugu 7.
- Limits: the server listens on `$PORT` (default 8000); 20 requests/min per IP on explain and recheck
  (checked: the 21st gets 429); daily Gemini cap `GEMINI_DAILY_CAP` (default 2000, then 503 daily_cap).
  Both show a friendly busy message.
- Live Gemini checks by v-core and v-web: Hindi, English, Tamil and Telugu answers and rechecks,
  about 1–2 s each.
- Not checked by the integrator: the page in a real browser, a real mic and voices, and the Wispr
  Flow desktop app. The README voice checklist covers these.

## Decisions
- **Voice:** the Wispr Flow desktop app is the primary voice input ("Voice: Wispr Flow app"): it
  dictates into the question and recheck boxes, which send themselves 1.5 s after the text stops
  changing. "Voice: browser" (Chrome speech recognition) is a toggle. The Wispr API engine is built
  and tested against the documented protocol, waiting on API access; it appears only when
  `WISPR_API_KEY` is set.
- **Telugu** (te / te-IN) is supported everywhere. Wispr Flow's docs don't list Telugu, so Telugu
  readers use "Voice: browser" or type. The explanation row is relative (My language / English /
  A mix), so it has no separate Telugu chip.
- **Model:** `gemini-3.5-flash-lite` by default (fast; the larger Flash models were overloaded in
  testing).
- **Secrets:** placeholder lines in `.env.example` are the only allowed secret-pattern matches.

## Public-repo prep (after SHIP, no push)
- Rewrite author and committer on every commit to the GitHub noreply address, keeping the original
  dates (already set as this repo's `user.email`), and scrub old file contents: personal details,
  other project names, home paths, and secret-pattern lines outside `.env.example`. A dry run on a
  clone gave zero matches on every term and identical dates and current files.
- Then delete the old local stream branches and the backup ref, so a push of everything can't carry
  the old history.

## Cloud Run deploy (after the rewrite)
- `tools/deploy.sh` is the only gcloud path: one project, its own gcloud config; it refuses a dirty
  tree or a `.gcloudignore` that doesn't exclude `.env` and the worktrees.
- After deploying: check `/api/health`, the home page and one Hindi explain on the live URL.
- The caps are in memory per instance. With up to 2 instances the real ceiling can be twice the cap,
  and scaling to zero resets the count, so a budget alert or a Gemini quota is the hard stop.

## Risks before recording
- The Wispr Flow app must be installed and signed in on the recording machine, with its recording
  indicator visible in the video.
- If Wispr Flow ever pastes one question in two bursts more than 1.5 s apart, the first half sends
  alone (fix: `delayMs` on the autosend call). Check it in rehearsal.
- The Wispr token route has no Origin check; acceptable for a prototype (see docs/wispr.md).

## Cost so far
- A few cents of Gemini calls, all from v-core's and v-web's live tests.

## Deployments
- 29 Nov 02:25 IST, commit 85aceac: https://gloss-voice-1039654112969.asia-south1.run.app (also reachable at
  https://gloss-voice-ken6podolq-el.a.run.app). Live check: health ok with gemini:true, home page,
  4 samples, security headers, and one Hindi explain ("ruko, repo rate kya hai?") answered in Hindi
  with the English term, a why-here line and an everyday example.
- 29 Nov 12:33 IST, commit e7cadbf: https://gloss-voice-1039654112969.asia-south1.run.app
  Brand restyle and the English lecture sample. Live check: health ok (gemini:true), 5 samples with
  the lecture first, mascot and Gloss fonts loaded, white paper, no old navy or mustard styles.
- 29 Nov 13:34 IST, commit 0cfd1f5: https://gloss-voice-1039654112969.asia-south1.run.app
  Personas, knowledge graph and landing. Live check: "/" landing, "/app" app, 3 personas, 5 samples,
  lecture gaps Asha 4 / Ravi 4 / Meena 8 (all different), dictionary CSV downloads, raw data/ 404, and a
  real explain as Asha ("floating rate") answered in Hindi with a cricket analogy in 1.9 s.
- 29 Nov 14:10 IST, commit 7a448f6: https://gloss-voice-1039654112969.asia-south1.run.app
  Landing review fixes, knowledge map and flow. Live: map, flow, feature rows, proof line; Asha's
  lecture gaps include repo rate.
- 29 Nov 14:13 IST, commit 2df3c57: https://gloss-voice-1039654112969.asia-south1.run.app
  Landing polish (mark dot nowrap, phone headline spacing, proof link, map focus after Knew this).
- 29 Nov 14:21 IST, commit 23eb479: https://gloss-voice-1039654112969.asia-south1.run.app
  Landing footer links the GitHub repo.
- 29 Nov 15:02 IST, commit 2d2751d: https://gloss-voice-1039654112969.asia-south1.run.app
  BROKEN landing: "/" and "/landing.html" gave 502 (also since the 14:21 deploy). Cause:
  web/landing.html was saved with mode 600, so the non-root container user couldn't read it (the
  server sent Content-Length 24574 and no body). Git doesn't track the mode, so the clean-tree check
  missed it. Fixed: files chmod a+r; deploy.sh now refuses unreadable app/web/brand/data/samples files.
- 29 Nov 15:11 IST, commit be06fbb: https://gloss-voice-1039654112969.asia-south1.run.app
  Landing fixed: "/" and "/landing.html" 200 with all 24574 bytes on both addresses; footer names
  India Runs on Voice, a Scaler × Wispr Flow hackathon.
- 30 Nov 20:06 IST, commit 7126170: https://gloss-voice-ken6podolq-el.a.run.app
- 30 Nov 20:10 IST, commit de48b61: https://gloss-voice-ken6podolq-el.a.run.app
- 30 Nov 20:15 IST, commit 735c6f0: https://gloss-voice-ken6podolq-el.a.run.app
  Round 3 recording build. Live check: landing + map, /app, term note as Asha (Hindi, cricket analogy, 1.9 s),
  "understood, thanks" resumes, natural voice hi-IN/en-IN Chirp 3 HD for notes and read-aloud, What's next 4 picks,
  Learn more 3, no console errors. Known: YouTube picks can be off-language (fix ce53f87 deploys after recording).
- 30 Nov 20:47 IST, commit f995aff: https://gloss-voice-ken6podolq-el.a.run.app
  Video-language fix. Live: learn-more repo rate en/ta and next (en lecture, ta savings) show 0 off-language videos.
- 30 Nov 21:19 IST, commit 83d032e: https://gloss-voice-ken6podolq-el.a.run.app
  FINAL round 3 build; site frozen after it. Live: hero loop plays (1440; 390 once in view), pause holds the full note,
  reduced motion is a still; /app term note, resume, Chirp 3 HD voice, What's next from cache, 0 off-language videos.
  Prewarm 21:22: YouTube 20, Tavily 57 searches.
