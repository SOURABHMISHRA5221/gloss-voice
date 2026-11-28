# v-docs report

**READY FOR INTEGRATION** (branch `worktree-v-docs`).

## What's in it (only v-docs files, per CONTRACT.md)
- `samples/hi-finance-repo.json`: Hindi, Hinglish-friendly exam-prep lecture on inflation and repo
  rate, 4 sections, 22 sentences. Section 4 has both "repo rate" and "reverse repo rate" close
  together, so a bare "ye kya hai?" there should produce `status: "choose"`.
- `samples/en-news-mutual-funds.json`: English business-news article on mutual funds, NAV and the
  expense ratio, 4 sections, 21 sentences.
- `samples/ta-savings-interest.json`: Tamil lecture on interest, simple vs compound interest,
  inflation and real return, 3 sections, 16 sentences.
- `README.md`, `docs/demo-video.md` (2:45 shot list), `docs/deck.md` (10 slides, text only).

## Checked
- All three samples parse and match the contract shape exactly (top-level keys, section keys,
  sentence ids `s<n>-<k>`, 2–3 key points per section).
- Every hard term appears verbatim, case-sensitive, in its section's sentences. English jargon is
  kept in Latin script inside the Hindi and Tamil text, so term matching works without
  transliteration (and lowercase at the start of sentences for the same reason).
- Worked numbers verified: ₹1 lakh at 11% vs 11.8% for 20 years = ₹8.06 lakh vs ₹9.31 lakh;
  ₹10,000 at 7% compound for 10 years = ₹19,672.
- All text is original, written in this worktree. No personal data.

## For the integrator / other streams
- **v-core:** the README names `GEMINI_API_KEY`, `GEMINI_MODEL`, `WISPR_API_KEY`, `WISPR_API_BASE`,
  `WISPR_TOKEN_SECONDS` (from `app/config.py`) and shows `GEMINI_MODEL=gemini-flash-latest`. If
  `.env.example` ends up different, tell me and I'll match it.
- **v-core:** the README's test command is `docker compose run --rm app pytest`, which assumes the
  compose service is called `app` and pytest is installed in the image. Confirm or tell me the right
  command.
- **v-web:** the README checklist and video assume the UI labels "Voice: Wispr Flow" / "Voice:
  browser fallback", a **Read aloud** button, a Notes panel, and that Space is push-to-talk (all from
  BRIEF.md). Sample titles shown on the home screen are the JSON `title` fields.
- **Deck, Wispr cost:** no public per-minute price for the Wispr Flow API was found; the deck says
  so and treats it as a number to measure in the pilot. If Sourabh gets a price from Wispr, update
  slide 8 and the README dependency table.
- Market figures in the deck cite their sources (IAMAI–Kantar 2024, AISHE 2021–22, NSDL/CDSL via
  SEBI data). They come from press coverage of those reports; check against the primary PDFs before
  the final deck if there's time.
