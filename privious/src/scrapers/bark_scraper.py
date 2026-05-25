from src.scrapers.base_scraper import BaseScraper
from src.utils.lead_processor import LeadProcessor
import datetime

class BarkScraper(BaseScraper):
    def __init__(self):
        super().__init__("Bark")
        self.base_url = "https://www.bark.com/en/gb/search/?q={keyword}"

    async def scrape(self, keyword):
        leads = []
        search_url = self.base_url.format(keyword=keyword.replace(" ", "+"))
        
        print(f"[{self.platform_name}] Searching for: {keyword}")
        await self.page.goto(search_url)
        await self.human_delay(4, 7)
        
        # Bark often requires scrolling or clicking "View" to see details.
        # This is a simplified version targeting the list view.
        job_cards = await self.page.query_selector_all(".public-lead-card")
        
        for card in job_cards:
            try:
                title_elem = await card.query_selector(".lead-title")
                desc_elem = await card.query_selector(".lead-description")
                link_elem = await card.query_selector("a.view-lead")
                
                if not title_elem:
                    continue
                    
                title = (await title_elem.inner_text()).strip()
                description = (await desc_elem.inner_text()).strip() if desc_elem else ""
                url = await link_elem.get_attribute("href") if link_elem else ""
                if url and not url.startswith("http"):
                    url = "https://www.bark.com" + url
                
                job_data = {
                    "date_added": datetime.date.today().isoformat(),
                    "platform": self.platform_name,
                    "title": title,
                    "description": description,
                    "url": url,
                    "budget_value": 0, # Bark shows budget as icons or text
                    "skills": ""
                }
                
                if LeadProcessor.filter_lead(job_data):
                    score = LeadProcessor.calculate_score(job_data)
                    job_data["ai_score"] = score
                    job_data["category"] = LeadProcessor.get_category(score)
                    job_data["urgency"] = LeadProcessor.determine_urgency(job_data)
                    leads.append(job_data)
                    
            except Exception as e:
                print(f"Error parsing Bark lead: {e}")
                
        return leads
