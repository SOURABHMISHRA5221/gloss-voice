# Demo video: shot list and script (target 2:53, hard limit 3:00)

One continuous story: a Hindi-speaking student gets stuck on "repo rate", asks out loud over a noisy
room, understands, sees how Gloss marks different terms for a different reader, carries on, checks
themselves, and then a Tamil speaker does the same. Voice input
is the **Wispr Flow desktop app** typing into Gloss. **The Wispr Flow recording indicator (the Flow
bar) must be visible on screen every time someone speaks.** Every voice moment is **live and
unedited**: no faked answers, no retyped transcripts. Jump cuts only to skip the wait while a passage
is being read aloud, and each one is marked with a small "⏩" on screen.

## Before recording

- Chrome, desktop, window at 1440 × 900, zoom 125% so text reads on YouTube. Close other tabs.
- `GEMINI_API_KEY` set (no Wispr API key needed), `docker compose up --build`, open
  **http://localhost:8000/app** (or `<live URL>/app`). `/` is the landing page; the app is `/app`.
  Hard refresh.
- The header must say **"Voice: Wispr Flow app"**.
- **View as** starts on **Asha · commerce student** (thinks in Hindi, cricket analogies). Picking a
  persona on the home screen also sets "I think in" to that persona's language; switching in the
  reader only changes the marks.
- Wispr Flow running and signed in. Set its language to **Hinglish** for the Hindi part (Settings →
  General → Languages, or the language picker in the Flow bar). Switch it to **Tamil** before the
  Tamil part: Wispr detects one language per dictation and can't detect Tamil from speech on its own.
- **Record the whole screen, not just the Chrome window**, or the Flow bar won't be in the video.
  Check where the Flow bar appears on your screen and keep it inside the recorded area.
- Know your Wispr Flow key: **Fn** on a Mac (Ctrl + Opt without an Fn key), **Ctrl + Win** on
  Windows. It's hold-to-talk: hold while speaking, let go when done.
- Turn on the macOS keystroke overlay or a key-display app (KeyCastr or similar) so viewers see
  "Space" and "Fn" being pressed. Optional but it makes the flow obvious.
- Clear localStorage (DevTools > Application) so the Notes panel starts empty.
- A ceiling fan or a TV on low in the background for the noise shot. A phone on the table playing
  street noise also works. Keep it audible on the recording but not louder than your voice.
- Record screen + system audio + mic (QuickTime or OBS). Face cam optional, bottom-right corner,
  not covering the Flow bar.
- Do one full dry run. Gemini calls cost a fraction of a cent each. In the dry run, check the Tamil
  question: see whether Wispr writes "compound interest" in Latin letters or Tamil script, and
  whether Gloss answers about the right term.

## Shot list

