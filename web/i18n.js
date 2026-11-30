// Languages Gloss listens and speaks in, how the home-screen choices map onto the API, and the
// few lines Gloss says out loud itself. The rest of the interface is in English.

export const THINK_LANGS = [
  { code: "hi", label: "हिन्दी", name: "Hindi" },
  { code: "hinglish", label: "Hinglish", name: "Hindi in Roman letters" },
  { code: "ta", label: "தமிழ்", name: "Tamil" },
  { code: "te", label: "తెలుగు", name: "Telugu" },
  { code: "mr", label: "मराठी", name: "Marathi" },
  { code: "bn", label: "বাংলা", name: "Bengali" },
  { code: "en", label: "English", name: "Indian English" },
];

export const EXPLAIN_MODES = [
  { code: "native", label: "My language" },
  { code: "english", label: "English" },
  { code: "mix", label: "A mix" },
];

const TAGS = { hi: "hi-IN", "hi-Latn": "hi-IN", ta: "ta-IN", te: "te-IN", mr: "mr-IN", bn: "bn-IN", en: "en-IN" };
const NAMES = { hi: "Hindi", "hi-Latn": "Hindi", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali", en: "English" };
// Spelled-out names and Roman-Hindi codes some engines or settings report.
const ALIASES = {
  hinglish: "hi", "hi-latn": "hi", hindi: "hi", tamil: "ta", telugu: "te", marathi: "mr", bengali: "bn", bangla: "bn", english: "en",
};

/** BCP-47 tag for speech APIs. Accepts hi | hi-Latn | ta | te | mr | bn | en. */
export function langTag(code) {
  return TAGS[code] || TAGS[baseLang(code)] || "en-IN";
}

/** English name of a language code, e.g. "te" -> "Telugu". */
export function langName(code) {
  return NAMES[code] || NAMES[baseLang(code)] || "English";
}

/** hi | ta | te | mr | bn | en, for recognition and question_lang. */
export function baseLang(code) {
  const lower = String(code || "en").toLowerCase();
  if (ALIASES[lower]) return ALIASES[lower];
  const base = lower.split(/[-_]/)[0];
  return TAGS[base] ? base : "en";
}

const API_LANGS = new Set(["hi", "en", "ta", "te", "mr", "bn"]);

/**
 * question_lang / recheck lang for the API: hi | en | ta | te | mr | bn, else "auto".
 * Engines may report anything ("ur", "pa", "hi-IN", "te_IN"); unknown values must not reach the API.
 */
export function apiLang(code) {
  if (!code) return "auto";
  const lower = String(code).toLowerCase();
  if (ALIASES[lower]) return ALIASES[lower];
  const base = lower.split(/[-_]/)[0];
  return API_LANGS.has(base) ? base : "auto";
}

/** explain_lang for the API: hi | hi-Latn | en | ta | te | mr | bn | mix. */
export function explainLang({ thinkLang, explainMode }) {
  if (explainMode === "english") return "en";
  if (explainMode === "mix") return "mix";
  return thinkLang === "hinglish" ? "hi-Latn" : baseLang(thinkLang);
}

/** The language Gloss speaks in, and the key into the tables below. */
export function voiceLang(prefs) {
  const e = explainLang(prefs);
  if (e === "mix") return prefs.thinkLang === "hinglish" ? "hi-Latn" : baseLang(prefs.thinkLang);
  return e;
}

function pick(table, lang) {
  return table[lang] || table[baseLang(lang)] || table.en;
}

const RETRY = {
  en: "Didn't catch that, try again? Or type it below.",
  hi: "समझ नहीं आया, फिर से बोलेंगे? या नीचे लिख दीजिए।",
  "hi-Latn": "Samajh nahi aaya, phir se bolenge? Ya neeche likh dijiye.",
  ta: "சரியாகக் கேட்கவில்லை, மீண்டும் சொல்வீர்களா? அல்லது கீழே எழுதுங்கள்.",
  te: "సరిగ్గా వినపడలేదు, మళ్ళీ చెప్తారా? లేదా కింద టైప్ చేయండి.", // native check pending
  mr: "नीट ऐकू आलं नाही, पुन्हा सांगाल? किंवा खाली लिहा.",
  bn: "ঠিক শুনতে পাইনি, আবার বলবেন? অথবা নিচে লিখুন।",
};

const CHOOSE = {
  en: "Which one did you mean?",
  hi: "आप इनमें से किसके बारे में पूछ रहे हैं?",
  "hi-Latn": "Aap inmein se kiske baare mein pooch rahe hain?",
  ta: "இவற்றில் எதைப் பற்றிக் கேட்கிறீர்கள்?",
  te: "వీటిలో దేని గురించి అడుగుతున్నారు?", // native check pending
  mr: "तुम्ही यापैकी कशाबद्दल विचारताय?",
  bn: "এগুলোর মধ্যে কোনটার কথা বলছেন?",
};

const RECHECK = {
  en: "Want to tell me what you understood from this part?",
  hi: "इस हिस्से से आपको क्या समझ आया, बताना चाहेंगे?",
  "hi-Latn": "Is hisse se aapko kya samajh aaya, batana chahenge?",
  ta: "இந்தப் பகுதியில் நீங்கள் என்ன புரிந்துகொண்டீர்கள் என்று சொல்ல விரும்புகிறீர்களா?",
  te: "ఈ భాగం నుండి మీకు ఏమి అర్థమైందో చెప్తారా?", // native check pending
  mr: "या भागातून तुम्हाला काय समजलं, सांगायला आवडेल?",
  bn: "এই অংশ থেকে কী বুঝলেন, বলতে চান?",
};

const HINT = {
  en: (t) => `Want a quick explanation of ${t}?`,
  hi: (t) => `${t} को जल्दी से समझ लें?`,
  "hi-Latn": (t) => `${t} ko jaldi se samajh lein?`,
  ta: (t) => `${t} பற்றி ஒரு சிறு விளக்கம் வேண்டுமா?`,
  te: (t) => `${t} గురించి చిన్న వివరణ కావాలా?`, // native check pending
  mr: (t) => `${t} थोडक्यात समजून घ्यायचं?`,
  bn: (t) => `${t} একটু বুঝিয়ে বলব?`,
};

// Shown under the answer: the words that resume or simplify, in the reader's language.
const SAY_HINT = {
  en: "Say “okay, got it, continue” to go on, or “simpler”.",
  hi: "आगे के लिए “ठीक है, समझ गया, आगे चलो” कहें, या “और simple”।",
  "hi-Latn": "Aage ke liye “theek hai, samajh gaya, aage chalo” kahein, ya “aur simple”.",
  ta: "தொடர “சரி, புரிஞ்சுது” என்று சொல்லுங்கள், அல்லது “இன்னும் எளிமையா”.",
  te: "కొనసాగించడానికి “సరే, అర్థమైంది” అనండి, లేదా “ఇంకా సింపుల్‌గా”.", // native check pending
  mr: "पुढे जाण्यासाठी “ठीक आहे, समजलं” म्हणा, किंवा “अजून सोपे”.",
  bn: "এগোতে “ঠিক আছে, বুঝেছি” বলুন, অথবা “আরও সহজ”।",
};

/** "No Telugu voice on this device" (generic for any language without a voice). */
export const noVoiceLine = (lang) => `No ${langName(lang)} voice on this device`;
export const retryLine = (lang) => pick(RETRY, lang);
export const chooseLine = (lang) => pick(CHOOSE, lang);
export const recheckLine = (lang) => pick(RECHECK, lang);
export const hintLine = (lang, term) => pick(HINT, lang)(term);
export const sayHint = (lang) => pick(SAY_HINT, lang);

export const MESSAGES = {
  micBlocked: "The microphone is blocked. Allow it from the address bar, or type your question below.",
  noVoice: "Browser speech needs Chrome. Switch to “Voice: Wispr Flow app” in the header, or type your question below; everything else works the same.",
  appHint: "Hold your Wispr Flow key and ask in any language",
  notInContent: "That isn't in this text. Try asking about a word or line in the passage.",
  busy: "Gloss is busy right now, please try again in a minute. You can keep reading; your notes are safe.",
  offline: "You're offline. Reading works; voice and answers need the internet. You can still type.",
  network: "Speech recognition couldn't reach its service. Check your connection, or type below.",
  serverDown: "Can't reach the Gloss server. Is it still running?",
  wisprFallback: "The Wispr Flow API couldn't start, so voice switched to the Wispr Flow app mode.",
};

export const ENGINE_LABELS = {
  "wispr-app": "Voice: Wispr Flow app",
  wispr: "Voice: Wispr Flow",
  browser: "Voice: browser",
  text: "Voice: type",
};
