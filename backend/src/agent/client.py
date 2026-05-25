"""Legacy shim — v3 uses agent.providers with DB-backed settings."""

from src.agent.providers import ai_configured as _ai_configured
from src.agent.providers import complete as _complete
from src.agent.providers import complete_json as _complete_json
from src.config import ANTHROPIC_API_KEY, ANTHROPIC_MODEL, AI_MAX_TOKENS_DEFAULT


def _env_settings() -> dict:
    return {
        "ai_provider": "anthropic",
        "ai_model": ANTHROPIC_MODEL,
        "ai_max_tokens": str(AI_MAX_TOKENS_DEFAULT),
        "anthropic_api_key": ANTHROPIC_API_KEY or "",
    }


def ai_configured() -> bool:
    return _ai_configured(_env_settings(), "anthropic")


def complete(prompt: str, max_tokens: int | None = None) -> str:
    return _complete(prompt, _env_settings(), max_tokens=max_tokens)


def complete_json(prompt: str, max_tokens: int | None = None):
    return _complete_json(prompt, _env_settings(), max_tokens=max_tokens)
