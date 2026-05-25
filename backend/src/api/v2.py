from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from src.agent.actions import run_action
from src.agent.providers import ai_configured
from src.config import APP_VERSION
from src.services.dashboard_service import build_dashboard
from src.utils.database import Database

router = APIRouter(prefix="/api/v2", tags=["v2"])


def _db():
    return Database()


class OutreachCreate(BaseModel):
    name: str
    channel: str
    status: str = "Sent"
    note: str = ""


class OfferCreate(BaseModel):
    name: str
    who: str = ""
    outcome: str = ""
    price: float = 0
    type: str = "One-time"
    featured: bool = False


class KpiUpdate(BaseModel):
    target: Optional[float] = None
    actual: Optional[float] = None


class WeeklyNoteCreate(BaseModel):
    text: str


class ContentIdeaCreate(BaseModel):
    text: str
    format: str = "LinkedIn post"


class AiRunRequest(BaseModel):
    action: str = Field(
        ...,
        description="daily_brief | lead_scoring | outreach_message | content_generate | content_ideas | offer_positioning | weekly_analysis",
    )
    payload: dict[str, Any] = Field(default_factory=dict)


@router.get("/health")
def v2_health():
    db = _db()
    try:
        settings = db.get_runtime_settings()
        provider = settings.get("ai_provider") or "anthropic"
        return {
            "status": "ok",
            "version": APP_VERSION,
            "ai_ready": ai_configured(settings, provider),
        }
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


@router.post("/outreach", status_code=201)
def create_outreach(body: OutreachCreate):
    db = _db()
    try:
        entry = db.add_outreach(body.model_dump())
        return entry
    finally:
        db.close()


@router.delete("/outreach/{entry_id}")
def remove_outreach(entry_id: int):
    db = _db()
    try:
        if not db.delete_outreach(entry_id):
            raise HTTPException(status_code=404, detail="Outreach entry not found")
        return {"ok": True}
    finally:
        db.close()


@router.post("/offers", status_code=201)
def create_offer(body: OfferCreate):
    db = _db()
    try:
        return db.add_offer(body.model_dump())
    finally:
        db.close()


@router.delete("/offers/{offer_id}")
def remove_offer(offer_id: int):
    db = _db()
    try:
        if not db.delete_offer(offer_id):
            raise HTTPException(status_code=404, detail="Offer not found")
        return {"ok": True}
    finally:
        db.close()


@router.patch("/kpis/{key}")
def patch_kpi(key: str, body: KpiUpdate):
    db = _db()
    try:
        updated = db.update_kpi(
            key,
            target=body.target if body.target is not None else None,
            actual=body.actual if body.actual is not None else None,
        )
        return {"key": key, **updated}
    finally:
        db.close()


@router.post("/weekly-notes", status_code=201)
def create_weekly_note(body: WeeklyNoteCreate):
    db = _db()
    try:
        if not body.text.strip():
            raise HTTPException(status_code=400, detail="Note text is required")
        return db.add_weekly_note(body.text)
    finally:
        db.close()


@router.post("/content-ideas", status_code=201)
def create_content_idea(body: ContentIdeaCreate):
    db = _db()
    try:
        if not body.text.strip():
            raise HTTPException(status_code=400, detail="Idea text is required")
        return db.add_content_idea(body.text.strip(), body.format)
    finally:
        db.close()


@router.delete("/content-ideas/{idea_id}")
def remove_content_idea(idea_id: int):
    db = _db()
    try:
        if not db.delete_content_idea(idea_id):
            raise HTTPException(status_code=404, detail="Content idea not found")
        return {"ok": True}
    finally:
        db.close()


@router.post("/ai/run")
def ai_run(body: AiRunRequest):
    db = _db()
    try:
        settings = db.get_runtime_settings()
        provider = settings.get("ai_provider") or "anthropic"
        if not ai_configured(settings, provider):
            raise HTTPException(
                status_code=503,
                detail="AI agent not configured. Add your API key in Settings.",
            )

        workspace = db.get_workspace_snapshot()
        try:
            result = run_action(
                body.action, body.payload, workspace, settings=settings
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
            }

        return {"action": body.action, **result, "persisted": False}
    finally:
        db.close()
