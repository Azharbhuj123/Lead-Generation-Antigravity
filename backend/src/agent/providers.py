import json

import requests

from src.data.settings_catalog import AI_AGENTS


def resolve_ai_config(
    settings: dict | None,
    provider: str | None = None,
    model: str | None = None,
) -> tuple[str, str, str, int]:
    settings = settings or {}
    prov = (provider or settings.get("ai_provider") or "anthropic").strip().lower()
    agent = AI_AGENTS.get(prov)
    if not agent:
        raise ValueError(f"Unknown AI provider: {prov}")

    api_key = (settings.get(agent["key_field"]) or "").strip()
    if not api_key:
        raise RuntimeError(
            f"{agent['label']} API key not configured. "
            "Add your key in Settings → AI Agent."
        )

    mdl = (model or settings.get("ai_model") or agent["default_model"]).strip()
    try:
        max_tokens = int(settings.get("ai_max_tokens") or 1200)
    except (TypeError, ValueError):
        max_tokens = 1200
    return prov, mdl, api_key, max_tokens


def ai_configured(settings: dict | None, provider: str | None = None) -> bool:
    try:
        resolve_ai_config(settings, provider)
        return True
    except (RuntimeError, ValueError):
        return False


def _anthropic_complete(prompt: str, api_key: str, model: str, max_tokens: int) -> str:
    res = requests.post(
        "https://api.anthropic.com/v1/messages",
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": model,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=120,
    )
    if not res.ok:
        raise RuntimeError(res.text or f"Anthropic API error ({res.status_code})")
    data = res.json()
    for block in data.get("content") or []:
        if block.get("type") == "text":
            return block.get("text") or ""
    return "No response."


def _openai_complete(prompt: str, api_key: str, model: str, max_tokens: int) -> str:
    res = requests.post(
        "https://api.openai.com/v1/chat/completions",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        json={
            "model": model,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=120,
    )
    if not res.ok:
        raise RuntimeError(res.text or f"OpenAI API error ({res.status_code})")
    data = res.json()
    choices = data.get("choices") or []
    if choices:
        return choices[0].get("message", {}).get("content") or ""
    return "No response."


def _google_complete(prompt: str, api_key: str, model: str, max_tokens: int) -> str:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )
    res = requests.post(
        url,
        headers={"Content-Type": "application/json"},
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"maxOutputTokens": max_tokens},
        },
        timeout=120,
    )
    if not res.ok:
        raise RuntimeError(res.text or f"Google Gemini API error ({res.status_code})")
    data = res.json()
    candidates = data.get("candidates") or []
    if not candidates:
        return "No response."
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(p.get("text", "") for p in parts) or "No response."


def complete(
    prompt: str,
    settings: dict | None,
    provider: str | None = None,
    model: str | None = None,
    max_tokens: int | None = None,
) -> str:
    prov, mdl, api_key, default_max = resolve_ai_config(settings, provider, model)
    tokens = max_tokens or default_max
    if prov == "anthropic":
        return _anthropic_complete(prompt, api_key, mdl, tokens)
    if prov == "openai":
        return _openai_complete(prompt, api_key, mdl, tokens)
    if prov == "google":
        return _google_complete(prompt, api_key, mdl, tokens)
    raise ValueError(f"Unsupported provider: {prov}")


def complete_json(
    prompt: str,
    settings: dict | None,
    provider: str | None = None,
    model: str | None = None,
    max_tokens: int | None = None,
):
    text = complete(prompt, settings, provider, model, max_tokens)
    clean = text.replace("```json", "").replace("```", "").strip()
    return json.loads(clean)
