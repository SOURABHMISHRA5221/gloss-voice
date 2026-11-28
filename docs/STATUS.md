# Status

Deadline for the working build and docs: **29 Nov, 4 pm IST**.

## Plan
1. Backend (FastAPI): passage parsing (sentences, sections, hard terms), anchoring, intent words
   (resume / simpler / skip / noise), Gemini answer + recheck with JSON output, hint cap, Wispr
   client-token minting, config endpoint reporting which keys are set.
2. Front end (plain HTML/CSS/JS): home (sample or paste, think language, explanation language),
   reader with highlighted sentence and read-aloud, push-to-talk (button + Space), answer card,
   notes, recheck, hint chip, Plan B auto-send text boxes.
3. Speech: `SpeechEngine` interface with Wispr Flow (WebSocket, client token) and browser
   fallback (Web Speech API).
4. Docker Compose, `.env.example`, pytest with a fake model.
5. README, demo-video script, deck text. Reviewer agent until SHIP.

## What works
- (in progress)

## What doesn't / open questions
- (in progress)

## Cost so far
- No paid API calls yet.
