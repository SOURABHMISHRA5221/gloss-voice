// Short spoken commands, recognised in the browser before anything is sent to the server:
// resume ("theek hai"), simpler ("aur simple") and skip ("chhodo"). Only short utterances count,
// so "okay so what is repo rate" is still a question.

const RESUME = [
  "ok", "okay", "okey", "got it", "continue", "go on", "carry on", "resume", "next", "done", "fine",
  "understood", "makes sense", "alright", "all right", "thanks", "thank you", "ok thanks", "okay thanks",
  "shukriya", "dhanyavaad", "dhanyavad", "nandri", "शुक्रिया", "धन्यवाद", "நன்றி", "ధన్యవాదాలు", "thanks a lot",
  "ardham ayyindi", "ardhamayyindi", "puriñjidhu", "samajh gayi", "samajh aa gayi", "समझ आ गई",
  "theek hai", "thik hai", "theek h", "samajh gaya", "samajh gayi", "samajh aa gaya", "aage chalo",
  "aage badho", "chalo", "accha", "achha",
  "ठीक है", "ठीक", "समझ गया", "समझ गई", "समझ गयी", "समझ आ गया", "आगे चलो", "आगे बढ़ो", "चलो", "अच्छा", "ओके",
  "சரி", "புரிஞ்சுது", "புரிந்தது", "புரிஞ்சிது", "தொடருங்கள்", "தொடரு", "ஓகே",
  "sari", "seri", "purinjidhu", "purinjithu", "purinjuthu",
  // Telugu (native check pending)
  "sare", "సరే", "ardhamaindi", "అర్థమైంది", "konasaginchu", "కొనసాగించు", "konasagandi", "కొనసాగండి",
  "ठीक आहे", "समजलं", "समजले", "पुढे चला", "चला",
  "ঠিক আছে", "বুঝেছি", "বুঝলাম", "এগিয়ে চলো", "চলো", "ওকে",
];

// No bare "simple"/"आसान"/"সহজ": they start real questions ("simple interest kya hai").
const SIMPLER = [
  "simpler", "more simple", "make it simpler", "easier", "explain simply", "even simpler", "simply",
  "aur simple", "aur aasaan", "aasaan karo", "simple mein", "simple me batao", "simple bolo",
  "और सिंपल", "और आसान", "और सरल", "सिंपल में बताओ", "आसान भाषा में", "आसान करो",
  "இன்னும் எளிமையா", "எளிமையாக", "எளிமையா சொல்லுங்க", "சிம்பிளா", "innum simple",
  // Telugu (native check pending)
  "inka simple ga", "inka simple", "inka sulabhanga", "ఇంకా సింపుల్‌గా", "ఇంకా సింపుల్", "ఇంకా సులభంగా", "సులభంగా చెప్పండి",
  "अजून सोपे", "सोप्या भाषेत",
  "আরও সহজ", "সহজ করে বলো",
];

const SKIP = [
  "skip", "skip it", "not now", "later", "no thanks", "no",
  "chhodo", "rehne do", "baad mein", "nahi", "छोड़ो", "रहने दो", "बाद में", "नहीं", "स्किप",
  "விடு", "வேண்டாம்", "அப்புறம்", "ஸ்கிப்", "vendam", "venam",
  "वगळा", "नको", "नंतर",
  // Telugu (native check pending)
  "vaddu", "వద్దు", "vadileyi", "వదిలేయ్", "skip cheyyi", "స్కిప్",
  "বাদ দাও", "পরে", "না", "স্কিপ",
];

const FILLERS = new Set(["uh", "um", "umm", "hmm", "hm", "ah", "aa", "er", "हम्म", "आ", "अ", "उम्म", "ம்ம்", "ஆ"]);
const MAX_EXTRA_WORDS = 2;

export function normalize(text) {
  return (text || "")
    .normalize("NFC")
    // Zero-width (non-)joiners are optional in Indic spelling ("సింపుల్‌గా" vs "సింపుల్గా"): drop them.
    .replace(/[‌‍]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Longest phrases first, so "theek hai" is removed before "theek".
const prepare = (list) => list.map((p) => normalize(p)).sort((a, b) => b.length - a.length);
const RESUME_N = prepare(RESUME);
const SIMPLER_N = prepare(SIMPLER);
const SKIP_N = prepare(SKIP);
// "no thanks" declines; it must never read as "thanks" = carry on.
const DECLINE_N = prepare(["no thanks", "no thank you", "nahi shukriya", "नहीं शुक्रिया", "vendam nandri"]);

// A command if it contains a phrase and, once every phrase is removed, at most two words remain
// ("theek hai, samajh gaya, aage chalo" yes; "okay so what is repo rate" no).
function matches(utterance, phrases) {
  const norm = normalize(utterance);
  if (!norm) return false;
  let rest = ` ${norm} `;
  let found = false;
  for (const p of phrases) {
    while (rest.includes(` ${p} `)) {
      rest = rest.replace(` ${p} `, " ");
      found = true;
    }
  }
  return found && rest.trim().split(" ").filter(Boolean).length <= MAX_EXTRA_WORDS;
}

export function isSimpler(text) {
  return matches(text, SIMPLER_N);
}

export function isResume(text) {
  const norm = ` ${normalize(text)} `;
  if (DECLINE_N.some((p) => norm.includes(` ${p} `))) return false;
  return !isSimpler(text) && matches(text, RESUME_N);
}

export function isSkip(text) {
  return matches(text, SKIP_N);
}

export function isNoise(text) {
  const words = normalize(text).split(" ").filter((w) => w && !FILLERS.has(w));
  return words.join("").length < 2;
}