| Time | Shot (screen) | Voice-over / what's said live |
|---|---|---|
| **0:00–0:15** | **Problem.** Black screen, then a phone playing a Hindi finance lecture: the line "RBI ne repo rate badha diya" with a confused face (or just the captions). Text on screen: *"880 million Indians are online. Almost all of them use an Indian language. Most explanations aren't written for them."* | VO: "Ever nodded along to a lecture because you didn't want to stop and search? 'Repo rate', 'expense ratio'... the search answers are in someone else's language, written for someone else. So most people just give up." |
| **0:15–0:30** | **Home screen (/app).** View as: **Asha · commerce student** (so "I think in" is Hindi). Pick *"Repo rate और महंगाई"*, "Explain in: Hindi". Zoom into the header: **Voice: Wispr Flow app**. Brief cut to the Wispr Flow app with **Hinglish** selected. | VO: "This is Gloss Voice. I'm Asha, a commerce student. Pick something to learn from, in the language you think in. The voice is Wispr Flow, so I can talk the way I actually talk, Hindi and English in one breath." |
| **0:30–0:38** | **Read aloud.** Press Read aloud. Sentences highlight one by one through section 2. ⏩ jump cut to sentence s2-2 ("…उसे repo rate कहते हैं।"). | (Let the app's voice play for 3–4 seconds, then VO:) "It reads along and always knows which sentence I'm on." |
| **0:38–1:05** | **Live Hindi question, with noise, through Wispr Flow.** Fan/TV audible. Press **Space**: reading pauses instantly and the box shows "Hold your Wispr Flow key and ask in any language". **Hold Fn**: the Flow bar shows it's recording. Speak. Let go: the words land in the box. About 1.5 s later it sends itself, with no click. The note card fills in: "What it means", **"In your world"** with the **"Analogy · cricket"** pill, "What the speaker is saying", and the sentence under "From the text"; the answer is spoken in Hinglish. Repo rate is a gap for Asha, so it's underlined in the passage and the card opens with "New to you, so this note starts from zero". | Live, holding the key: **"Ruko, ye repo rate kya hai?"** Then let the full answer play, unedited. (Expect something like "repo rate, yaani woh rate jis par RBI banks ko short-term loan deta hai…" with a **cricket analogy**, e.g. an auction base price, not a home-loan example.) |
| **1:05–1:12** | **Note pinned.** Point the cursor at the Notes panel: a new note "repo rate" pinned at s2-2. Scroll the passage away, tap the note, it jumps back to the sentence. | VO: "It pins a note right at that sentence, so I can come back to it later." |
| **1:12–1:22** | **View as.** Still on the same passage, switch **View as** from Asha to **Ravi · software engineer**. The marks change on screen: Asha has 8 marked terms here (repo rate, policy rate, reverse repo rate, inflation targeting, repurchase agreement, SDF, Standing Deposit Facility, monetary policy transmission); for Ravi it's 13. "repo rate" loses its underline (his home loan follows it), while CPI, MPC, CRR and SLR light up. Switch back to Asha. | VO: "Gloss only marks what you're likely to miss. Asha knows CPI and the RBI's committee from class; Ravi knows the repo rate from his home loan. Same page, different marks." |
| **1:22–1:32** | **Resume by voice.** Space, hold Fn (Flow bar visible), speak, let go. The text lands, sends itself, and reading continues from where it stopped. | Live: **"Theek hai, aage chalo."** |
| **1:32–2:05** | **Spoken recheck through Wispr Flow.** ⏩ jump cut to the end of section 2. The app asks "Want to tell me what you understood?" The recheck box is ready. Hold Fn (Flow bar visible) and answer in Hinglish for about 10 seconds. Let go: Wispr Flow types the whole answer, cleanly punctuated, and it sends itself. The reply shows "You got…" and "The text also says…" with a quote, and is spoken. Point at: no score, no right or wrong. | Live, something like: **"Repo rate woh rate hai jis par RBI banks ko paisa udhaar deta hai, aur MPC usko decide karti hai."** VO over the reply: "This is the longest thing I say, and Wispr Flow gets it down word for word, Hindi and English mixed. Then Gloss tells me what I got, and what I missed, straight from the text. No marks." |
| **2:05–2:35** | **Tamil question, as Meena.** Back to home. View as **Meena · first-time investor** ("I think in" switches to Tamil). Pick *"சேமிப்பும் வட்டியும்"*, "Explain in: Tamil". "compound interest" is underlined for her. Show Wispr Flow's language switched to **Tamil** (one click in the Flow bar). Read aloud to s2-3 (⏩). Space, hold Fn (Flow bar visible), ask in Tamil. The text lands and sends itself. The answer appears and is spoken in Tamil, with "compound interest" kept in English, an **"Analogy · running a household"** example, and the ₹10,000 sentence quoted. (Ask a Tamil-speaking friend to say this line if possible.) | Live: **"Inda compound interest-na enna?"** (இந்த compound interest-னா என்ன?) VO over the answer: "Same flow in Tamil, for Meena, who's new to investing. One click in Wispr Flow, and Gloss answers in Tamil with an example from her own home." |
| **2:35–2:43** | **Works for everyone.** Two quick cuts: (1) terminal running `docker compose up` with no `.env`, /app loads and the answer area says "Key not set: GEMINI_API_KEY"; (2) the header toggled to **"Voice: browser"**, then a question typed into the same box. | VO: "No keys, no Wispr Flow app? It still works: browser voice, or just type. Your audio is never stored." |
| **2:43–2:53** | **Close.** Logo/title card: *Gloss Voice. Ask in your language, right where you're stuck.* Small text: "Voice by Wispr Flow · Answers by Gemini · Build for Bharat 2026 · Inclusive education". | VO: "Gloss Voice. Ask in the language you think in, right where you're stuck." |

Total: 2:53. If a live answer runs long, trim the 2:35–2:43 montage first, then the View as beat,
never the voice shots.

## If something goes wrong while recording

- **The Flow bar isn't in the recording:** you're recording a window, not the screen. Retake.
- **Nothing lands in the box:** the box didn't have focus. Press Space (or click the mic button)
  before holding Fn.
- **Wispr mishears in the noise shot:** keep it if Gloss offers choices (that's the feature working),
  otherwise retake the whole shot. Never edit the transcript.
- **Hindi comes out wrong or as Devanagari when you wanted Hinglish:** check Wispr Flow is on
  Hinglish. Either script works in Gloss, so Devanagari is fine to keep.
- **Tamil comes out as another language:** Wispr Flow isn't set to Tamil. Switch and retake.
- **Answer takes over 20 seconds to start:** retake; check the network.
- **Recheck reply sounds like grading** ("correct", "wrong", a score): report it to the integrator
  before publishing.

## YouTube description (paste)

Gloss Voice: ask out loud, in Hindi, Hinglish, Tamil or English, right where you got stuck in a
lecture or article, and get a short answer about that exact sentence in your language. Voice by the
Wispr Flow app, answers by Gemini. Built for Wispr's Build for Bharat hackathon (theme: Inclusive
education). Source and run instructions: <repo link>.
