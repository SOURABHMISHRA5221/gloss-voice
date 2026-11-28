"""Sample passages written for this project, free to publish with the repo."""

SAMPLES: tuple[dict, ...] = (
    {
        "id": "rbi-emi-hi",
        "title": "RBI की नीति और आपकी EMI",
        "lang": "hi",
        "blurb": "Hindi / Hinglish · personal finance · 12 sentences",
        "text": """# repo rate से आपकी EMI तक
भारतीय रिज़र्व बैंक (RBI) की Monetary Policy Committee हर दो महीने में बैठक करती है।
इस बार committee ने repo rate को 6.5% पर ही बनाए रखा।
जब repo rate बढ़ता है, तो बैंकों के लिए पैसा जुटाना महंगा हो जाता है।
फिर बैंक home loan और car loan की ब्याज दरें भी बढ़ा देते हैं।
इसका सीधा असर आपकी EMI पर पड़ता है, जो हर महीने कुछ सौ रुपये बढ़ सकती है।
RBI ऐसा आमतौर पर तब करता है जब inflation लगातार ऊँचा बना रहे।
# महंगाई और आपकी बचत
अगर retail inflation 6% से ऊपर टिक जाए, तो MPC अक्सर सख़्त रुख अपनाती है।
50 basis points की बढ़ोतरी सुनने में छोटी लगती है, लेकिन 20 साल के loan पर इसका असर बड़ा होता है।
दूसरी तरफ़, fixed deposit पर मिलने वाला ब्याज भी धीरे-धीरे बढ़ता है।
अगर आपकी FD का ब्याज inflation से कम है, तो आपकी बचत की असली कीमत घट रही है।
इसीलिए कई युवा लंबी अवधि के लिए SIP के ज़रिए equity mutual fund चुनते हैं।
फिर भी, market risk समझे बिना कोई बड़ा फ़ैसला न लें।
""",
    },
    {
        "id": "index-funds-en",
        "title": "Index funds are having a moment",
        "lang": "en",
        "blurb": "English · business news · 12 sentences",
        "text": """# Why small investors are going passive
Monthly SIP inflows into mutual funds keep setting records, and a growing share is going to passive index funds.
An index fund simply copies a benchmark such as the Nifty 50 instead of picking stocks.
Because no star manager is paid to pick winners, the expense ratio is usually far lower.
Over twenty years, a gap of one percentage point in fees can eat a large slice of your final corpus, thanks to compounding.
First-time investors also like that the NAV moves with the market they already hear about on the news.
Critics warn that buying the whole market means you also own its weakest companies.
# What the numbers hide
Past returns of an index do not guarantee future returns, especially after a long bull run.
Tracking error, the gap between a fund and its index, varies from one fund house to another.
Many investors also confuse a direct plan with a regular plan, which pays a distributor commission.
The difference looks tiny on paper but adds up over a decade.
Analysts suggest checking the expense ratio, tracking error and fund size before investing.
For most salaried beginners, a simple monthly SIP is easier to stick with than trying to time the market.
""",
    },
)


def get_sample(sample_id: str) -> dict | None:
    return next((s for s in SAMPLES if s["id"] == sample_id), None)
