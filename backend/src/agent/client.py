import json

import requests

from src.config import (
    AI_MAX_TOKENS_DEFAULT,
    ANTHROPIC_API_KEY,
    ANTHROPIC_MODEL,
)


def ai_configured() -> bool:
    return bool(ANTHROPIC_API_KEY and ANTHROPIC_API_KEY.strip())


def complete(prompt: str, max_tokens: int | None = None) -> str:
    if not ai_configured():
        raise RuntimeError(
            "Anthropic API key not configured. Set ANTHROPIC_API_KEY in backend/.env"
        )

    res = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "Content-Type": "application/json",
            "x-api-key": ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": ANTHROPIC_MODEL,
            "max_tokens": max_tokens or AI_MAX_TOKENS_DEFAULT,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=120,
    )

    if not res.ok:
        raise RuntimeError(res.text or f"Anthropic API error ({res.status_code})")

    data = res.json()
    blocks = data.get("content") or []
    for block in blocks:
        if block.get("type") == "text":
            return block.get("text") or ""
    return "No response."


def complete_json(prompt: str, max_tokens: int | None = None):
    text = complete(prompt, max_tokens=max_tokens)
    clean = text.replace("```json", "").replace("```", "").strip()
    return json.loads(clean)
