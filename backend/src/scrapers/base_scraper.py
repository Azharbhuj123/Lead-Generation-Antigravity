"""Playwright-based scraper base for sites without a public API."""

from __future__ import annotations

import asyncio
import datetime
import random
import re
from typing import Any

from playwright.async_api import TimeoutError as PlaywrightTimeout
from playwright.async_api import async_playwright
from playwright_stealth import Stealth

from src.utils.lead_processor import LeadProcessor
from src.utils.text_clean import html_to_plain_text

_stealth = Stealth()
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
)


def _parse_budget(text: str) -> float:
    if not text:
        return 0.0
    nums = re.findall(r"[\d,]+", str(text).replace(",", ""))
    if not nums:
        return 0.0
    try:
        return float(nums[0])
    except ValueError:
        return 0.0


class BaseScraper:
    needs_browser = True
    navigation_timeout_ms = 60_000

    def __init__(self, platform_name: str):
        self.platform_name = platform_name
        self.browser = None
        self.playwright = None
        self.context = None
        self.page = None

    async def init_browser(self, headless: bool = True) -> None:
        self.playwright = await async_playwright().start()
        self.browser = await self.playwright.chromium.launch(headless=headless)
        self.context = await self.browser.new_context(user_agent=_USER_AGENT)
        self.page = await self.context.new_page()
        self.page.set_default_timeout(self.navigation_timeout_ms)
        await _stealth.apply_stealth_async(self.page)

    async def human_delay(self, min_s: float = 2, max_s: float = 5) -> None:
        await asyncio.sleep(random.uniform(min_s, max_s))

    async def scroll_page(self, steps: int = 2) -> None:
        if not self.page:
            return
        for _ in range(steps):
            await self.page.evaluate(
                "window.scrollTo(0, document.body.scrollHeight)"
            )
            await self.human_delay(0.8, 1.5)

    async def goto_search(self, url: str) -> bool:
        """Navigate to search URL; returns False on timeout or load failure."""
        if not self.page:
            return False
        try:
            await self.page.goto(url, wait_until="domcontentloaded")
            await self.human_delay(2, 4)
            return True
        except PlaywrightTimeout:
            print(f"[{self.platform_name}] Page load timed out: {url}")
            return False
        except Exception as e:
            print(f"[{self.platform_name}] Navigation error: {e}")
            return False

    async def close(self) -> None:
        try:
            if self.browser:
                await self.browser.close()
        except Exception:
            pass
        try:
            if self.playwright:
                await self.playwright.stop()
        except Exception:
            pass
        self.browser = None
        self.playwright = None
        self.context = None
        self.page = None

    @staticmethod
    def matches_keyword(keyword: str, *parts: str) -> bool:
        kw = keyword.lower().strip()
        if not kw:
            return True
        haystack = " ".join(str(p) for p in parts if p).lower()
        return kw in haystack

    def build_lead(
        self,
        *,
        title: str,
        company: str = "",
        description: str = "",
        url: str = "",
        skills: str = "",
        budget_value: float = 0,
        country: str = "Remote",
    ) -> dict[str, Any] | None:
        title = (title or "").strip()
        if not title:
            return None

        job_data: dict[str, Any] = {
            "date_added": datetime.date.today().isoformat(),
            "platform": self.platform_name,
            "title": title,
            "company": (company or "").strip(),
            "description": html_to_plain_text(description, max_length=4000),
            "url": (url or "").strip(),
            "budget_value": budget_value or 0,
            "skills": (skills or "").strip(),
            "country": country or "Remote",
        }

        if not LeadProcessor.filter_lead(job_data):
            return None

        score = LeadProcessor.calculate_score(job_data)
        job_data["ai_score"] = score
        job_data["category"] = LeadProcessor.get_category(score)
        job_data["urgency"] = LeadProcessor.determine_urgency(job_data)
        return job_data

    @staticmethod
    def absolutize_url(url: str, base: str) -> str:
        url = (url or "").strip()
        if not url:
            return ""
        if url.startswith("http"):
            return url
        if url.startswith("//"):
            return f"https:{url}"
        base = base.rstrip("/")
        if not url.startswith("/"):
            url = f"/{url}"
        return f"{base}{url}"

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        raise NotImplementedError("Scraper must implement scrape method")
