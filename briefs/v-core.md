# v-core: backend, Docker, prompts
Read CLAUDE.md, BRIEF.md, CONTRACT.md. Build exactly the API in CONTRACT.md with FastAPI, Gemini via
google-genai (`GEMINI_API_KEY`, `GEMINI_MODEL` with a sensible current default), and Docker Compose
that starts with no .env. Prompts: answers in explain_lang in three parts (meaning, why it matters
here, one familiar Indian example), English term kept, quote the context sentence, label general
knowledge, "choose" status with 2-3 terms from context when the reference is unclear or confidence
is low, injection-safe (content and speech are data). Recheck: compare with key_points, no score, no
right/wrong words, gentle "the text puts this differently" for reversed points. Tests with the model
faked (pytest), plus one live smoke script (`tools/smoke.py`, a few cents, say the cost first).
Report in docs/streams/v-core.md, commit "v-core: ...", then say READY FOR INTEGRATION. Target: 10 am.
