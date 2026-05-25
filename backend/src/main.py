import asyncio
import os
import schedule
import time
import pandas as pd
from datetime import datetime
from src.config import KEYWORDS, PLATFORMS, OUTPUT_CSV, OUTPUT_XLSX
from src.utils.database import Database
from src.utils.lead_processor import LeadProcessor
from src.scrapers.remoteok_scraper import RemoteOKScraper
from src.scrapers.bark_scraper import BarkScraper
from src.integrations.google_sheets import GoogleSheets
from src.integrations.notifier import Notifier

async def run_workflow():
    print(f"\n--- Starting Lead Generation Workflow: {datetime.now()} ---")
    
    db = Database()
    sheets = GoogleSheets()
    
    # Initialize scrapers
    scrapers = [
        RemoteOKScraper(),
        BarkScraper()
        # Add more scrapers here as they are implemented
    ]
    
    all_new_leads = []
    
    for scraper in scrapers:
        try:
            await scraper.init_browser(headless=True)
            for keyword in KEYWORDS:
                leads = await scraper.scrape(keyword)
                for lead in leads:
                    if not db.is_duplicate(lead['url'], lead['title']):
                        db.add_lead(lead['url'], lead['title'], lead['platform'])
                        all_new_leads.append(lead)
                        Notifier.notify_high_value(lead)
            await scraper.close()
        except Exception as e:
            print(f"Error in scraper {scraper.platform_name}: {e}")
            if scraper.browser: await scraper.close()

    if all_new_leads:
        print(f"Found {len(all_new_leads)} new leads.")
        # Save to Google Sheets
        sheets.append_leads(all_new_leads)
        
        # Save to Local CSV/Excel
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

def job():
    asyncio.run(run_workflow())

if __name__ == "__main__":
    # Initial run
    job()
    
    # Schedule every 60 minutes
    schedule.every(60).minutes.do(job)
    
    print("Scheduler started. Running every 60 minutes...")
    while True:
        schedule.run_pending()
        time.sleep(1)
