// Languages Gloss speaks, and the few lines it says out loud itself.

export const LANGS = [
  { code: "hi", label: "हिन्दी", name: "Hindi", tag: "hi-IN" },
  { code: "ta", label: "தமிழ்", name: "Tamil", tag: "ta-IN" },
  { code: "mr", label: "मराठी", name: "Marathi", tag: "mr-IN" },
  { code: "bn", label: "বাংলা", name: "Bengali", tag: "bn-IN" },
  { code: "en", label: "English", name: "English", tag: "en-IN" },
];

export const EXPLAIN_MODES = [
  { code: "native", label: "My language" },
  { code: "english", label: "English" },
  { code: "mix", label: "A mix" },
];

export function langTag(code) {
  return (LANGS.find((l) => l.code === code) || LANGS[4]).tag;
}

export function langName(code) {
  return (LANGS.find((l) => l.code === code) || LANGS[4]).name;
}

export function explainLang(prefs) {
  return prefs.explainMode === "english" ? "en" : prefs.thinkLang;
}

const RECHECK_PROMPT = {
  en: "Want to tell me what you understood from this part?",
  hi: "इस हिस्से से आपको क्या समझ आया, बताना चाहेंगे?",
  ta: "இந்தப் பகுதியில் நீங்கள் என்ன புரிந்துகொண்டீர்கள் என்று சொல்ல விரும்புகிறீர்களா?",
  mr: "या भागातून तुम्हाला काय समजलं, सांगायला आवडेल?",
  bn: "এই অংশ থেকে কী বুঝলেন, বলতে চান?",
};

const HINT_PROMPT = {
  en: (t) => `Want a quick explanation of ${t}?`,
  hi: (t) => `${t} को जल्दी से समझ लें?`,
  ta: (t) => `${t} பற்றி ஒரு சிறு விளக்கம் வேண்டுமா?`,
  mr: (t) => `${t} थोडक्यात समजून घ्यायचं?`,
  bn: (t) => `${t} একটু বুঝিয়ে বলব?`,
};

export function recheckPrompt(lang) {
  return RECHECK_PROMPT[lang] || RECHECK_PROMPT.en;
}

export function hintPrompt(lang, term) {
  return (HINT_PROMPT[lang] || HINT_PROMPT.en)(term);
}

export const MESSAGES = {
  micBlocked: "The microphone is blocked. Allow it in the address bar, or type your question below.",
  noVoice: "Voice input needs Chrome (or a Wispr Flow key). Type or dictate your question below.",
  offline: "You're offline. Voice and answers need the internet; you can still read and type.",
  thinking: "Thinking…",
  listening: "Listening…",
};
