"""RemoteOK scraper via public JSON API (no Playwright required)."""

from __future__ import annotations

import asyncio
import datetime
from typing import Any

import requests

from src.utils.lead_processor import LeadProcessor

_API_URL = "https://remoteok.com/api"
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
    )
}


class RemoteOKApiScraper:
    """Fetches RemoteOK listings without a browser."""

    platform_name = "RemoteOK"
    needs_browser = False

    def __init__(self):
        self.browser = None

    async def init_browser(self, headless=True):
        return None

    async def close(self):
        return None

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._scrape_sync, keyword)

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        kw = keyword.lower().strip()
        print(f"[{self.platform_name}] API search for: {keyword}")

        try:
            res = requests.get(_API_URL, headers=_HEADERS, timeout=45)
            res.raise_for_status()
            payload = res.json()
        except requests.RequestException as e:
            print(f"[{self.platform_name}] API error: {e}")
            return leads

        if not isinstance(payload, list) or len(payload) < 2:
            return leads

        for row in payload:
            if not isinstance(row, dict) or not row.get("position"):
                continue

            title = str(row.get("position") or "").strip()
            company = str(row.get("company") or "").strip()
            tags = row.get("tags") or []
            if isinstance(tags, str):
                tags = [t.strip() for t in tags.split(",") if t.strip()]
            tag_text = " ".join(str(t) for t in tags)
            haystack = f"{title} {company} {tag_text}".lower()
            if kw and kw not in haystack:
                continue

            slug = str(row.get("slug") or "").strip()
            url = str(row.get("url") or "").strip()
            if not url and slug:
                url = f"https://remoteok.com/remote-jobs/{slug}"
            if url and not url.startswith("http"):
                url = f"https://remoteok.com{url}"

            description = f"{tag_text} {title}".strip()
            job_data = {
                "date_added": datetime.date.today().isoformat(),
                "platform": self.platform_name,
                "title": title,
                "company": company,
                "description": description,
                "url": url,
                "budget_value": 0,
                "skills": ", ".join(str(t) for t in tags),
            }

            if LeadProcessor.filter_lead(job_data):
                score = LeadProcessor.calculate_score(job_data)
                job_data["ai_score"] = score
                job_data["category"] = LeadProcessor.get_category(score)
                job_data["urgency"] = LeadProcessor.determine_urgency(job_data)
                leads.append(job_data)

        print(f"[{self.platform_name}] Matched {len(leads)} leads for '{keyword}'")
        return leads
