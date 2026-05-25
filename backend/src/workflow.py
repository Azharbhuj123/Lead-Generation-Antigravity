import os
from datetime import datetime

import pandas as pd

from src.config import KEYWORDS, OUTPUT_CSV, OUTPUT_XLSX
from src.integrations.google_sheets import GoogleSheets
from src.integrations.notifier import Notifier
from src.scrapers.bark_scraper import BarkScraper
from src.scrapers.remoteok_scraper import RemoteOKScraper
from src.utils.database import Database


async def run_workflow():
    print(f"\n--- Starting Lead Generation Workflow: {datetime.now()} ---")

    db = Database()
    sheets = GoogleSheets()

    scrapers = [
        RemoteOKScraper(),
        BarkScraper(),
    ]

    all_new_leads = []

    for scraper in scrapers:
        try:
            await scraper.init_browser(headless=True)
            for keyword in KEYWORDS:
                leads = await scraper.scrape(keyword)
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
                        Notifier.notify_high_value(lead)
            await scraper.close()
        except Exception as e:
            print(f"Error in scraper {scraper.platform_name}: {e}")
            if scraper.browser:
                await scraper.close()

    if all_new_leads:
        print(f"Found {len(all_new_leads)} new leads.")
        sheets.append_leads(all_new_leads)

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
    print(f"--- Workflow Completed: {datetime.now()} ---\n")
