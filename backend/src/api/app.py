from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from src.config import CORS_ORIGINS
from src.utils.database import Database

_scrape_running = False


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db = Database()
    db.create_tables()
    db.close()
    yield


app = FastAPI(title="Lead Generation API", version="1.0.0", lifespan=lifespan)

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


class ScrapeStatus(BaseModel):
    running: bool
    message: str


def _get_db():
    return Database()


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/leads")
def list_leads():
    db = _get_db()
    try:
        return {"leads": db.get_all_leads()}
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
def delete_lead(lead_id: int):
    db = _get_db()
    try:
        if not db.delete_lead(lead_id):
            raise HTTPException(status_code=404, detail="Lead not found")
        return {"ok": True}
    finally:
        db.close()


async def _run_scrape_background():
    global _scrape_running
    _scrape_running = True
    try:
        from src.workflow import run_workflow

        await run_workflow()
    finally:
        _scrape_running = False


@app.post("/api/scrape/run", response_model=ScrapeStatus)
async def trigger_scrape(background_tasks: BackgroundTasks):
    global _scrape_running
    if _scrape_running:
        return ScrapeStatus(
            running=True,
            message="Scraper is already running. Check back in a few minutes.",
        )
    background_tasks.add_task(_run_scrape_background)
    return ScrapeStatus(
        running=True,
        message="Scraper started. New leads will appear when the run completes.",
    )


@app.get("/api/scrape/status", response_model=ScrapeStatus)
def scrape_status():
    return ScrapeStatus(
        running=_scrape_running,
        message="Scraper is running." if _scrape_running else "Scraper is idle.",
    )
