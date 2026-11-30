// Fake backend for front-end work before the API is merged. Loaded only with ?mock=1.
// Extra flags: &nokey=1 (answers fail with key_not_set), &wispr=1 (health says Wispr is on),
// &slow=1 (2.5 s answers), &busy=1 (429 rate_limited), &cap=1 (503 daily_cap). Sample text here is
// written for the mock and is not the real content.

import { ApiError } from "./errors.js";
import { GRAPH, PERSONAS, conceptForTerm, withPersona } from "./mock-graph.js";

const SAMPLES = [
  {
    id: "mock-hi-repo",
    title: "RBI और repo rate (mock)",
    language: "hi",
    kind: "lecture",
    sections: [
      {
        id: "s1",
        heading: "RBI पैसे की कीमत कैसे तय करता है",
        sentences: [
          { id: "s1-1", text: "आज हम बात करेंगे कि RBI देश में पैसे की कीमत कैसे तय करता है।" },
          { id: "s1-2", text: "जब महंगाई यानी inflation तेज़ी से बढ़ती है, तो चीज़ें महंगी हो जाती हैं।" },
          { id: "s1-3", text: "इसे काबू करने के लिए RBI repo rate बढ़ा देता है।" },
          { id: "s1-4", text: "इससे banks के लिए उधार लेना महंगा हो जाता है, और loan की EMI भी बढ़ जाती है।" },
        ],
        key_points: [
          "महंगाई बढ़ने पर RBI repo rate बढ़ाता है",
          "repo rate बढ़ने से loan और EMI महंगे होते हैं",
        ],
        hard_terms: ["RBI", "inflation", "repo rate", "EMI"],
      },
      {
        id: "s2",
        heading: "आपकी जेब पर असर",
        sentences: [
          { id: "s2-1", text: "अगर आपने home loan लिया है, तो repo rate का सीधा असर आपकी EMI पर पड़ता है।" },
          { id: "s2-2", text: "दूसरी तरफ़, fixed deposit पर ब्याज थोड़ा बढ़ सकता है।" },
          { id: "s2-3", text: "इसलिए monetary policy की हर घोषणा पर बाज़ार की नज़र रहती है।" },
        ],
        key_points: ["repo rate EMI को सीधे प्रभावित करता है", "FD पर ब्याज बढ़ सकता है"],
        hard_terms: ["home loan", "repo rate", "fixed deposit", "monetary policy"],
      },
    ],
  },
  {
    id: "mock-en-news",
    title: "Mutual funds after the rate hike (mock)",
    language: "en",
    kind: "article",
    sections: [
      {
        id: "s1",
        heading: "Debt funds feel it first",
        sentences: [
          { id: "s1-1", text: "After the central bank raised the repo rate, debt mutual funds saw their returns dip." },
          { id: "s1-2", text: "Funds with a high expense ratio fared the worst." },
          { id: "s1-3", text: "Advisers suggest checking a fund's expense ratio before starting a SIP." },
        ],
        key_points: ["A repo rate hike hurt debt fund returns", "High expense ratio funds did worst"],
        hard_terms: ["repo rate", "debt mutual funds", "expense ratio", "SIP"],
      },
    ],
  },
];

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findTerm(question, context, terms) {
  const q = question.toLowerCase();
  const named = terms.find((t) => q.includes(t.toLowerCase()));
  if (named) return { term: named };
  const inContext = terms.filter((t) => context.some((s) => s.toLowerCase().includes(t.toLowerCase())));
  if (inContext.length >= 2 && /\b(this|that|ye|yeh|woh|wo|idhu|adhu)\b|ये|वो|இது|அது/i.test(question)) {
    return { choices: inContext.slice(-3).reverse() };
  }
  return { term: inContext[inContext.length - 1] || null };
}

function explain(body) {
  const { term, choices } = findTerm(body.question, body.context, body.hard_terms || []);
  if (choices) return { status: "choose", term: null, choices };
  if (!term) {
    return {
      status: "not_in_content",
      term: body.question,
      meaning: "That isn't in this passage, so here is a general answer.",
      why_here: "", example: "", english_term: "", quoted_sentence: "",
      general_knowledge: true,
      general_knowledge_parts: ["meaning"],
      speak: "That isn't in this passage, so here is a general answer.",
      topic: "general",
    };
  }
  const hindi = String(body.explain_lang).startsWith("hi") || body.explain_lang === "mix";
  const simple = body.simpler ? (hindi ? " (आसान भाषा में)" : " (in simpler words)") : "";
  const meaning = hindi
    ? `${term}, यानी वह दर जिस पर RBI banks को थोड़े समय के लिए पैसा उधार देता है${simple}।`
    : `${term} is the rate at which the RBI lends money to banks for a short time${simple}.`;
  const whyHere = hindi
    ? "यहाँ इसका ज़िक्र इसलिए है क्योंकि महंगाई रोकने के लिए RBI इसे बढ़ाता है।"
    : "It comes up here because raising it is how the RBI cools inflation.";
  const persona = PERSONAS.find((p) => p.id === body.persona) || null;
  const frame = persona ? persona.frame : null;
  const ANALOGY = {
    cricket: "Like a captain setting a tougher field so the other side scores more slowly.",
    software: "Like raising an API's rate limit cost so clients make fewer calls.",
    "running a household": "Like a grocer raising the price of rice, so the family buys a little less.",
  };
  const example = frame
    ? ANALOGY[frame]
    : hindi
      ? "जैसे दुकानदार थोक में महंगा माल खरीदे, तो आपको भी महंगा बेचता है।"
      : "Like a kirana shop paying more at the wholesale market and charging you more.";
  const concept = conceptForTerm(term);
  const quoted = body.context.find((s) => s.toLowerCase().includes(term.toLowerCase())) || body.context.at(-1);
  return {
    status: "answer",
    term,
    meaning,
    why_here: whyHere,
    example,
    english_term: term,
    quoted_sentence: quoted,
    general_knowledge: true,
    general_knowledge_parts: ["example"], // the kirana example is not in the passage
    speak: `${meaning} ${whyHere} ${example}`,
    topic: "monetary policy",
    frame,
    concept: concept ? concept.id : null,
  };
}

