"""JSON stdin/stdout bridge for the Node.js API (scrape + AI)."""
from __future__ import annotations

import asyncio
import json
import sys
import traceback

from src.config import APP_VERSION, KEYWORDS, SCRAPE_INCLUDE_BARK, SCRAPE_UI_MAX_KEYWORDS
from src.utils.async_runner import ensure_windows_proactor_policy
from src.utils.database import Database
from src.workflow import run_workflow

ensure_windows_proactor_policy()


def _err(message: str, **extra) -> dict:
    return {"ok": False, "error": message, **extra}


async def _run_scrape(req: dict) -> dict:
    workspace_id = int(req["workspace_id"])
    keywords = req.get("keywords")
    max_keywords = req.get("max_keywords")
    if max_keywords is None and not keywords:
        db = Database(workspace_id)
        try:
            max_keywords = db.get_setting_int(
                "scrape_ui_max_keywords", SCRAPE_UI_MAX_KEYWORDS
            )
        finally:
            db.close()
    result = await run_workflow(
        max_keywords=max_keywords,
        keywords=keywords,
        workspace_id=workspace_id,
    )
    return {"ok": True, "result": result}


def _run_ai(req: dict) -> dict:
    from src.agent.runner import run_action
    from src.agent.client import ai_configured

    workspace_id = int(req["workspace_id"])
    body = req.get("payload") or {}
    action = body.get("action")
    payload = body.get("payload") or {}
    provider = body.get("provider")
    model = body.get("model")

    db = Database(workspace_id)
    try:
        settings = db.get_runtime_settings()
        use_provider = provider or settings.get("ai_provider") or "anthropic"
        if not ai_configured(settings, use_provider):
            return _err(
                f"AI agent not configured for {use_provider}. Add your API key in Settings."
            )

        workspace = db.get_workspace_snapshot()
        result = run_action(
            action,
            payload,
            workspace,
            settings=settings,
            provider=provider,
            model=model,
        )

        if action == "content_ideas" and result.get("type") == "json":
            created = db.add_content_ideas_batch(result["content"], source="ai")
            return {
                "ok": True,
                "action": action,
                "type": "json",
                "content": created,
                "persisted": True,
                "provider": use_provider,
                "model": model or settings.get("ai_model"),
            }

        return {
            "ok": True,
            "action": action,
            **result,
            "persisted": False,
            "provider": use_provider,
            "model": model or settings.get("ai_model"),
        }
    except ValueError as e:
        return _err(str(e))
    except RuntimeError as e:
        return _err(str(e))
    finally:
        db.close()


def _health() -> dict:
    from src.agent.client import ai_configured
    from src.api.app import check_scraper_dependencies

    dep_error = check_scraper_dependencies()
    return {
        "ok": True,
        "version": APP_VERSION,
        "scraper_ready": dep_error is None,
        "scraper_hint": dep_error,
        "ai_ready": ai_configured(),
        "keywords_count": len(KEYWORDS),
        "scrape_include_bark_default": SCRAPE_INCLUDE_BARK,
    }


def _keywords() -> dict:
    return {"ok": True, "keywords": KEYWORDS}


async def _dispatch(req: dict) -> dict:
    action = req.get("action")
    if action == "health":
        return _health()
    if action == "keywords":
        return _keywords()
    if action == "scrape":
        return await _run_scrape(req)
    if action == "ai":
        return _run_ai(req)
    return _err(f"Unknown action: {action}")


def main() -> None:
    try:
        raw = sys.stdin.read()
        req = json.loads(raw) if raw.strip() else {}
        out = asyncio.run(_dispatch(req))
    except Exception as e:
        out = _err(str(e), traceback=traceback.format_exc())
    sys.stdout.write(json.dumps(out))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
