import os
import sys
import traceback
from datetime import datetime

import pandas as pd

from src.config import KEYWORDS, OUTPUT_CSV, OUTPUT_XLSX, SCRAPE_UI_MAX_KEYWORDS
from src.integrations.notifier import Notifier
from src.scrapers.registry import get_scrapers, scrape_platforms_label
from src.utils.async_runner import ensure_windows_proactor_policy
from src.utils.database import Database

ensure_windows_proactor_policy()


def check_scraper_dependencies():
    """Return an error if Playwright is required but missing."""
    needs_browser = any(
        getattr(s, "needs_browser", True) for s in get_scrapers()
    )
    if not needs_browser:
        return None
    try:
        import playwright  # noqa: F401
    except ImportError:
        return (
            "Playwright is not installed. From the backend folder run: "
            "pip install playwright && python -m playwright install chromium"
        )
    return None


async def run_workflow(
    max_keywords: int | None = None,
    keywords: list[str] | None = None,
    workspace_id: int | None = None,
):
    """
    Scrape job boards, dedupe, save pending leads to Postgres, export files.
    keywords: explicit search terms from the UI modal.
    max_keywords: fallback limit when keywords is None.
    Returns a result dict for the API / UI.
    """
    dep_error = check_scraper_dependencies()
    if dep_error:
        raise RuntimeError(dep_error)

    started = datetime.now()
    print(f"\n--- Starting Lead Generation Workflow: {started} ---")

    if workspace_id is None:
        raise ValueError("workspace_id is required for scrape workflow")
    db = Database(workspace_id)
    if keywords:
        search_terms = [k.strip() for k in keywords if k and k.strip()]
    else:
        if max_keywords is None:
            max_keywords = db.get_setting_int(
                "scrape_ui_max_keywords", SCRAPE_UI_MAX_KEYWORDS
            )
        search_terms = KEYWORDS if max_keywords <= 0 else KEYWORDS[:max_keywords]

    if not search_terms:
        raise RuntimeError("Select at least one keyword to scrape.")

    runtime = db.get_runtime_settings()

    scrapers = get_scrapers()
    platforms_label = scrape_platforms_label()

    all_new_leads = []
    pending_saved = []
    errors = []
    listings_seen = 0

    for scraper in scrapers:
        uses_browser = getattr(scraper, "needs_browser", True)
        try:
            if uses_browser:
                await scraper.init_browser(headless=True)
            for keyword in search_terms:
                leads = await scraper.scrape(keyword)
                listings_seen += len(leads)
                for lead in leads:
                    if not db.is_duplicate(lead.get("url"), lead.get("title")):
                        saved = db.add_lead(
                            {
                                "url": lead.get("url"),
                                "title": lead.get("title"),
                                "name": lead.get("company") or lead.get("title"),
                                "platform": lead.get("platform"),
                                "company": lead.get("company", ""),
                                "description": lead.get("description", ""),
                                "role": f"{lead.get('platform', '')} · {lead.get('company') or 'Lead'}",
                                "stage": "New",
                                "value": lead.get("budget_value") or 0,
                                "budget_value": lead.get("budget_value") or 0,
                                "country": lead.get("country") or "Remote",
                                "notes": (lead.get("description") or "")[:500],
                                "ai_score": lead.get("ai_score", 0),
                                "category": lead.get("category"),
                                "urgency": lead.get("urgency"),
                                "skills": lead.get("skills", ""),
                                "proposal_sent": "No",
                                "follow_up": "",
                                "review_status": "pending",
                            }
                        )
                        all_new_leads.append(lead)
                        pending_saved.append(saved)
                        Notifier.notify_high_value(lead, runtime)
            if uses_browser:
                await scraper.close()
        except NotImplementedError:
            hint = (
                f"{scraper.platform_name}: Playwright cannot start in this process "
                "(Windows asyncio). Run: python -m playwright install chromium"
            )
            if sys.platform == "win32":
                hint += " — then restart the API server."
            errors.append(hint)
            print(f"Error in scraper {scraper.platform_name}: {hint}")
            traceback.print_exc()
            if uses_browser and scraper.browser:
                try:
                    await scraper.close()
                except Exception:
                    pass
        except Exception as e:
            msg = f"{scraper.platform_name}: {e}"
            errors.append(msg)
            print(f"Error in scraper {scraper.platform_name}: {e}")
            traceback.print_exc()
            if uses_browser and scraper.browser:
                try:
                    await scraper.close()
                except Exception:
                    pass

    if all_new_leads:
        print(
            f"Found {len(all_new_leads)} new leads "
            f"(saved as pending — approve in Leads)."
        )

        df = pd.DataFrame(all_new_leads)
        today = datetime.now().strftime("%Y_%m_%d")

        os.makedirs("exports", exist_ok=True)
        csv_path = OUTPUT_CSV.format(date=today)
        xlsx_path = OUTPUT_XLSX.format(date=today)

        df.to_csv(csv_path, index=False)
        df.to_excel(xlsx_path, index=False)
        print(f"Saved reports to {csv_path} and {xlsx_path}")
    else:
        print("No new leads found in this run.")

    db.close()
    finished = datetime.now()
    print(f"--- Workflow Completed: {finished} ---\n")

    return {
        "new_leads": len(all_new_leads),
        "pending_leads": pending_saved,
        "pending_lead_ids": [p["id"] for p in pending_saved],
        "listings_seen": listings_seen,
        "keywords_used": len(search_terms),
        "keywords": search_terms,
        "platforms": [s.platform_name for s in scrapers],
        "platforms_label": platforms_label,
        "errors": errors,
        "started_at": started.isoformat(),
        "finished_at": finished.isoformat(),
    }
