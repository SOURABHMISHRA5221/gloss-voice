# Demo video: shot list and script (target 2:45, hard limit 3:00)

One continuous story: a Hindi-speaking student gets stuck on "repo rate", asks out loud over a noisy
room, understands, carries on, checks themselves, and then a Tamil speaker does the same. Every voice
moment is **live and unedited**: no faked answers, no dubbed transcripts. Jump cuts only to skip the
wait while a passage is being read aloud, and each one is marked with a small "⏩" on screen.

## Before recording

- Chrome, desktop, window at 1440 × 900, zoom 125% so text reads on YouTube. Close other tabs.
- Both keys set, `docker compose up --build`, open http://localhost:8000. Hard refresh.
- Header must say **"Voice: Wispr Flow"**. If it says "browser fallback", stop and fix the key.
- Clear localStorage (DevTools > Application) so the Notes panel starts empty.
- A ceiling fan or a TV on low in the background for the noise shot. A phone on the table playing
  street noise also works. Keep it audible on the recording but not louder than your voice.
- Record screen + system audio + mic (QuickTime or OBS). Face cam optional, bottom-right corner.
- Do one full dry run. Gemini calls cost a fraction of a cent each.

## Shot list

| Time | Shot (screen) | Voice-over / what's said live |
|---|---|---|
| **0:00–0:15** | **Problem.** Black screen, then a phone playing a Hindi finance lecture: the line "RBI ne repo rate badha diya" with a confused face (or just the captions). Text on screen: *"880 million Indians are online. Almost all of them use an Indian language. Most explanations aren't written for them."* | VO: "Ever nodded along to a lecture because you didn't want to stop and search? 'Repo rate', 'expense ratio'... the search answers are in someone else's language, written for someone else. So most people just give up." |
| **0:15–0:30** | **Home screen.** Pick *"Repo rate और महंगाई"*. Choose "I think in: Hindi", "Explain in: Hindi". Zoom into the header: **Voice: Wispr Flow**. | VO: "This is Gloss Voice. Pick something to learn from, tell it the language you think in. Voice runs on Wispr Flow, so you can speak the way you actually talk: Hindi, English, both in one sentence." |
| **0:30–0:40** | **Read aloud.** Press Read aloud. Sentences highlight one by one through section 2. ⏩ jump cut to sentence s2-2 ("…उसे repo rate कहते हैं।"). | (Let the app's voice play for 3–4 seconds, then VO:) "It reads along and always knows which sentence I'm on." |
| **0:40–1:05** | **Live Hindi question, with noise.** Fan/TV audible. Hold the mic button (or Space). Reading pauses instantly. Show Wispr's transcript appearing. Release. The answer card fills in: meaning, why it matters here, Indian example, quoted sentence; the answer is spoken in Hinglish. | Live, to the mic: **"Ruko, ye repo rate kya hai?"** Then let the full answer play, unedited. (Expect something like "repo rate, yaani woh rate jis par RBI banks ko short-term loan deta hai…" with an EMI or home-loan example.) |
| **1:05–1:12** | **Note pinned.** Point the cursor at the Notes panel: a new note "repo rate" pinned at s2-2. Scroll the passage away, tap the note, it jumps back to the sentence. | VO: "It pins a note right at that sentence, so I can come back to it later." |
| **1:12–1:20** | **Resume by voice.** Hold the mic. Reading continues from where it stopped. | Live: **"Theek hai, aage chalo."** |
| **1:20–1:50** | **Spoken recheck.** ⏩ jump cut to the end of section 2. The app asks "Want to tell me what you understood?" Hold the mic and answer in Hinglish for about 10 seconds. The reply shows "You got…" and "The text also says…" with a quote, and is spoken. Point at: no score, no right or wrong. | Live, something like: **"Repo rate woh rate hai jis par RBI banks ko paisa udhaar deta hai, aur MPC usko decide karti hai."** VO over the reply: "This is the longest thing I say, and Wispr Flow gets it word for word, even mixed. Then Gloss tells me what I got, and what I missed, straight from the text. No marks." |
| **1:50–2:20** | **Tamil question.** Back to home. Pick *"சேமிப்பும் வட்டியும்"*, "I think in: Tamil", "Explain in: Tamil". Read aloud to s2-3 (⏩). Hold the mic and ask in Tamil with the English term. Answer appears and is spoken in Tamil, "compound interest" kept in English, with the ₹10,000 example quoted. (Ask a Tamil-speaking friend to say this line if possible.) | Live: **"Inda compound interest-na enna?"** (இந்த compound interest-னா என்ன?) VO over the answer: "Same flow in Tamil. No language switch, no settings. Wispr hears 'compound interest' inside Tamil because Gloss sends the passage's key terms as context." |
| **2:20–2:35** | **Works for everyone.** Split screen or quick cuts: (1) terminal running `docker compose up` with no `.env`, home screen loads, answer area says "Key not set: GEMINI_API_KEY"; (2) header reading "Voice: browser fallback"; (3) the text box when the mic is blocked. | VO: "No keys? It still starts. No mic or a different browser? There's a text box with the same flow. Your audio is never stored, and only the words you asked leave your browser." |
| **2:35–2:45** | **Close.** Logo/title card: *Gloss Voice. Ask in your language, right where you're stuck.* Small text: "Built with Wispr Flow · Gemini · Build for Bharat 2026 · Inclusive education". | VO: "Gloss Voice. Ask in the language you think in, right where you're stuck." |

Total: 2:45. If a live answer runs long, trim the 2:20–2:35 montage first, never the voice shots.

## If something goes wrong while recording

- **Wispr mishears in the noise shot:** keep it if Gloss offers choices (that's the feature working),
  otherwise retake the whole shot. Never edit the transcript.
- **Answer takes over 20 seconds to start:** retake; check the network.
- **Recheck reply sounds like grading** ("correct", "wrong", a score): report it to the integrator
  before publishing.
- **Wispr key unavailable on the day:** use Plan B. Run the Wispr Flow desktop app, click the
  question box, and dictate into it. Show the Wispr Flow app's indicator on screen in the 0:15 shot and
  change the VO to "Wispr Flow dictates straight into Gloss".

## YouTube description (paste)

Gloss Voice: ask out loud, in Hindi, Tamil, English or all three at once, right where you got stuck
in a lecture or article, and get a short answer about that exact sentence in your language. Voice by
Wispr Flow, answers by Gemini. Built for Wispr's Build for Bharat hackathon (theme: Inclusive
education). Source and run instructions: <repo link>.
