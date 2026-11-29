# Landing page copy (final text)

For v-wispr, who builds `web/landing.html`. Every section below is final text. Notes in *[brackets]*
are for the builder, not for the page.

**Truth rule.** Every claim matches what the app does today, or what Wispr's own docs say about
Wispr Flow (sources at the bottom). The persona lines ("View as", "Knew this" / "This is new",
"Analogy · <frame>") are checked against v-web's strings in `web/persona.js` and `web/panel.js`.
One Wispr feature is marked **DROP** because Wispr's pages don't support it.

---

## 1. Hero

**Headline**
Talk to your content,
in the language you think in.

**Lead** *[serif]*
Stuck on "repo rate" halfway through a lecture? Ask out loud, the way you'd ask a friend, and Gloss
explains that exact sentence in your language, without taking you off the page.

**Buttons**
- Primary: **Try it now** *[→ /app]*
- Secondary: **How it works** *[→ #how]*

**Language chips**
Hindi · Hinglish · Tamil · Telugu · English

---

## 2. See it in action

*[Captions for real Playwright captures of /app, one per screenshot. Suggested shots: the v-web
captures 16 (Wispr Flow app ready), 03 (answer), 04 (choices), 05/06 (recheck), plus a notes-panel
shot.]*

- **Ask the moment you're lost.** Press Space and Gloss pauses the reading and opens the question
  box. Hold your Wispr Flow key and ask: "ruko, ye repo rate kya hai?"
- **An answer about this sentence, not the internet.** What it means, why it matters here, and one
  familiar example, with the English term kept beside your language and the sentence quoted.
- **Not sure which term you meant? Gloss asks.** When "this" could mean two things, you get two or
  three choices to tap instead of a guess.
- **Your notes stay where you got stuck.** Every answer pins a note to its sentence. Tap it to jump
  back.
- **Say what you understood.** At the end of a section, tell Gloss in your own words. It tells you
  what you got and what the text also says.

---

## 3. How it works *[id="how"]*

**1. Pick something to read.**
Choose a sample lecture or article, or paste your own text, and tell Gloss the language you think
in.

**2. Ask out loud.**
Press Space, hold your Wispr Flow key and ask in Hindi, Hinglish, Tamil or English. Your words land in
the question box and send themselves. Reading Telugu? Switch to browser voice, or type.

**3. Hear it, then keep going.**
A short spoken answer in your language, with the text on screen too. Say "theek hai" or "got it" and
the reading carries on from where you stopped.

---

## 3b. What happens when you ask *[6-step flow]*

**1. You ask aloud.**
Press Space, hold your Wispr Flow key and speak. Wispr Flow types your words into the question box,
and Gloss sends them 1.5 seconds after the text stops changing.

**2. Gloss finds "this".**
It looks at the sentence you're on and the two before it. A term you name wins; "this" or "ye"
means the latest hard word there. If two terms are equally likely, you get choices instead of a
guess.

**3. Your map shapes it.**
The answer comes in the language you chose, the example becomes an analogy from your world
(cricket, software, running a household), and it can lean on concepts your map says you already
know.

**4. Gemini writes the answer.**
Three short parts: what it means, why it matters here, and the analogy. The English term stays
beside your language, and the whole answer is written to be heard in under 20 seconds.

**5. Kept honest.**
The answer quotes the sentence it's about. Gloss gives Gemini its own definition from the map and
asks the meaning to agree with it, and any part that isn't from the text is labelled general
knowledge, part by part.

**6. It remembers.**
A note is pinned at that sentence. Tap "Knew this" or "This is new" and your map updates, and the
marks in the passage change straight away.

*[Checked against the code: 1 web/speech/autosend.js (AUTO_SEND_MS = 1500); 2 web/session.js
contextFor (current + 2 before) and app/anchor.py (named term wins, "this" = most recent hard term,
several in one sentence = choices); 3 app/prompts.py language rule, PERSONA_RULE (<reader_world>
analogy, <reader_knows> as background) and app/explain.py with_persona; 4 app/prompts.py (meaning,
why_here, example, english_term, word cap "spoken in under 20 seconds"); 5 quoted_sentence,
REFERENCE_RULE with the concept's definition from data/graph.json (app/explain.py
reference_definition), general_knowledge_parts shown per part in web/panel.js; 6 the map moves only
on Knew this / This is new (web/app.js onMark); asking alone pins a note and doesn't move the map.]*

---

## 4. Only what you'd miss

**Map caption** *[verbatim]*: Gloss keeps a map of what you know. It marks only your gaps, and
explains them through your world.

*[True with a persona selected, which is the app's default (Asha): only the persona's gaps are
underlined (web/knowledge.js isGap), and the example is an analogy from the persona's frame. With
no persona, every hard term is marked.]*

Gloss doesn't underline every hard word. It marks the ones you're likely to miss, so the same
passage looks different for different readers.

Try it with three sample readers:
- **Asha · commerce student.** Knows inflation and the RBI's committee from class, but the repo
  rate and how it reaches a loan are new. Examples come as cricket analogies.
- **Ravi · software engineer.** Knows funds, home loans, EMIs and the repo rate itself, but not how
  the RBI sets it or how a change reaches his loan. Examples come from software.
- **Meena · first-time investor.** Knows deposits and EMIs from running a household; funds, home
  loans and policy rates are new. Examples come from home.

In our English repo-rate lecture, Asha sees 5 marked terms, Ravi 4 and Meena 8. Mark a note "Knew this" or "This is new", and the marks update straight away.

---

## 5. Built on Wispr Flow

Gloss uses the Wispr Flow app for voice. It types what you say into Gloss's question box, so you
speak the way you think.

- **Hindi and Hinglish.** Choose Hinglish in Wispr Flow and it writes Hindi in Latin letters and
  formats English normally, so "ruko, repo rate kya hai?" comes out the way you said it. Tamil and
  100+ other languages are a click away in Wispr Flow's language list.
- **Speak softly.** Wispr says Flow "can handle speech as quiet as a whisper": useful in a hostel
  room or a library. *[Wispr has no named "whisper mode"; keep this wording.]*
- **Change your mind mid-sentence.** Say "actually" or "scratch that" and Wispr Flow's Backtrack
  keeps only what you meant: "the repo rate is 6, actually 5.5" comes out as "the repo rate is 5.5".
- **A dictionary pack for finance words.** We made a list of 120 finance terms from Gloss's concept
  map: repo rate, CRR, expense ratio, SIP and more. Download it, then in Wispr Flow open
  **Dictionary**, click **Import** and choose `gloss-voice-wispr-dictionary.csv`, or add words one at
  a time with **Add new**. *[Download link: /wispr-dictionary.csv; it saves as
  gloss-voice-wispr-dictionary.csv.]*

---

## 6. Check what you understood

At the end of each section, Gloss asks: "Want to tell me what you understood?" Say it in your own
words. Gloss replies with what you got and what the text also says, quoting the passage. No score,
no right or wrong, and you can always skip.

---

## 7. Trust

- **The original never changes.** Gloss explains beside the text; it never rewrites what you're
  reading.
- **No audio stored.** Gloss never records your voice. Only the words of your question reach our
  server.
- **General knowledge is labelled.** If part of an answer isn't in the text, Gloss says so.

---

## 8. Final call to action

**Next time you're lost, ask.**
Button: **Try it now** *[→ /app]*

---

## 9. Footer

Gloss Voice · built for Wispr's Build for Bharat hackathon (Inclusive education) · Voice by the
Wispr Flow app, answers by Gemini · Source code on GitHub *[link]*
Gloss Voice is an independent project and isn't made by Wispr.

---

## For the builder

- **Dictionary pack:** `data/wispr-dictionary.csv` (and the same list as `data/wispr-dictionary.txt`,
  one term per line). It's generated from `data/graph.json` labels and aliases, leaving out everyday
  words, entries with commas and anything over Wispr's 60-character limit. Wispr's import takes a
  .csv with one word per column, up to 1,000 entries per file. The app serves it at
  `/wispr-dictionary.csv`, and the browser saves it as `gloss-voice-wispr-dictionary.csv`.
- **Wispr name in text only**, no Wispr logo (CONTRACT.md).
- **DROP:** don't add a "whisper mode" toggle or name: Wispr's docs describe soft speech, not a mode.

## Sources (Wispr's own pages, read 29 Nov 2026)

- Hinglish: "Writes Hindi in Latin letters and formats English normally."; Tamil must be selected;
  "Flow dictates in 100+ languages." —
  https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages
- Soft speech: "Flow keeps up with fast talkers and can handle speech as quiet as a whisper." —
  https://wisprflow.ai (FAQ); "Flow works with soft speech" —
  https://docs.wisprflow.ai/articles/9192039587-using-wispr-flow-discreetly-microphone-guide
- Backtrack: "Backtrack lets you correct yourself mid-sentence without stopping."; triggers include
  "actually," "scratch that," or "never mind"; example "Let's do coffee at 2 actually 3." → "Let's do
  coffee at 3." — https://docs.wisprflow.ai/articles/5373093536-how-do-i-use-smart-formatting-and-backtrack
- Dictionary: "Select Dictionary in the left sidebar", "Select Add new", "Enter your word or phrase.",
  "Select Add word" — https://docs.wisprflow.ai/articles/4052411709-teach-flow-your-words-with-the-dictionary
- Dictionary import: "Click Import in the top-right corner, next to Add new."; .csv, up to 3 MB,
  1,000 entries per import; "Input stops at 60 characters per word" —
  https://docs.wisprflow.ai/articles/8955301725-how-do-i-bulk-import-for-dictionary-and-snippets

## App claims checked against the code and README

- Space or the mic button pauses reading and focuses the question box; text sends itself after
  1.5 s: README "Set up Wispr Flow", CONTRACT.md speech modes, `web/speech/autosend.js`.
- Three-part answer, English term kept, quoted sentence, general-knowledge label, choices when
  ambiguous, notes pinned at the sentence, "theek hai" resumes, recheck with no score, skip: BRIEF.md
  core flow and v-web's report (`docs/streams/v-web.md`).
- Telugu: browser voice (te-IN) or typing, because Wispr's language guide doesn't list Telugu.
- Persona examples as analogies from their world: `app/prompts.py` (`reader_world`). Gap counts:
  `python3 tools/check_graph.py`.
- No audio stored; only recognised text reaches the server: README "Privacy".
