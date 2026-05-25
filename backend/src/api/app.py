import asyncio
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from src.api.v2 import router as v2_router
from src.api.v3 import router as v3_router
from src.config import APP_VERSION, CORS_ORIGINS, KEYWORDS, SCRAPE_UI_MAX_KEYWORDS
from src.utils.database import Database
from src.utils.async_runner import ensure_windows_proactor_policy, run_playwright_workflow
from src.workflow import check_scraper_dependencies, run_workflow

if sys.platform == "win32":
    ensure_windows_proactor_policy()

_scrape_state: dict[str, Any] = {
    "running": False,
    "task": None,
    "last_error": None,
    "last_result": None,
    "started_at": None,
    "finished_at": None,
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        db = Database()
        purged = db.purge_expired_deleted()
        if purged:
            print(f"[startup] Purged {purged} lead(s) deleted over 24h ago.")
        db.close()
    except RuntimeError as e:
        print(f"\n[startup] Database configuration error:\n{e}\n")
        raise
    yield


app = FastAPI(title="Growth OS API", version=APP_VERSION, lifespan=lifespan)
app.include_router(v2_router)
app.include_router(v3_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LeadCreate(BaseModel):
    name: str
    role: str = ""
    stage: str = "New"
    value: float = 0
    notes: str = ""
    url: Optional[str] = None
    platform: Optional[str] = None
    title: Optional[str] = None
    company: Optional[str] = None
    description: Optional[str] = None
    ai_score: int = 0
    category: Optional[str] = None
    urgency: Optional[str] = None
    skills: Optional[str] = None
    budget_value: Optional[float] = None
    country: Optional[str] = None
    proposal_sent: Optional[str] = None
    follow_up: Optional[str] = None


class LeadUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    stage: Optional[str] = None
    value: Optional[float] = None
    notes: Optional[str] = None
    url: Optional[str] = None
    platform: Optional[str] = None
    title: Optional[str] = None
    company: Optional[str] = None
    description: Optional[str] = None
    ai_score: Optional[int] = None
    category: Optional[str] = None
    urgency: Optional[str] = None
    skills: Optional[str] = None
    budget_value: Optional[float] = None
    country: Optional[str] = None
    proposal_sent: Optional[str] = None
    follow_up: Optional[str] = None


class ScrapeRunBody(BaseModel):
    keywords: Optional[list[str]] = None
    max_keywords: Optional[int] = None


class ApproveLeadsBody(BaseModel):
    ids: list[int]


class ScrapeStatus(BaseModel):
    running: bool
    message: str
    new_leads: int = 0
    listings_seen: int = 0
    keywords_used: int = 0
    pending_leads: list[dict[str, Any]] = []
    pending_lead_ids: list[int] = []
    last_error: Optional[str] = None
    started_at: Optional[str] = None
    finished_at: Optional[str] = None


def _get_db():
    return Database()


def _scrape_keyword_default() -> int:
    try:
        db = _get_db()
        try:
            return db.get_setting_int(
                "scrape_ui_max_keywords", SCRAPE_UI_MAX_KEYWORDS
            )
        finally:
            db.close()
    except Exception:
        return SCRAPE_UI_MAX_KEYWORDS


def _build_scrape_status(message: Optional[str] = None) -> ScrapeStatus:
    result = _scrape_state.get("last_result") or {}
    running = _scrape_state["running"]
    default_kw = _scrape_keyword_default()

    if message is None:
        if running:
            kw = result.get("keywords_used") or default_kw
            message = f"Scraping RemoteOK & Bark ({kw} keywords each)…"
        elif _scrape_state.get("last_error"):
            message = f"Scrape failed: {_scrape_state['last_error']}"
        elif result:
            new = result.get("new_leads", 0)
            seen = result.get("listings_seen", 0)
            message = (
                f"Done — {new} new lead(s) saved ({seen} listings checked)."
                if new
                else f"Done — no new leads ({seen} listings checked)."
            )
        else:
            message = "Scraper is idle."

    return ScrapeStatus(
        running=running,
        message=message,
        new_leads=result.get("new_leads", 0),
        listings_seen=result.get("listings_seen", 0),
        keywords_used=result.get("keywords_used", 0),
        pending_leads=result.get("pending_leads", []),
        pending_lead_ids=result.get("pending_lead_ids", []),
        last_error=_scrape_state.get("last_error"),
        started_at=_scrape_state.get("started_at"),
        finished_at=_scrape_state.get("finished_at"),
    )


async def _run_scrape_job(
    max_keywords: int | None = None,
    keywords: list[str] | None = None,
):
    _scrape_state["running"] = True
    _scrape_state["last_error"] = None
    _scrape_state["last_result"] = None
    _scrape_state["started_at"] = datetime.now(timezone.utc).isoformat()
    _scrape_state["finished_at"] = None

    try:
        result = await run_playwright_workflow(
            run_workflow(
                max_keywords=max_keywords,
                keywords=keywords,
            )
        )
        _scrape_state["last_result"] = result
        print(
            f"[scrape] finished: {result.get('new_leads', 0)} new, "
            f"{result.get('listings_seen', 0)} seen"
        )
    except Exception as e:
        _scrape_state["last_error"] = str(e)
        print(f"[scrape] failed: {e}")
    finally:
        _scrape_state["running"] = False
        _scrape_state["finished_at"] = datetime.now(timezone.utc).isoformat()
        _scrape_state["task"] = None


@app.get("/api/health")
def health():
    from src.agent.client import ai_configured

    dep_error = check_scraper_dependencies()
    return {
        "status": "ok",
        "version": APP_VERSION,
        "scraper_ready": dep_error is None,
        "scraper_hint": dep_error,
        "ai_ready": ai_configured(),
    }


@app.get("/api/leads")
def list_leads(
    review_status: Optional[str] = Query(
        None,
        description="Filter by review_status: pending, approved, or deleted",
    ),
):
    db = _get_db()
    try:
        if review_status and review_status not in (
            "pending",
            "approved",
            "deleted",
        ):
            raise HTTPException(
                status_code=400,
                detail="review_status must be pending, approved, or deleted",
            )
        return {"leads": db.get_all_leads(review_status=review_status)}
    finally:
        db.close()


@app.get("/api/scrape/keywords")
def scrape_keywords():
    return {"keywords": KEYWORDS}


@app.post("/api/leads/approve")
def approve_leads(body: ApproveLeadsBody):
    if not body.ids:
        raise HTTPException(status_code=400, detail="No lead ids provided")
    db = _get_db()
    try:
        approved = db.approve_leads(body.ids)
        return {"ok": True, "approved": approved, "count": len(approved)}
    finally:
        db.close()


@app.get("/api/leads/{lead_id}")
def get_lead(lead_id: int):
    db = _get_db()
    try:
        lead = db.get_lead(lead_id)
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")
        return lead
    finally:
        db.close()


@app.post("/api/leads", status_code=201)
def create_lead(body: LeadCreate):
    db = _get_db()
    try:
        payload: dict[str, Any] = {
            "name": body.name.strip(),
            "title": body.title or body.name.strip(),
            "role": body.role,
            "stage": body.stage,
            "value": body.value,
            "notes": body.notes,
            "url": body.url,
            "platform": body.platform or "Manual",
            "company": body.company,
            "description": body.description,
            "ai_score": body.ai_score,
            "category": body.category,
            "urgency": body.urgency,
            "skills": body.skills,
            "budget_value": body.budget_value if body.budget_value is not None else body.value,
            "country": body.country or "Remote",
            "proposal_sent": body.proposal_sent or "No",
            "follow_up": body.follow_up or "",
        }
        if body.url and db.is_duplicate(body.url, payload["title"]):
            raise HTTPException(status_code=409, detail="Lead already exists")
        return db.add_lead(payload)
    finally:
        db.close()


@app.patch("/api/leads/{lead_id}")
def update_lead(lead_id: int, body: LeadUpdate):
    db = _get_db()
    try:
        updates = body.model_dump(exclude_unset=True)
        lead = db.update_lead(lead_id, updates)
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")
        return lead
    finally:
        db.close()


@app.delete("/api/leads/{lead_id}")
def delete_lead(
    lead_id: int,
    permanent: bool = Query(
        False,
        description="If true, permanently delete (only for already-deleted leads)",
    ),
):
    db = _get_db()
    try:
        if not db.delete_lead(lead_id, permanent=permanent):
            raise HTTPException(status_code=404, detail="Lead not found")
        return {"ok": True, "soft": not permanent}
    finally:
        db.close()


@app.post("/api/leads/{lead_id}/restore")
def restore_lead(lead_id: int):
    db = _get_db()
    try:
        lead = db.restore_lead(lead_id)
        if not lead:
            raise HTTPException(
                status_code=404,
                detail="Lead not found or not in deleted state",
            )
        return lead
    finally:
        db.close()


@app.post("/api/scrape/run", response_model=ScrapeStatus)
async def trigger_scrape(
    body: ScrapeRunBody | None = None,
    max_keywords: Optional[int] = Query(
        None,
        ge=0,
        le=len(KEYWORDS),
        description="Legacy: keywords per platform when body.keywords omitted",
    ),
):
    if _scrape_state["running"]:
        return _build_scrape_status(
            "Scraper is already running. Please wait for it to finish."
        )

    dep_error = check_scraper_dependencies()
    if dep_error:
        raise HTTPException(status_code=503, detail=dep_error)

    kw_list = body.keywords if body and body.keywords else None
    limit = None
    if not kw_list:
        limit = (
            body.max_keywords
            if body and body.max_keywords is not None
            else max_keywords
        )
        if limit is None:
            limit = _scrape_keyword_default()
        kw_label = "all" if limit <= 0 else str(limit)
        msg = f"Scraper started — searching {kw_label} keywords on RemoteOK & Bark."
    else:
        kw_label = str(len(kw_list))
        msg = (
            f"Scraper started — {kw_label} keyword(s) on RemoteOK & Bark. "
            "Results will appear as pending for your approval."
        )

    _scrape_state["task"] = asyncio.create_task(
        _run_scrape_job(max_keywords=limit, keywords=kw_list)
    )

    return _build_scrape_status(msg)


@app.get("/api/scrape/status", response_model=ScrapeStatus)
def scrape_status():
    return _build_scrape_status()
