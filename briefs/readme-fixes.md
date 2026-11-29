# Brief: README polish after the GitHub render (owner: v-docs; review: reviewer agent)

Checked on github.com on 29 Nov, 15:10. Touch only README.md (and docs/images/ if you re-crop).
Start from main (README v2 is merged there).

1. **Phone shot is too big.** web/landing/app-phone.jpg renders tall and alone on the left with
   empty space beside it. Put it next to the landing hero in one row: an HTML table with no
   borders, landing-hero.png ~620px wide on the left and app-phone.jpg ~220px wide on the right,
   one shared caption under the row. On GitHub's narrow layout it should still read well.
2. **Architecture diagram is unreadable.** `flowchart LR` is so wide that GitHub shrinks it to
   tiny text. Redraw as `flowchart TB` (top to bottom), labels of 2–5 words on arrows, longer
   detail moved to the prose under the diagram. Group with `subgraph`: "Your computer" (learner,
   Wispr Flow app, Chrome), "Gloss server" (FastAPI, graph + personas), "Google" (Gemini). Keep
   every arrow true to the code, and keep the dotted "built, not live" Wispr API path.
   Check the sequence diagram's width too; shorten message text if GitHub shrinks it.
3. **Languages badge** renders letter-spaced ("H i n g l i s h") because of the mixed scripts.
   Use Latin names in the badge: Hindi · Hinglish · Tamil · Telugu · English. The native-script
   names can stay in the prose.
4. **Demo video link** is `VIDEO_URL`, which goes nowhere. Until Sourabh sends the YouTube link,
   remove the link and write "Demo video: coming soon" as plain text (no link).

Verify on GitHub's renderer before committing: push is Sourabh's, so check with
`gh markdown`-equivalent or render the Mermaid with `mmdc` at 900px width and look at the PNG;
labels must be readable at that width. Reviewer agent until SHIP, commit README.md by path,
then tell Sourabh. No changes to web/, app/ or the Dockerfile (the integrator owns those today).
