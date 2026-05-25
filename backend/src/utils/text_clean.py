"""Convert scraped HTML job descriptions to readable plain text."""

from __future__ import annotations

import re
from html import unescape

_TAG_RE = re.compile(r"<[^>]+>")
_SCRIPT_STYLE_RE = re.compile(
    r"<(script|style)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL
)


def html_to_plain_text(value: str | None, *, max_length: int | None = None) -> str:
    if not value:
        return ""
    text = str(value).strip()
    if not text:
        return ""

    if "<" not in text or ">" not in text:
        return _truncate(text, max_length)

    text = unescape(text)
    text = _SCRIPT_STYLE_RE.sub("", text)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<hr\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"</(p|div|h[1-6]|li|tr|blockquote)>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<li[^>]*>", "• ", text, flags=re.IGNORECASE)
    text = _TAG_RE.sub("", text)
    text = unescape(text)

    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    text = "\n".join(line for line in lines if line)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return _truncate(text, max_length)


def _truncate(text: str, max_length: int | None) -> str:
    if max_length is not None and len(text) > max_length:
        return text[: max_length - 1].rstrip() + "…"
    return text
