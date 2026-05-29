from typing import Annotated, Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from src.agent.actions import run_action
from src.agent.providers import ai_configured
from src.auth.dependencies import get_current_user, get_tenant_db
from src.config import APP_VERSION
from src.services.dashboard_service import build_dashboard
from src.utils.database import Database

router = APIRouter(prefix="/api/v2", tags=["v2"])


class OutreachCreate(BaseModel):
    name: str
    channel: str
    status: str = "Sent"
    note: str = ""


class OutreachUpdate(BaseModel):
    name: Optional[str] = None
    channel: Optional[str] = None
    status: Optional[str] = None
    note: Optional[str] = None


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
def v2_health(db: Annotated[Database, Depends(get_tenant_db)]):
    settings = db.get_runtime_settings()
    provider = settings.get("ai_provider") or "anthropic"
    return {
        "status": "ok",
        "version": APP_VERSION,
        "ai_ready": ai_configured(settings, provider),
    }


@router.get("/workspace")
def get_workspace(
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    snapshot = db.get_workspace_snapshot()
    return {"version": APP_VERSION, **snapshot}


@router.get("/dashboard")
def get_dashboard(
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    workspace = db.get_workspace_snapshot()
    return build_dashboard(workspace)


@router.post("/outreach", status_code=201)
def create_outreach(
    body: OutreachCreate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    return db.add_outreach(body.model_dump())


@router.patch("/outreach/{entry_id}")
def patch_outreach(
    entry_id: int,
    body: OutreachUpdate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    updates = body.model_dump(exclude_unset=True)
    entry = db.update_outreach(entry_id, updates)
    if not entry:
        raise HTTPException(status_code=404, detail="Outreach entry not found")
    return entry


@router.delete("/outreach/{entry_id}")
def remove_outreach(
    entry_id: int,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    if not db.delete_outreach(entry_id):
        raise HTTPException(status_code=404, detail="Outreach entry not found")
    return {"ok": True}


@router.post("/offers", status_code=201)
def create_offer(
    body: OfferCreate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    return db.add_offer(body.model_dump())


@router.delete("/offers/{offer_id}")
def remove_offer(
    offer_id: int,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    if not db.delete_offer(offer_id):
        raise HTTPException(status_code=404, detail="Offer not found")
    return {"ok": True}


@router.patch("/kpis/{key}")
def patch_kpi(
    key: str,
    body: KpiUpdate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    updated = db.update_kpi(
        key,
        target=body.target if body.target is not None else None,
        actual=body.actual if body.actual is not None else None,
    )
    return {"key": key, **updated}


@router.post("/weekly-notes", status_code=201)
def create_weekly_note(
    body: WeeklyNoteCreate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="Note text is required")
    return db.add_weekly_note(body.text)


@router.post("/content-ideas", status_code=201)
def create_content_idea(
    body: ContentIdeaCreate,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="Idea text is required")
    return db.add_content_idea(body.text.strip(), body.format)


@router.delete("/content-ideas/{idea_id}")
def remove_content_idea(
    idea_id: int,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
    if not db.delete_content_idea(idea_id):
        raise HTTPException(status_code=404, detail="Content idea not found")
    return {"ok": True}


@router.post("/ai/run")
def ai_run(
    body: AiRunRequest,
    _user: Annotated[dict, Depends(get_current_user)],
    db: Annotated[Database, Depends(get_tenant_db)],
):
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
