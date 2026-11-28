"""Catch model slips into the wrong Indian script ("ముఖ്യమో": Malayalam letters inside Telugu).

Only languages with their own script are checked. English, Romanised Hindi and the Latin part
of a mix are free to contain anything; Latin letters are always allowed (English terms are kept).
"""

from app.messages import mix_base

INDIC_BLOCK = (0x0900, 0x0DFF)  # Devanagari through Sinhala
SCRIPT_BLOCKS = {
    "hi": (0x0900, 0x097F),
    "mr": (0x0900, 0x097F),
    "bn": (0x0980, 0x09FF),
    "ta": (0x0B80, 0x0BFF),
    "te": (0x0C00, 0x0C7F),
}
SHARED_MARKS = {0x0964, 0x0965}  # danda and double danda are used by several scripts


def target_script(explain_lang: str, question_lang: str = "auto") -> str | None:
    """The language whose script answers must use, or None when it isn't checked."""
    if explain_lang == "mix":
        return mix_base(question_lang)
    return explain_lang if explain_lang in SCRIPT_BLOCKS else None


def has_foreign_script(text: str, script_lang: str | None) -> bool:
    if script_lang is None:
        return False
    low, high = SCRIPT_BLOCKS[script_lang]
    for ch in text:
        cp = ord(ch)
        if INDIC_BLOCK[0] <= cp <= INDIC_BLOCK[1] and not low <= cp <= high and cp not in SHARED_MARKS:
            return True
    return False
