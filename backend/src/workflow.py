import asyncio
import os
import sys
import traceback
from datetime import datetime
from typing import Any

import pandas as pd

from src.config import KEYWORDS, OUTPUT_CSV, OUTPUT_XLSX, SCRAPE_UI_MAX_KEYWORDS
from src.integrations.notifier import Notifier
from src.scrapers.api_scraper_base import ApiJobScraper, prefetch_api_payloads
from src.scrapers.registry import get_scrapers, scrape_platforms_label
from src.utils.async_runner import ensure_windows_proactor_policy
from src.utils.database import Database
from src.utils.text_clean import html_to_plain_text

ensure_windows_proactor_policy()


def _lead_to_db_payload(lead: dict) -> dict:
    return {
        "url": lead.get("url"),
        "title": lead.get("title"),
        "name": lead.get("company") or lead.get("title"),
        "platform": lead.get("platform"),
        "company": lead.get("company", ""),
        "description": html_to_plain_text(lead.get("description", ""), max_length=4000),
        "role": f"{lead.get('platform', '')} · {lead.get('company') or 'Lead'}",
        "stage": "New",
        "value": lead.get("budget_value") or 0,
        "budget_value": lead.get("budget_value") or 0,
        "country": lead.get("country") or "Remote",
        "notes": html_to_plain_text(lead.get("description", ""), max_length=500),
        "ai_score": lead.get("ai_score", 0),
        "category": lead.get("category"),
        "urgency": lead.get("urgency"),
        "skills": lead.get("skills", ""),
        "proposal_sent": "No",
        "follow_up": "",
        "review_status": "pending",
    }


def _process_scraped_leads(
    leads: list[dict],
    db: Database,
    runtime: dict,
    known_urls: set[str],
    known_titles: set[str],
) -> tuple[list[dict], list[dict], int]:
    """Save new leads using in-memory duplicate sets + one batch DB commit."""
    to_insert: list[dict] = []
    new_leads: list[dict] = []
    for lead in leads:
        url = lead.get("url")
        title = lead.get("title")
        if Database.is_duplicate_in_sets(url, title, known_urls, known_titles):
            continue
        to_insert.append(_lead_to_db_payload(lead))
        new_leads.append(lead)
        if url:
            known_urls.add(url)
        if title:
            known_titles.add(title)

    pending_saved = db.add_leads_batch(to_insert) if to_insert else []
    for lead in new_leads:
        Notifier.notify_high_value(lead, runtime)
    return new_leads, pending_saved, len(leads)


async def _run_api_scrapers_parallel(
    scrapers: list[ApiJobScraper],
    search_terms: list[str],
) -> tuple[list[dict], list[str]]:
    """Prefetch all APIs in parallel, then parse each platform concurrently."""

    fetched = await prefetch_api_payloads(scrapers)

    async def _parse(
        scraper: ApiJobScraper, payload: Any | None, fetch_err: str | None
    ) -> tuple[str, list[dict] | None, str | None]:
        if fetch_err:
            return scraper.platform_name, None, fetch_err
        try:
            batch = await scraper.scrape_keywords(
                search_terms, cached_payload=payload
            )
            return scraper.platform_name, batch, None
        except Exception as e:
            return scraper.platform_name, None, str(e)

    results = await asyncio.gather(
        *[_parse(s, payload, err) for s, payload, err in fetched]
    )
    leads: list[dict] = []
    errors: list[str] = []
    for platform, batch, err in results:
        if err:
            errors.append(f"{platform}: {err}")
            print(f"Error in scraper {platform}: {err}")
        elif batch:
            leads.extend(batch)
    return leads, errors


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

    known_urls, known_titles = db.get_active_duplicate_keys()

    api_scrapers = [s for s in scrapers if isinstance(s, ApiJobScraper)]
    browser_scrapers = [s for s in scrapers if s not in api_scrapers]

    if api_scrapers:
        api_leads, api_errors = await _run_api_scrapers_parallel(
            api_scrapers, search_terms
        )
        errors.extend(api_errors)
        new_batch, saved_batch, seen = _process_scraped_leads(
            api_leads, db, runtime, known_urls, known_titles
        )
        listings_seen += seen
        all_new_leads.extend(new_batch)
        pending_saved.extend(saved_batch)

    for scraper in browser_scrapers:
        uses_browser = getattr(scraper, "needs_browser", True)
        try:
            if uses_browser:
                await scraper.init_browser(headless=True)
            browser_leads: list[dict] = []
            for keyword in search_terms:
                browser_leads.extend(await scraper.scrape(keyword))
            new_batch, saved_batch, seen = _process_scraped_leads(
                browser_leads, db, runtime, known_urls, known_titles
            )
            listings_seen += seen
            all_new_leads.extend(new_batch)
            pending_saved.extend(saved_batch)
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

        def _write_exports():
            df = pd.DataFrame(all_new_leads)
            today = datetime.now().strftime("%Y_%m_%d")
            os.makedirs("exports", exist_ok=True)
            csv_path = OUTPUT_CSV.format(date=today)
            xlsx_path = OUTPUT_XLSX.format(date=today)
            df.to_csv(csv_path, index=False)
            df.to_excel(xlsx_path, index=False)
            print(f"Saved reports to {csv_path} and {xlsx_path}")

        await asyncio.to_thread(_write_exports)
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
