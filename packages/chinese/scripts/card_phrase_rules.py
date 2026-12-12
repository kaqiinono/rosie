"""Rules shared by the flash-card audit and enrichment CLI."""

# 《大象的耳朵》中的叹词可以单独成句。
NO_COMPOUND_REQUIRED = {"g2b::咦"}


def phrase_text(item: object) -> str:
    text = item.get("text") if isinstance(item, dict) else item
    return text.strip() if isinstance(text, str) else ""


def valid_example(char: str, phrase: str) -> bool:
    han_count = sum("\u3400" <= glyph <= "\u9fff" for glyph in phrase)
    return han_count > 1 and char in phrase and phrase not in {"的人", "读轻声"}
