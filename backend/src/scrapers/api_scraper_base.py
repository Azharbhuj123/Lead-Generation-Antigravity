"""Shared HTTP/API job board scraper (no Playwright)."""

from __future__ import annotations

import asyncio
import datetime
import re
from typing import Any

import requests

from src.utils.lead_processor import LeadProcessor

_DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}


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


class ApiJobScraper:
    """Base for public JSON job APIs — keyword search + LeadProcessor scoring."""

    platform_name = "Job board"
    needs_browser = False
    request_timeout = 45

    def __init__(self):
        self.browser = None

    async def init_browser(self, headless=True):
        return None

    async def close(self):
        return None

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._scrape_sync, keyword)

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    def _get_json(self, url: str, params: dict | None = None) -> Any | None:
        try:
            res = requests.get(
                url,
                headers=_DEFAULT_HEADERS,
                params=params,
                timeout=self.request_timeout,
            )
            res.raise_for_status()
            return res.json()
        except requests.RequestException as e:
            print(f"[{self.platform_name}] API error: {e}")
            return None

    @staticmethod
    def _matches_keyword(keyword: str, *parts: str) -> bool:
        kw = keyword.lower().strip()
        if not kw:
            return True
        haystack = " ".join(str(p) for p in parts if p).lower()
        return kw in haystack

    def _build_lead(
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
            "description": (description or "").strip(),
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

    def _normalize_tags(self, tags: Any) -> list[str]:
        if not tags:
            return []
        if isinstance(tags, list):
            return [str(t).strip() for t in tags if str(t).strip()]
        if isinstance(tags, str):
            return [t.strip() for t in tags.split(",") if t.strip()]
        return []
