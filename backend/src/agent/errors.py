import json
import re


def _try_parse_json(text: str) -> dict | None:
    if not text or not text.strip().startswith("{"):
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def _retry_hint_from_google(data: dict) -> str:
    for detail in data.get("error", {}).get("details") or []:
        if detail.get("@type", "").endswith("RetryInfo"):
            delay = detail.get("retryDelay", "")
            if delay:
                secs = delay.rstrip("s").strip()
                if secs.isdigit():
                    return f" Try again in about {secs} seconds."
    match = re.search(r"retry in ([\d.]+)s", data.get("error", {}).get("message", ""), re.I)
    if match:
        secs = int(float(match.group(1)))
        return f" Try again in about {secs} seconds."
    return ""


def format_google_error(status_code: int, body: str) -> str:
    data = _try_parse_json(body)
    if data and "error" in data:
        err = data["error"]
        status = err.get("status", "")
        message = (err.get("message") or "").strip()
        retry = _retry_hint_from_google(data)

        if status_code == 429 or status == "RESOURCE_EXHAUSTED":
            model = "this model"
            for detail in err.get("details") or []:
                for v in detail.get("violations") or []:
                    dims = v.get("quotaDimensions") or {}
                    if dims.get("model"):
                        model = dims["model"]
                        break
            return (
                f"Google Gemini quota exceeded for {model}.\n\n"
                "Your API key hit the free-tier or project rate limit. To fix it:\n"
                "• Open Settings and switch provider (Anthropic/OpenAI) or pick another Gemini model\n"
                "• Wait for the quota to reset, then retry\n"
                "• Enable billing in Google AI Studio: https://ai.google.dev\n"
                f"{retry}"
            ).strip()

        if status_code in (401, 403) or status in ("UNAUTHENTICATED", "PERMISSION_DENIED"):
            return (
                "Google Gemini rejected your API key (invalid or missing permissions).\n"
                "Check the key in Settings → AI Agent and ensure the Generative Language API is enabled."
            )

        if status_code == 404 or status == "NOT_FOUND":
            return (
                f"Gemini model not found or not available for your API key.\n"
                f"Pick another model in Settings (e.g. gemini-2.5-flash).{retry}"
            )

        if message:
            first_line = message.split("\n")[0].strip()
            return f"Google Gemini error: {first_line}{retry}"

    if status_code == 429:
        return (
            "Google Gemini rate limit reached. Wait a minute, switch model in Settings, "
            "or use another AI provider."
        )
    return f"Google Gemini API error (HTTP {status_code}). Check Settings → AI Agent."


def format_openai_error(status_code: int, body: str) -> str:
    data = _try_parse_json(body)
    if data and "error" in data:
        err = data["error"]
        message = (err.get("message") or err.get("code") or "").strip()
        err_type = err.get("type", "")

        if status_code == 429 or err_type == "insufficient_quota":
            return (
                "OpenAI quota or rate limit exceeded.\n\n"
                "Add billing at https://platform.openai.com or switch to another provider in Settings."
            )
        if status_code in (401, 403):
            return "OpenAI API key is invalid or unauthorized. Update it in Settings → AI Agent."
        if message:
            return f"OpenAI error: {message.split(chr(10))[0]}"

    return f"OpenAI API error (HTTP {status_code}). Check Settings → AI Agent."


def format_anthropic_error(status_code: int, body: str) -> str:
    data = _try_parse_json(body)
    if data and "error" in data:
        err = data["error"]
        message = (err.get("message") or err.get("type") or "").strip()

        if status_code == 429:
            return (
                "Anthropic rate limit exceeded. Wait a moment and retry, "
                "or switch provider in Settings."
            )
        if status_code in (401, 403):
            return "Anthropic API key is invalid. Update it in Settings → AI Agent."
        if message:
            return f"Anthropic error: {message.split(chr(10))[0]}"

    return f"Anthropic API error (HTTP {status_code}). Check Settings → AI Agent."


def format_provider_error(provider: str, status_code: int, body: str) -> str:
    if provider == "google":
        return format_google_error(status_code, body)
    if provider == "openai":
        return format_openai_error(status_code, body)
    if provider == "anthropic":
        return format_anthropic_error(status_code, body)
    return f"AI provider error (HTTP {status_code})."
