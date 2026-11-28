# v-docs report

**READY FOR INTEGRATION** (branch `worktree-v-docs`). Second round: Wispr Flow desktop app as the
voice layer (BRIEF.md at 5656b27).

## What's in it (only v-docs files, per CONTRACT.md)
- `samples/hi-finance-repo.json`: Hindi, Hinglish-friendly exam-prep lecture on inflation and repo
  rate, 4 sections, 22 sentences. Section 4 has both "repo rate" and "reverse repo rate" close
  together, so a bare "ye kya hai?" there should produce `status: "choose"`.
- `samples/en-news-mutual-funds.json`: English business-news article on mutual funds, NAV and the
  expense ratio, 4 sections, 21 sentences.
- `samples/ta-savings-interest.json`: Tamil lecture on interest, simple vs compound interest,
  inflation and real return, 3 sections, 16 sentences.
- `README.md`: the Wispr Flow app as the voice layer (install, sign in, pick the language, hold the
  key), "Voice: Wispr Flow app" default and "Voice: browser" toggle, the Wispr API as "built and
  tested against the documented protocol, waiting on API access", a voice checklist rewritten to the
  new BRIEF.md acceptance, troubleshooting, and dependencies with cost and risk.
- `docs/demo-video.md`: 2:50 shot list. Voice shots are Space → hold the Wispr Flow key (Flow bar
  visible) → speak → auto-send. It also covers recording the whole screen so the Flow bar is in the
  video.
- `docs/deck.md`: 10 slides. Slide 8 covers the Wispr Flow app (free plan, Pro pricing, student
  discount, platforms), the Wispr API (access-gated, built and waiting), Gemini, and browser speech,
  with cited sources.

## Checked
- Samples: contract shape, sentence ids, every hard term verbatim in its section, worked numbers.
- `node --test tests/js/*.test.mjs` (the README command) runs here on Node 22: 42/42 pass.
- Wispr facts come only from Wispr's own pages (read 29 Nov 2026): wisprflow.ai/pricing,
  wisprflow.ai (FAQ), docs.wisprflow.ai "Supported devices and system requirements", "Starting your
  first dictation", "Use Flow with multiple languages", and api-docs.wisprflow.ai "Usage & billing".
  Not found on those pages, and stated as such in the docs: INR pricing, a Wispr API price, and how
  API access is granted.

## Important for the demo and the brief (please pass on to Sourabh)
- **Wispr Flow detects one language per dictation, not per word**, per its multi-language guide.
  Mixed Hindi-English needs **Hinglish** selected in Wispr Flow (it isn't auto-detected). **Tamil
  must be selected explicitly** (Wispr can't detect Tamil from speech). The README setup, checklist
  and video tell the user to do this. BRIEF.md's "auto language detection" and "mid-sentence
  switching" wording overstates what the app does; I've kept those claims out of the README and deck.
- **Record the whole screen**, not just the Chrome window, or the Flow bar won't be in the video.
- Not confirmed: whether Wispr in Tamil mode writes "compound interest" in Latin letters or Tamil
  script. The checklist and video say to check this in the dry run.

## For v-web (labels on main don't match the new brief yet)
- `web/i18n.js` on main still has `ENGINE_LABELS` = "Voice: Wispr Flow" / "Voice: browser
  fallback" / "Voice: type", and `noVoice` says "or a Wispr Flow key on the server". The docs now
  use the brief's labels: **"Voice: Wispr Flow app"** (default), **"Voice: browser"** (toggle), and
  the box prompt **"Hold your Wispr Flow key and ask in any language"**. If v-web's final labels
  differ, tell me and I'll match them.
- The checklist assumes dictated "theek hai", "aur simple" and "skip" in the box work like spoken
  commands (BRIEF.md acceptance says "dictate 'theek hai' and reading resumes").
