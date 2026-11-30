# Round 3 addition: search, suggestions and "What's next" (Sourabh, 30 Nov 19:10 IST)

"We don't want fewer features than Gloss." Same idea as the original's Up next and For you, rebuilt
for Gloss Voice. Write it fresh for this repo (the original's app/recs/ in ~/gloss-finals is a design
reference only; read it, don't copy files). Keys: TAVILY_API_KEY and YOUTUBE_API_KEY (Secret Manager,
mounted by deploy.sh; locally in .env). With either key missing, that source is simply absent and the
app works as today. Timeline: v-core API by 20:45 IST, v-web UI by 21:15; the integrator may move the
deploy to 21:45 for this.

## What the reader gets
1. **What's next** (end of each lesson, and after the recheck): 3 to 6 picks for THIS reader's gaps in
   this lesson: the terms they asked about or marked "This is new" (else the persona's gap terms),
   most important first. Mix: at least one video (YouTube), articles and a podcast if found (Tavily).
   Each pick shows title, source, type (video / article / podcast), length if known, and one line:
   which of their gaps it covers ("Explains repo rate"). A readiness line from the graph, no model:
   "Ready for you" or "A stretch: read up on <prerequisite> first".
2. **Learn more** on every note card: up to 3 links for that term (one video, two articles).
3. **Search** on the home screen: "Find something to learn" → topic search over YouTube and Tavily,
   results open in a new tab; plus "Paste your own text" beside it (already in round3.md).
4. Language: prefer results in the reader's language (YouTube relevanceLanguage hi/ta/te/en; for Tavily
   add the language name to the query for hi/ta/te), English fallback, and label the language on each pick.

## v-core (API)
- `GET /api/next?sample=<id>&persona=<id>&terms=<comma list>&lang=<code>` → `{items:[{type, title,
  url, source, duration_s?, lang?, covers:[term], readiness}]}`; `GET /api/learn-more?term=&lang=`;
  `GET /api/search?q=&lang=` (q max 80 chars). Contract in CONTRACT.md first.
- YouTube Data API v3 search: type=video, safeSearch=strict, videoEmbeddable=true,
  videoDuration=medium or short, relevanceLanguage, maxResults 5; then videos.list for durations.
  A search costs 100 quota units of the key's daily 10,000 (the key is shared with the original Gloss),
  so cap `YOUTUBE_DAILY_SEARCHES` at 40 and cache.
- Tavily search: search_depth "basic", max_results 5, a query built from the term plus "explained"
  (and a podcast query with "podcast episode" for one slot). Cap `TAVILY_DAILY_SEARCHES` at 150.
- Cache every query 24 h in memory (LRU), keyed by (source, query, lang). Same per-IP rate limit.
  Past a cap, serve cached results or none, never an error page.
- **Privacy:** only term labels, the topic words the reader typed into the search box, and fixed words
  go to YouTube and Tavily. Never a question, a recheck answer, an IP, an id. Say so in the README.
- Pre-warm: a script that fills the cache for the 6 samples' gap terms per persona (run before the
  demo, counts the searches it spends).
- Tests with faked clients: query building, caps, cache, missing keys, privacy (no question text leaks).
- deploy.sh: add `TAVILY_API_KEY=tavily-api-key:latest,YOUTUBE_API_KEY=youtube-api-key:latest` to
  --set-secrets ONLY if both secrets exist (check with gcloud secrets describe; otherwise deploy without
  them and print a warning). Keep the readability guard.

## v-web (UI)
- "What's next" panel at the end of a lesson and after the recheck; "Learn more" row on note cards;
  "Find something to learn" search on home. Cards in the Gloss look (brand/BRAND.md), type icon, source,
  length, "covers" line, readiness line, opens in a new tab with rel="noopener". Loading and empty
  states; hidden entirely when the API returns no items. Keyboard and screen-reader friendly.
- Label honestly: "Suggested from YouTube" / "Suggested from the web". Never "recommended by our experts".

## v-wispr (landing)
- One line in "Context from your world": "When you finish, What's next suggests a video, an article or a
  podcast for exactly the ideas you found new." Add it only after the integrator confirms it's live.
