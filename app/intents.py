"""Carry-on phrases ("understood, thanks", "theek hai shukriya", "புரிஞ்சுது") that mean "go back to
reading", not a question. The browser checks these too (web/intents.js); this is the server's
safety net, so such a phrase never reaches the model or comes back as an empty answer card.

A real question that contains these words is still a question: anything with a question mark,
a question word or a negation, or any word left that isn't a filler once they are removed.
"""

import re
import unicodedata

RESUME_PHRASES = (
    # English
    "ok", "okay", "okey", "k", "got it", "gotcha", "continue", "go on", "carry on", "resume", "next",
    "done", "fine", "understood", "understand", "i understand", "i understood", "makes sense",
    "that makes sense", "alright", "all right", "cool", "great", "nice", "perfect", "clear", "yes",
    "yeah", "yep", "sure", "i see", "noted", "let's continue", "lets continue", "move on",
    "i get it", "get it", "can we continue", "please continue", "no thanks", "no thank you",
    # Hindi, romanised and Devanagari
    "theek hai", "thik hai", "theek h", "thik h", "theek", "thik", "samajh gaya", "samajh gayi",
    "samajh gai", "samajh aa gaya", "samajh aaya", "samjh gaya", "samjh gayi", "samjha", "samjhi",
    "aage chalo", "aage badho", "aage", "chalo", "accha", "achha", "acha", "haan", "ha", "bas",
    "ठीक है", "ठीक", "समझ गया", "समझ गई", "समझ गयी", "समझ आ गया", "आगे चलो", "आगे बढ़ो", "आगे",
    "चलो", "अच्छा", "ओके", "हाँ", "हां",
    # Tamil
    "சரி", "புரிஞ்சுது", "புரிந்தது", "புரிஞ்சிது", "புரிஞ்சது", "தொடருங்கள்", "தொடரு", "ஓகே",
    "sari", "seri", "purinjidhu", "purinjithu", "purinjuthu", "purinjiduchu", "purinjudhu",
    "puriñjidhu", "puriñjithu",
    # Telugu
    "sare", "సరే", "ardham ayyindi", "ardhamayyindi", "ardhamaindi", "ardham aindi",
    "అర్థమైంది", "అర్థం అయింది", "konasaginchu", "కొనసాగించు", "konasagandi", "కొనసాగండి",
    # Marathi
    "ठीक आहे", "समजलं", "समजले", "पुढे चला", "चला",
    # Bengali
    "ঠিক আছে", "বুঝেছি", "বুঝলাম", "এগিয়ে চলো", "চলো", "ওকে",
)

THANKS_PHRASES = (
    "thanks", "thank you", "thankyou", "thanku", "thank u", "thx", "ty", "thanks a lot", "many thanks",
    "shukriya", "shukria", "dhanyavaad", "dhanyavad", "dhanyawad", "शुक्रिया", "धन्यवाद",
    "nandri", "nanri", "நன்றி", "dhanyavadalu", "ధన్యవాదాలు", "thanks andi", "ধন্যবাদ",
)

FILLERS = frozenset({
    "uh", "um", "umm", "hmm", "hm", "ah", "so", "and", "very", "much", "ji", "sir", "maam", "madam",
    "bhai", "yaar", "now", "then", "please", "हम्म", "जी", "ம்ம்", "andi", "అండి",
    "it", "that", "this", "reading", "a", "lot", "you", "i", "we", "the", "one",
})

QUESTION_WORDS = frozenset({
    "what", "why", "how", "when", "where", "which", "who", "whom", "whose", "explain", "meaning",
    "mean", "means", "but", "kya", "kyu", "kyun", "kyon", "kaise", "kab", "kahan", "kaun", "kiska",
    "matlab", "batao", "samjhao", "क्या", "क्यों", "कैसे", "कब", "कहाँ", "कौन", "मतलब", "बताओ",
    "enna", "yen", "eppadi", "ethu", "என்ன", "ஏன்", "எப்படி", "எது", "emiti", "enti", "endhuku",
    "ela", "ఏమిటి", "ఎందుకు", "ఎలా", "ఏంటి", "काय", "का", "कसे", "কি", "কেন", "কীভাবে",
})

# "I don't understand", "samajh nahi aaya", "புரியல" are the opposite of carry on.
NEGATIONS = frozenset({
    "not", "dont", "don", "didn", "didnt", "doesn", "cannot", "couldn", "isn", "t", "nahi", "nahin",
    "nhi", "na", "नहीं", "नही", "ना", "illa", "illai", "இல்லை", "puriyala", "puriyale", "புரியல",
    "புரியவில்லை", "ledu", "kaledu", "లేదు", "కాలేదు", "नाही", "না", "still", "confused", "lost",
})

# Nothing but fillers may be left over: "ok inflation" or "nice example" is a question.
MAX_EXTRA_WORDS = 0


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text or "").replace("‌", "").replace("‍", "").lower()
    text = "".join(ch if ch.isalnum() or ch.isspace() or unicodedata.category(ch).startswith("M") else " " for ch in text)
    return re.sub(r"\s+", " ", text).strip()


def _prepare(phrases: tuple[str, ...]) -> tuple[str, ...]:
    return tuple(sorted({normalize(p) for p in phrases if normalize(p)}, key=len, reverse=True))


_RESUME = _prepare(RESUME_PHRASES)
_THANKS = _prepare(THANKS_PHRASES)


def _strip(rest: str, phrases: tuple[str, ...]) -> tuple[str, bool]:
    found = False
    for phrase in phrases:
        while f" {phrase} " in rest:
            rest = rest.replace(f" {phrase} ", " ", 1)
            found = True
    return rest, found


def is_resume(text: str) -> bool:
    """True when the utterance only says "carry on" (with thanks, fillers, at most two other words)."""
    if "?" in (text or "") or "？" in (text or ""):
        return False
    norm = normalize(text)
    if not norm:
        return False
    if any(word in QUESTION_WORDS or word in NEGATIONS for word in norm.split()):
        return False
    rest, resumed = _strip(f" {norm} ", _RESUME)
    rest, thanked = _strip(rest, _THANKS)
    if not (resumed or thanked):
        return False
    left = [w for w in rest.split() if w not in FILLERS]
    return len(left) <= MAX_EXTRA_WORDS
