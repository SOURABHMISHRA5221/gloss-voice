"""What a short utterance means before any model is involved: resume, simpler, skip, or noise.

Matching is on whole phrases in any of the supported languages and scripts, so "theek hai",
"ठीक है" and "சரி" all resume. Only short utterances count, so "okay so what is repo rate"
is still a question.
"""

import re

from app.text import normalize

LANGS = ("hi", "ta", "mr", "bn", "en")

RESUME = (
    "ok", "okay", "okey", "got it", "continue", "go on", "carry on", "resume", "next", "done",
    "fine", "understood", "makes sense", "alright", "all right", "yes continue",
    "theek hai", "thik hai", "theek h", "samajh gaya", "samajh gayi", "samajh aa gaya", "aage chalo",
    "aage badho", "chalo", "haan theek hai", "accha", "achha",
    "ठीक है", "ठीक", "समझ गया", "समझ गई", "समझ गयी", "समझ आ गया", "आगे चलो", "आगे बढ़ो", "चलो", "अच्छा",
    "ओके", "ओके ठीक है", "हाँ ठीक है",
    "சரி", "புரிஞ்சுது", "புரிந்தது", "புரிஞ்சிது", "தொடருங்கள்", "தொடரு", "சரி தொடருங்கள்", "ஓகே",
    "sari", "purinjidhu", "purinjithu",
    "ठीक आहे", "समजलं", "समजले", "पुढे चला", "चला",
    "ঠিক আছে", "বুঝেছি", "বুঝলাম", "এগিয়ে চলো", "চলো", "ওকে",
)

SIMPLER = (
    "simpler", "simple", "more simple", "make it simpler", "easier", "explain simply", "even simpler",
    "aur simple", "aur aasaan", "aasaan karo", "saral", "simple mein", "simple me batao",
    "और सिंपल", "और आसान", "आसान", "सरल", "सिंपल", "और सरल", "सिंपल में बताओ", "आसान भाषा में",
    "இன்னும் எளிமையா", "எளிமையாக", "எளிமையா சொல்லுங்க", "சிம்பிள்", "சிம்பிளா", "innum simple",
    "सोपे", "अजून सोपे", "सोप्या भाषेत",
    "সহজ", "আরও সহজ", "সহজ করে বলো",
)

SKIP = (
    "skip", "skip it", "not now", "later", "no thanks", "no",
    "chhodo", "rehne do", "baad mein", "nahi", "छोड़ो", "रहने दो", "बाद में", "नहीं", "स्किप",
    "விடு", "வேண்டாம்", "அப்புறம்", "ஸ்கிப்", "vendam",
    "वगळा", "नको", "नंतर",
    "বাদ দাও", "পরে", "না", "স্কিপ",
)

FILLERS = {"uh", "um", "umm", "hmm", "hm", "ah", "aa", "er", "हम्म", "आ", "अ", "उम्म", "ம்ம்", "ஆ"}

MAX_COMMAND_EXTRA_WORDS = 2

RETRY_MESSAGES = {
    "en": "Didn't catch that. Try again, or type it below.",
    "hi": "समझ नहीं आया, फिर से बोलेंगे? या नीचे लिख दीजिए।",
    "ta": "சரியாகக் கேட்கவில்லை. மீண்டும் சொல்வீர்களா? அல்லது கீழே எழுதுங்கள்.",
    "mr": "नीट ऐकू आलं नाही, पुन्हा सांगाल? किंवा खाली लिहा.",
    "bn": "ঠিক শুনতে পাইনি, আবার বলবেন? অথবা নিচে লিখুন।",
}

CHOICE_PROMPTS = {
    "en": "Which one did you mean?",
    "hi": "आप इनमें से किसके बारे में पूछ रहे हैं?",
    "ta": "இவற்றில் எதைப் பற்றிக் கேட்கிறீர்கள்?",
    "mr": "तुम्ही यापैकी कशाबद्दल विचारताय?",
    "bn": "এগুলোর মধ্যে কোনটার কথা বলছেন?",
}

RECHECK_ALSO = {
    "en": "The text also says:",
    "hi": "पाठ में यह भी कहा गया है:",
    "ta": "பாடத்தில் இதுவும் சொல்லப்பட்டுள்ளது:",
    "mr": "मजकुरात हेही सांगितलं आहे:",
    "bn": "লেখায় এটাও বলা আছে:",
}

RECHECK_ALL_COVERED = {
    "en": "That covers the main points of this part.",
    "hi": "इस हिस्से की मुख्य बातें आपने कह दीं।",
    "ta": "இந்தப் பகுதியின் முக்கியக் கருத்துகளை நீங்கள் சொல்லிவிட்டீர்கள்.",
    "mr": "या भागातले मुख्य मुद्दे तुम्ही सांगितले.",
    "bn": "এই অংশের মূল কথাগুলো আপনি বলে দিয়েছেন।",
}

RECHECK_GIST = {
    "en": "You've got the gist of it.",
    "hi": "आपने बात का सार पकड़ लिया है।",
    "ta": "நீங்கள் சாரத்தைப் பிடித்துவிட்டீர்கள்.",
    "mr": "तुम्ही मुद्द्याचा सार पकडला आहे.",
    "bn": "আপনি মূল ভাবটা ধরেছেন।",
}

DEICTIC = (
    "this", "that", "it", "these", "those", "what's this", "what's that", "what is this", "meaning",
    "ye", "yeh", "yah", "ya", "woh", "wo", "vo", "voh", "iska", "uska", "ise", "use", "isme", "isse",
    "ये", "यह", "वो", "वह", "इसका", "उसका", "इसे", "उसे", "इसमें", "इसमे", "मतलब",
    "இது", "அது", "இதன்", "இதை", "அதை", "இதுக்கு", "அர்த்தம்", "idhu", "adhu", "ithu", "athu",
    "हे", "ते", "हा", "ही", "याचा", "अर्थ",
    "এটা", "ওটা", "এই", "ওই", "এটার", "মানে", "eta", "ota",
)


def _words(text: str) -> list[str]:
    return normalize(text).split()


def _matches_command(utterance: str, phrases: tuple[str, ...]) -> bool:
    norm = normalize(utterance)
    if not norm:
        return False
    count = len(norm.split())
    for phrase in phrases:
        p = normalize(phrase)
        if re.search(rf"(?<!\S){re.escape(p)}(?!\S)", norm) and count <= len(p.split()) + MAX_COMMAND_EXTRA_WORDS:
            return True
    return False


def is_noise(utterance: str) -> bool:
    words = [w for w in _words(utterance) if w not in FILLERS]
    return not words or sum(len(w) for w in words) < 2


def is_resume(utterance: str) -> bool:
    return _matches_command(utterance, RESUME) and not is_simpler(utterance)


def is_simpler(utterance: str) -> bool:
    return _matches_command(utterance, SIMPLER)


def is_skip(utterance: str) -> bool:
    return _matches_command(utterance, SKIP)


def is_deictic(utterance: str) -> bool:
    words = set(_words(utterance))
    norm = normalize(utterance)
    return any((d in words) if " " not in d else (d in norm) for d in DEICTIC)


def explain_lang(think_lang: str, explain_mode: str) -> str:
    return "en" if explain_mode == "english" else think_lang


def message(table: dict[str, str], lang: str) -> str:
    return table.get(lang, table["en"])
