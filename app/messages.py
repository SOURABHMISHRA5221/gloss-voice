"""Fixed phrases the server says itself, in every explanation language.

These never come from the model, so a model slip or injected text can't change them.
"""

CHOOSE = {
    "en": "Which one did you mean?",
    "hi": "आप इनमें से किसके बारे में पूछ रहे हैं?",
    "hi-Latn": "Aap inmein se kiske baare mein pooch rahe hain?",
    "ta": "இவற்றில் எதைப் பற்றிக் கேட்கிறீர்கள்?",
    "te": "వీటిలో దేని గురించి అడుగుతున్నారు?",
    "mr": "तुम्ही यापैकी कशाबद्दल विचारताय?",
    "bn": "এগুলোর মধ্যে কোনটার কথা বলছেন?",
}

NOT_IN_CONTENT = {
    "en": "I can only help with what you're reading. Ask me about a word or a line from it.",
    "hi": "मैं सिर्फ़ इसी पाठ में मदद कर सकता हूँ। इसके किसी शब्द या लाइन के बारे में पूछिए।",
    "hi-Latn": "Main sirf isi text mein madad kar sakta hoon. Iske kisi word ya line ke baare mein poochiye.",
    "ta": "நீங்கள் படிப்பதில் மட்டுமே உதவ முடியும். அதில் உள்ள ஒரு சொல் அல்லது வரியைப் பற்றிக் கேளுங்கள்.",
    "te": "మీరు చదువుతున్న దాని గురించే నేను సహాయం చేయగలను. అందులోని ఒక పదం లేదా వాక్యం గురించి అడగండి.",
    "mr": "मी फक्त याच मजकुरात मदत करू शकतो. यातल्या एखाद्या शब्दाबद्दल किंवा ओळीबद्दल विचारा.",
    "bn": "আমি শুধু এই লেখাটা নিয়েই সাহায্য করতে পারি। এর কোনো শব্দ বা লাইন নিয়ে জিজ্ঞেস করুন।",
}

RECHECK_ALSO = {
    "en": "The text also says:",
    "hi": "पाठ में यह भी कहा गया है:",
    "hi-Latn": "Text mein yeh bhi kaha gaya hai:",
    "ta": "பாடத்தில் இதுவும் சொல்லப்பட்டுள்ளது:",
    "te": "పాఠంలో ఇది కూడా ఉంది:",
    "mr": "मजकुरात हेही सांगितलं आहे:",
    "bn": "লেখায় এটাও বলা আছে:",
}

RECHECK_DIFFERENTLY = {
    "en": "The text puts this a little differently:",
    "hi": "पाठ इसे थोड़ा अलग तरह से कहता है:",
    "hi-Latn": "Text isse thoda alag tarah se kehta hai:",
    "ta": "பாடம் இதைக் கொஞ்சம் வேறு விதமாகச் சொல்கிறது:",
    "te": "పాఠం దీన్ని కొంచెం వేరేలా చెబుతుంది:",
    "mr": "मजकूर हे थोडं वेगळ्या पद्धतीने सांगतो:",
    "bn": "লেখাটা এটা একটু অন্যভাবে বলে:",
}

RECHECK_ALL_COVERED = {
    "en": "That covers the main points of this part.",
    "hi": "इस हिस्से की मुख्य बातें आपने कह दीं।",
    "hi-Latn": "Is hisse ki main baatein aapne keh di.",
    "ta": "இந்தப் பகுதியின் முக்கியக் கருத்துகளை நீங்கள் சொல்லிவிட்டீர்கள்.",
    "te": "ఈ భాగంలోని ముఖ్య విషయాలన్నీ మీరు చెప్పారు.",
    "mr": "या भागातले मुख्य मुद्दे तुम्ही सांगितले.",
    "bn": "এই অংশের মূল কথাগুলো আপনি বলে দিয়েছেন।",
}

RECHECK_GIST = {
    "en": "Thanks for putting it in your own words.",
    "hi": "अपने शब्दों में बताने के लिए शुक्रिया।",
    "hi-Latn": "Apne shabdon mein batane ke liye shukriya.",
    "ta": "உங்கள் சொந்த வார்த்தைகளில் சொன்னதற்கு நன்றி.",
    "te": "మీ మాటల్లో చెప్పినందుకు ధన్యవాదాలు.",
    "mr": "तुमच्या शब्दांत सांगितल्याबद्दल धन्यवाद.",
    "bn": "নিজের ভাষায় বলার জন্য ধন্যবাদ।",
}

_MIX_BASE = {"hi": "hi-Latn", "ta": "ta", "te": "te", "mr": "mr", "bn": "bn"}


def mix_base(question_lang: str) -> str:
    """The Indian language mixed with English in "mix" mode: the language they spoke, else Hindi."""
    return question_lang if question_lang in _MIX_BASE else "hi"


def say(table: dict[str, str], explain_lang: str, question_lang: str = "auto") -> str:
    key = _MIX_BASE[mix_base(question_lang)] if explain_lang == "mix" else explain_lang
    return table.get(key, table["en"])
