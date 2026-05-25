from src.scrapers.base_scraper import BaseScraper
from src.utils.lead_processor import LeadProcessor
import datetime

class RemoteOKScraper(BaseScraper):
    def __init__(self):
        super().__init__("RemoteOK")
        self.base_url = "https://remoteok.com/remote-{keyword}-jobs"

    async def scrape(self, keyword):
        leads = []
        search_url = self.base_url.format(keyword=keyword.replace(" ", "-"))
        
        print(f"[{self.platform_name}] Searching for: {keyword}")
        await self.page.goto(search_url)
        await self.human_delay(3, 6)
        
        # Extract job rows
        job_elements = await self.page.query_selector_all("tr.job")
        
        for element in job_elements:
            try:
                title_elem = await element.query_selector("h2")
                company_elem = await element.query_selector("h3")
                link_elem = await element.query_selector("a.preventLink")
                
                if not title_elem or not link_elem:
                    continue
                    
                title = (await title_elem.inner_text()).strip()
                company = (await company_elem.inner_text()).strip()
                url = "https://remoteok.com" + await link_elem.get_attribute("href")
                
                # RemoteOK description is usually hidden until clicked, 
                # but we can infer category from title for now or navigate.
                # For efficiency, we'll use title/tags for initial scoring.
                
                tags_elems = await element.query_selector_all(".tag")
                tags = [await t.inner_text() for t in tags_elems]
                description = " ".join(tags) + " " + title
                
                job_data = {
                    "date_added": datetime.date.today().isoformat(),
                    "platform": self.platform_name,
                    "title": title,
                    "company": company,
                    "description": description,
                    "url": url,
                    "budget_value": 0, # RemoteOK rarely shows budget in listing
                    "skills": ", ".join(tags)
                }
                
                if LeadProcessor.filter_lead(job_data):
                    score = LeadProcessor.calculate_score(job_data)
                    job_data["ai_score"] = score
                    job_data["category"] = LeadProcessor.get_category(score)
                    job_data["urgency"] = LeadProcessor.determine_urgency(job_data)
                    leads.append(job_data)
                    
            except Exception as e:
                print(f"Error parsing job: {e}")
                
        return leads