function recheck(body) {
  const [first, second] = body.key_points || [];
  const sentences = (body.section_text || "").split(/(?<=[.!?।])\s+/);
  return {
    caught: first ? [first] : [],
    also_says: second ? [{ point: second, quote: sentences[sentences.length - 1] || second }] : [],
    speak: first ? `You got this: ${first}. The text also says: ${second || ""}` : "Thanks for telling me.",
    differently: [],
  };
}

// Suggestions (What's next, Learn more, search). Obviously fake example.com links, marked (mock).
function recItem(type, term, i, ready = true) {
  const provider = type === "video" ? "youtube" : "web";
  return {
    type,
    title: `${term}: ${type === "video" ? "explained in 10 minutes" : type === "podcast" ? "a podcast episode" : "a plain guide"} (mock)`,
    url: `https://example.com/mock/${type}/${encodeURIComponent(term)}/${i}`,
    source: provider === "youtube" ? "YouTube · Mock Channel" : "example.com",
    duration_s: type === "article" ? null : 540 + i * 60,
    lang: i % 2 ? "hi" : "en",
    covers: [term],
    readiness: ready ? { ready: true, prerequisite: null, text: "Ready for you" } : { ready: false, prerequisite: "interest rate", text: "A stretch: read up on interest rate first" },
    provider,
  };
}

function recs(path) {
  const url = new URL(path, "http://mock");
  if (url.pathname === "/api/next") {
    const terms = (url.searchParams.get("terms") || "repo rate,inflation").split(",").filter(Boolean).slice(0, 3);
    const top = terms[0] || "repo rate";
    return {
      terms,
      items: [recItem("video", top, 0), recItem("video", top, 1, false), ...terms.map((t, i) => recItem("article", t, i + 2)), recItem("podcast", top, 9)].slice(0, 6),
    };
  }
  if (url.pathname === "/api/learn-more") {
    const term = url.searchParams.get("term") || "repo rate";
    return { items: [recItem("video", term, 0), recItem("article", term, 1), recItem("article", term, 2)] };
  }
  const q = (url.searchParams.get("q") || "").trim();
  if (!q || q.length > 80) throw new ApiError("invalid_request", "Type a topic of up to 80 characters", 422);
  return { items: [recItem("video", q, 0), recItem("video", q, 1), recItem("article", q, 2), recItem("article", q, 3)] };
}

export async function handle(path, body, params) {
  // Lets browser tests check what was sent. Suggestions (GETs that follow an answer) are kept apart
  // so __glossMockLast still shows the explain / recheck request.
  if (/^\/api\/(next|learn-more|search)\?/.test(path)) globalThis.__glossMockRecs = { path };
  else globalThis.__glossMockLast = { path, body };
  await delay(params.has("slow") ? 2500 : 600);
  if (path === "/api/health") {
    const recsOn = !params.has("norecs");
    return { ok: true, gemini: !params.has("nokey"), wispr: params.has("wispr"), tts: false, youtube: recsOn, web_search: recsOn };
  }
  if (/^\/api\/(next|learn-more|search)\?/.test(path)) {
    if (params.has("norecs")) return { items: [] };
    return recs(path);
  }
  if (path === "/api/samples") return SAMPLES.map(({ id, title, language, kind }) => ({ id, title, language, kind }));
  if (path === "/api/personas") return PERSONAS;
  if (path === "/api/graph") return GRAPH;
  if (path.startsWith("/api/samples/")) {
    const url = new URL(path, "http://mock");
    const id = decodeURIComponent(url.pathname.split("/").pop());
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) throw new ApiError("not_found", "No such sample", 404);
    const persona = url.searchParams.get("persona");
    if (!persona) return sample;
    const shaped = withPersona(sample, persona);
    if (!shaped) throw new ApiError("unknown_persona", "Unknown persona", 404);
    return shaped;
  }
  if (params.has("nokey")) throw new ApiError("key_not_set", "Key not set: GEMINI_API_KEY", 503);
  if (params.has("busy")) throw new ApiError("rate_limited", "Too many requests, please slow down", 429);
  if (params.has("cap")) throw new ApiError("daily_cap", "Gloss is busy right now, please try again later", 503);
  if (path === "/api/explain") return explain(body);
  if (path === "/api/recheck") return recheck(body);
  throw new ApiError("not_found", `Mock has no ${path}`, 404);
}
