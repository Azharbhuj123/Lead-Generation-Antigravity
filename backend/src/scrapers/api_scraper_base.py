"""Shared HTTP/API job board scraper (no Playwright)."""

from __future__ import annotations

import asyncio
import datetime
import re
from typing import Any

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from src.utils.lead_processor import LeadProcessor
from src.utils.text_clean import html_to_plain_text

_DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}

_SESSION: requests.Session | None = None


def _shared_session() -> requests.Session:
    """Reused HTTP session with connection pooling and light retries."""
    global _SESSION
    if _SESSION is not None:
        return _SESSION
    session = requests.Session()
    session.headers.update(_DEFAULT_HEADERS)
    retry = Retry(
        total=2,
        connect=2,
        read=2,
        backoff_factor=0.3,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    adapter = HTTPAdapter(max_retries=retry, pool_connections=8, pool_maxsize=8)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    _SESSION = session
    return session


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
    request_timeout = 20

    def __init__(self):
        self.browser = None

    async def init_browser(self, headless=True):
        return None

    async def close(self):
        return None

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._scrape_sync, keyword)

    async def scrape_keywords(self, keywords: list[str]) -> list[dict[str, Any]]:
        """Fetch job data once, then match all keywords (much faster than N HTTP calls)."""
        return await asyncio.to_thread(self._scrape_keywords_sync, keywords)

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        payload = self._fetch_payload()
        return self._leads_for_keyword(payload, keyword)

    def _scrape_keywords_sync(self, keywords: list[str]) -> list[dict[str, Any]]:
        terms = [k.strip() for k in keywords if k and k.strip()]
        if not terms:
            return []
        print(f"[{self.platform_name}] API search ({len(terms)} keyword(s))")
        payload = self._fetch_payload()
        seen_urls: set[str] = set()
        leads: list[dict[str, Any]] = []
        for keyword in terms:
            for lead in self._leads_for_keyword(payload, keyword):
                url = (lead.get("url") or "").strip()
                if url and url in seen_urls:
                    continue
                if url:
                    seen_urls.add(url)
                leads.append(lead)
        print(f"[{self.platform_name}] Matched {len(leads)} leads total")
        return leads

    def _fetch_payload(self) -> Any:
        """Download platform JSON once per scrape run."""
        raise NotImplementedError

    def _leads_for_keyword(self, payload: Any, keyword: str) -> list[dict[str, Any]]:
        """Filter cached payload for a single keyword."""
        raise NotImplementedError

    def _get_json(self, url: str, params: dict | None = None) -> Any | None:
        try:
            res = _shared_session().get(
                url,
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

    def _normalize_tags(self, tags: Any) -> list[str]:
        if not tags:
            return []
        if isinstance(tags, list):
            return [str(t).strip() for t in tags if str(t).strip()]
        if isinstance(tags, str):
            return [t.strip() for t in tags.split(",") if t.strip()]
        return []
