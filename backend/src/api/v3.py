from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.agent.actions import run_action
from src.agent.providers import ai_configured, list_google_models
from src.config import APP_VERSION
from src.data.settings_catalog import AI_AGENTS
from src.services.dashboard_service import build_dashboard
from src.utils.database import Database

router = APIRouter(prefix="/api/v3", tags=["v3"])


def _db():
    return Database()


class SettingsUpdate(BaseModel):
    ai_provider: Optional[str] = None
    ai_model: Optional[str] = None
    ai_max_tokens: Optional[str] = None
    scrape_ui_max_keywords: Optional[str] = None
    google_sheet_id: Optional[str] = None
    notification_email: Optional[str] = None
    gmail_user: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    google_api_key: Optional[str] = None
    telegram_bot_token: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    slack_webhook_url: Optional[str] = None
    gmail_app_password: Optional[str] = None


class AiRunRequest(BaseModel):
    action: str = Field(
        ...,
        description="daily_brief | lead_scoring | outreach_message | content_generate | content_ideas | offer_positioning | weekly_analysis",
    )
    payload: dict[str, Any] = Field(default_factory=dict)
    provider: Optional[str] = None
    model: Optional[str] = None


@router.get("/health")
def v3_health():
    db = _db()
    try:
        settings = db.get_runtime_settings()
        provider = settings.get("ai_provider") or "anthropic"
        return {
            "status": "ok",
            "version": APP_VERSION,
            "ai_ready": ai_configured(settings, provider),
            "ai_provider": provider,
            "ai_model": settings.get("ai_model") or "",
        }
    finally:
        db.close()


@router.get("/agents")
def list_agents():
    agents = []
    for pid, meta in AI_AGENTS.items():
        agents.append(
            {
                "id": pid,
                "label": meta["label"],
                "default_model": meta["default_model"],
                "models": meta["models"],
                "key_field": meta["key_field"],
                "free_tier_note": meta.get("free_tier_note"),
            }
        )
    return {"agents": agents}


@router.get("/google/models")
def google_models_live():
    """List Gemini models available for the saved Google API key (Settings UI)."""
    db = _db()
    try:
        settings = db.get_runtime_settings()
        api_key = (settings.get("google_api_key") or "").strip()
        if not api_key:
            raise HTTPException(
                status_code=400,
                detail="Save a Google API key in Settings first.",
            )
        try:
            models = list_google_models(api_key)
        except RuntimeError as e:
            raise HTTPException(status_code=502, detail=str(e)) from e
        return {"models": models, "source": "google_api"}
    finally:
        db.close()


@router.get("/settings")
def get_settings():
    db = _db()
    try:
        public = db.get_settings_public_view()
        settings = db.get_runtime_settings()
        provider = settings.get("ai_provider") or "anthropic"
        return {
            "version": APP_VERSION,
            "settings": public,
            "ai_ready": ai_configured(settings, provider),
            "active_provider": provider,
            "active_model": settings.get("ai_model") or "",
        }
    finally:
        db.close()


@router.put("/settings")
def put_settings(body: SettingsUpdate):
    db = _db()
    try:
        updates = {
            k: v
            for k, v in body.model_dump(exclude_unset=True).items()
            if v is not None
        }
        try:
            public = db.update_settings_bulk(updates)
        except RuntimeError as e:
            raise HTTPException(status_code=500, detail=str(e)) from e
        settings = db.get_runtime_settings()
        provider = settings.get("ai_provider") or "anthropic"
        return {
            "ok": True,
            "settings": public,
            "ai_ready": ai_configured(settings, provider),
            "active_provider": provider,
            "active_model": settings.get("ai_model") or "",
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    finally:
        db.close()


@router.get("/workspace")
def get_workspace():
    db = _db()
    try:
        snapshot = db.get_workspace_snapshot()
        return {"version": APP_VERSION, **snapshot}
    finally:
        db.close()


@router.get("/dashboard")
def get_dashboard():
    db = _db()
    try:
        workspace = db.get_workspace_snapshot()
        return build_dashboard(workspace)
    finally:
        db.close()


@router.post("/ai/run")
def ai_run(body: AiRunRequest):
    db = _db()
    try:
        settings = db.get_runtime_settings()
        provider = body.provider or settings.get("ai_provider") or "anthropic"
        if not ai_configured(settings, provider):
            raise HTTPException(
                status_code=503,
                detail=(
                    f"AI agent not configured for {provider}. "
                    "Add your API key in Settings."
                ),
            )

        workspace = db.get_workspace_snapshot()
        try:
            result = run_action(
                body.action,
                body.payload,
                workspace,
                settings=settings,
                provider=body.provider,
                model=body.model,
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        except RuntimeError as e:
            raise HTTPException(status_code=502, detail=str(e)) from e

        if body.action == "content_ideas" and result.get("type") == "json":
            created = db.add_content_ideas_batch(result["content"], source="ai")
            return {
                "action": body.action,
                "type": "json",
                "content": created,
                "persisted": True,
                "provider": provider,
                "model": body.model or settings.get("ai_model"),
            }

        return {
            "action": body.action,
            **result,
            "persisted": False,
            "provider": provider,
            "model": body.model or settings.get("ai_model"),
        }
    finally:
        db.close()
