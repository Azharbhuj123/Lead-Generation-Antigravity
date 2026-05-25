import random
import asyncio
from playwright.async_api import async_playwright
from playwright_stealth import Stealth

_stealth = Stealth()

class BaseScraper:
    needs_browser = True

    def __init__(self, platform_name):
        self.platform_name = platform_name
        self.browser = None
        self.playwright = None
        self.context = None
        self.page = None

    async def init_browser(self, headless=True):
        self.playwright = await async_playwright().start()
        self.browser = await self.playwright.chromium.launch(headless=headless)
        self.context = await self.browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
        )
        self.page = await self.context.new_page()
        await _stealth.apply_stealth_async(self.page)

    async def human_delay(self, min_s=2, max_s=5):
        await asyncio.sleep(random.uniform(min_s, max_s))

    async def scroll_page(self):
        await self.page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await self.human_delay(1, 2)

    async def close(self):
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()

    async def scrape(self, keyword):
        """Must be implemented by subclass"""
        raise NotImplementedError("Scraper must implement scrape method")
