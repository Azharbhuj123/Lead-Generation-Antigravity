import os
import traceback
from datetime import datetime

import pandas as pd

from src.config import KEYWORDS, OUTPUT_CSV, OUTPUT_XLSX, SCRAPE_UI_MAX_KEYWORDS
from src.integrations.google_sheets import GoogleSheets
from src.integrations.notifier import Notifier
from src.scrapers.bark_scraper import BarkScraper
from src.scrapers.remoteok_scraper import RemoteOKScraper
from src.utils.database import Database


def check_scraper_dependencies():
    """Return an error message if Playwright is not available."""
    try:
        import playwright  # noqa: F401
    except ImportError:
        return (
            "Playwright is not installed. From the backend folder run: "
            "pip install playwright && python -m playwright install chromium"
        )
    return None


async def run_workflow(max_keywords: int | None = None):
    """
    Scrape job boards, dedupe, save to Postgres, export files.
    max_keywords: limit search terms (None = all KEYWORDS).
    Returns a result dict for the API / UI.
    """
    dep_error = check_scraper_dependencies()
    if dep_error:
        raise RuntimeError(dep_error)

    started = datetime.now()
    print(f"\n--- Starting Lead Generation Workflow: {started} ---")

    db = Database()
    if max_keywords is None:
        max_keywords = db.get_setting_int(
            "scrape_ui_max_keywords", SCRAPE_UI_MAX_KEYWORDS
        )
    keywords = KEYWORDS if max_keywords <= 0 else KEYWORDS[:max_keywords]

    runtime = db.get_runtime_settings()
    sheet_id = runtime.get("google_sheet_id") or ""
    sheets = GoogleSheets(sheet_id=sheet_id or None)

    scrapers = [
        RemoteOKScraper(),
        BarkScraper(),
    ]

    all_new_leads = []
    errors = []
    listings_seen = 0

    for scraper in scrapers:
        try:
            await scraper.init_browser(headless=True)
            for keyword in keywords:
                leads = await scraper.scrape(keyword)
                listings_seen += len(leads)
                for lead in leads:
                    if not db.is_duplicate(lead.get("url"), lead.get("title")):
                        db.add_lead(
                            {
                                "url": lead.get("url"),
                                "title": lead.get("title"),
                                "name": lead.get("company") or lead.get("title"),
                                "platform": lead.get("platform"),
                                "company": lead.get("company", ""),
                                "description": lead.get("description", ""),
                                "role": f"{lead.get('platform', '')} · {lead.get('company') or 'Lead'}",
                                "stage": "New",
                                "notes": (lead.get("description") or "")[:500],
                                "ai_score": lead.get("ai_score", 0),
                                "category": lead.get("category"),
                                "urgency": lead.get("urgency"),
                                "skills": lead.get("skills", ""),
                            }
                        )
                        all_new_leads.append(lead)
                        Notifier.notify_high_value(lead, runtime)
            await scraper.close()
        except Exception as e:
            msg = f"{scraper.platform_name}: {e}"
            errors.append(msg)
            print(f"Error in scraper {scraper.platform_name}: {e}")
            traceback.print_exc()
            if scraper.browser:
                try:
                    await scraper.close()
                except Exception:
                    pass

    if all_new_leads:
        print(f"Found {len(all_new_leads)} new leads.")
        try:
            sheets.append_leads(all_new_leads)
        except Exception as e:
            errors.append(f"Google Sheets: {e}")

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
        "listings_seen": listings_seen,
        "keywords_used": len(keywords),
        "platforms": [s.platform_name for s in scrapers],
        "errors": errors,
        "started_at": started.isoformat(),
        "finished_at": finished.isoformat(),
    }
