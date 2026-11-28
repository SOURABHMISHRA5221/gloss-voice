"""Hard terms Gloss knows about, with topics and spoken spellings in Indian scripts.

Speech recognisers often write English jargon in the speaker's script ("रेपो रेट"), so each
term lists the spellings we expect to hear. Topics drive "where you get stuck" and hints.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Term:
    term: str
    topic: str
    aliases: tuple[str, ...] = ()


TOPICS: tuple[str, ...] = (
    "monetary-policy",
    "inflation",
    "loans-and-banking",
    "investing",
    "markets",
    "public-finance",
    "business",
    "general",
)

LEXICON: tuple[Term, ...] = (
    Term("repo rate", "monetary-policy", ("repo", "रेपो रेट", "रेपो दर", "रेपो", "ரெப்போ ரேட்", "ரெப்போ", "রেপো রেট", "রেপো", "రెపో రేటు", "రెపో రేట్", "రెపో")),
    Term("reverse repo rate", "monetary-policy", ("reverse repo", "रिवर्स रेपो", "ரிவர்ஸ் ரெப்போ", "রিভার্স রেপো")),
    Term("Monetary Policy Committee", "monetary-policy", ("MPC", "monetary policy", "मौद्रिक नीति समिति", "एमपीसी", "मौद्रिक नीति", "நாணயக் கொள்கைக் குழு", "எம்பிசி")),
    Term("RBI", "monetary-policy", ("Reserve Bank", "रिज़र्व बैंक", "रिजर्व बैंक", "आरबीआई", "ரிசர்வ் வங்கி", "ஆர்பிஐ", "রিজার্ভ ব্যাংক", "రిజర్వ్ బ్యాంక్", "ఆర్బీఐ", "ఆర్‌బీఐ")),
    Term("basis points", "monetary-policy", ("basis point", "bps", "बेसिस पॉइंट", "बेसिस पॉइंट्स", "அடிப்படைப் புள்ளி", "பேசிஸ் பாயிண்ட்", "বেসিস পয়েন্ট")),
    Term("CRR", "monetary-policy", ("cash reserve ratio", "सीआरआर")),
    Term("liquidity", "monetary-policy", ("लिक्विडिटी", "तरलता", "பணப்புழக்கம்", "লিকুইডিটি")),
    Term("inflation", "inflation", ("retail inflation", "महंगाई", "महँगाई", "मुद्रास्फीति", "इन्फ्लेशन", "महागाई", "mehngai", "mahangai", "பணவீக்கம்", "இன்ஃப்ளேஷன்", "মুদ্রাস্ফীতি", "মূল্যস্ফীতি", "ద్రవ్యోల్బణ", "ధరల పెరుగుదల")),
    Term("CPI", "inflation", ("consumer price index", "सीपीआई", "உபயோகிப்பாளர் விலைக் குறியீடு")),
    Term("EMI", "loans-and-banking", ("ईएमआई", "இஎம்ஐ", "இ.எம்.ஐ", "ইএমআই", "ఈఎంఐ")),
    Term("home loan", "loans-and-banking", ("होम लोन", "गृह ऋण", "வீட்டுக் கடன்", "হোম লোন")),
    Term("fixed deposit", "loans-and-banking", ("FD", "एफडी", "फिक्स्ड डिपॉजिट", "நிலை வைப்பு", "எஃப்டி", "ফিক্সড ডিপোজিট", "ఫిక్స్‌డ్ డిపాజిట్", "ఫిక్స్డ్ డిపాజిట్", "ఎఫ్‌డీ", "ఎఫ్డీ")),
    Term("interest rate", "loans-and-banking", ("ब्याज दर", "வட்டி விகிதம்", "সুদের হার", "వడ్డీ రేటు", "వడ్డీ రేట్")),
    Term("interest", "loans-and-banking", ("ब्याज", "வட்டி", "সুদ", "వడ్డీ")),
    Term("simple interest", "loans-and-banking", ("साधारण ब्याज", "தனி வட்டி", "సాధారణ వడ్డీ", "సరళ వడ్డీ")),
    Term("savings", "loans-and-banking", ("बचत", "சேமிப்பு", "সঞ্চয়", "పొదుపు")),
    Term("savings account", "loans-and-banking", ("बचत खाता", "सेविंग्स अकाउंट", "சேமிப்புக் கணக்கு", "సేవింగ్స్ అకౌంట్", "పొదుపు ఖాతా")),
    Term("recurring deposit", "loans-and-banking", ("RD", "आरडी", "रेकरिंग डिपॉजिट", "தொடர் வைப்பு", "రికరింగ్ డిపాజిట్", "ఆర్డీ")),
    Term("emergency fund", "loans-and-banking", ("इमरजेंसी फंड", "आपातकालीन निधि", "அவசர நிதி", "అత్యవసర నిధి", "ఎమర్జెన్సీ ఫండ్")),
    Term("SIP", "investing", ("systematic investment plan", "एसआईपी", "எஸ்ஐபி", "எஸ்.ஐ.பி", "এসআইপি", "ఎస్ఐపీ")),
    Term("mutual fund", "investing", ("mutual funds", "म्यूचुअल फंड", "म्युचुअल फंड", "மியூச்சுவல் ஃபண்ட்", "மியூச்சுவல் ஃபண்டு", "মিউচুয়াল ফান্ড", "మ్యూచువల్ ఫండ్")),
    Term("equity", "investing", ("equity mutual fund", "इक्विटी", "ஈக்விட்டி", "ইকুইটি")),
    Term("NAV", "investing", ("net asset value", "एनएवी", "என்ஏவி", "என்.ஏ.வி")),
    Term("expense ratio", "investing", ("एक्सपेंस रेशियो", "खर्च अनुपात", "செலவு விகிதம்", "எக்ஸ்பென்ஸ் ரேஷியோ", "এক্সপেন্স রেশিও")),
    Term("index fund", "investing", ("index funds", "इंडेक्स फंड", "இண்டெக்ஸ் ஃபண்ட்", "ইনডেক্স ফান্ড")),
    Term("passive fund", "investing", ("passive", "पैसिव फंड", "பேசிவ் ஃபண்ட்")),
    Term("compounding", "investing", ("कंपाउंडिंग", "காம்பவுண்டிங்", "కాంపౌండింగ్")),
    Term("compound interest", "investing", ("चक्रवृद्धि ब्याज", "चक्रवृद्धि", "கூட்டு வட்டி", "চক্রবৃদ্ধি", "చక్రవడ్డీ", "చక్ర వడ్డీ")),
    Term("rule of 72", "investing", ("72 का नियम", "72 விதி", "72 నియమం", "రూల్ ఆఫ్ 72")),
    Term("real return", "investing", ("वास्तविक रिटर्न", "உண்மையான வருமானம்", "నిజమైన రాబడి", "రియల్ రిటర్న్")),
    Term("corpus", "investing", ("कॉर्पस", "கார்பஸ்")),
    Term("tracking error", "investing", ("ट्रैकिंग एरर", "டிராக்கிங் எரர்")),
    Term("direct plan", "investing", ("डायरेक्ट प्लान", "டைரக்ட் பிளான்")),
    Term("regular plan", "investing", ("रेगुलर प्लान", "ரெகுலர் பிளான்")),
    Term("fund house", "investing", ("AMC", "asset management company", "फंड हाउस")),
    Term("benchmark", "markets", ("बेंचमार्क", "பெஞ்ச்மார்க்")),
    Term("Nifty 50", "markets", ("Nifty", "निफ्टी", "நிஃப்டி", "নিফটি")),
    Term("Sensex", "markets", ("सेंसेक्स", "சென்செக்ஸ்", "সেনসেক্স")),
    Term("bull run", "markets", ("bull market", "बुल रन", "புல் ரன்")),
    Term("market risk", "markets", ("बाज़ार का जोखिम", "बाजार जोखिम", "சந்தை அபாயம்")),
    Term("bond yield", "markets", ("बॉन्ड यील्ड", "பாண்ட் ஈல்டு")),
    Term("GDP", "public-finance", ("जीडीपी", "सकल घरेलू उत्पाद", "ஜிடிபி", "ஜி.டி.பி", "জিডিপি")),
    Term("fiscal deficit", "public-finance", ("राजकोषीय घाटा", "फिस्कल डेफिसिट", "நிதிப் பற்றாக்குறை", "রাজকোষ ঘাটতি")),
    Term("GST", "public-finance", ("जीएसटी", "ஜிஎஸ்டி", "জিএসটি")),
    Term("distributor commission", "business", ("commission", "कमीशन", "கமிஷன்")),
    Term("revenue", "business", ("रेवेन्यू", "राजस्व", "வருவாய்")),
    Term("profit margin", "business", ("margin", "मार्जिन", "லாப வரம்பு")),
)
