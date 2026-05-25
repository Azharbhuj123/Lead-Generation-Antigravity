"""Shared HTTP/API job board scraper (no Playwright)."""

from __future__ import annotations

import asyncio
import datetime
import re
from typing import Any

import httpx
import requests
from requests.adapters import HTTPAdapter

from src.utils.lead_processor import LeadProcessor

_DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
    "Accept-Encoding": "gzip, deflate",
}

_HTTP_TIMEOUT = httpx.Timeout(12.0, connect=5.0)

_SESSION: requests.Session | None = None


def _shared_session() -> requests.Session:
    """Sync fallback session (connection pooling, no retries)."""
    global _SESSION
    if _SESSION is not None:
        return _SESSION
    session = requests.Session()
    session.headers.update(_DEFAULT_HEADERS)
    adapter = HTTPAdapter(pool_connections=8, pool_maxsize=8)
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
    api_url: str = ""
    api_params: dict[str, Any] | None = None
    request_timeout = 12

    def __init__(self):
        self.browser = None

    def api_request(self) -> tuple[str, dict[str, Any] | None]:
        return self.api_url, self.api_params

    async def init_browser(self, headless=True):
        return None

    async def close(self):
        return None

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        return await asyncio.to_thread(self._scrape_sync, keyword)

    async def scrape_keywords(
        self,
        keywords: list[str],
        *,
        cached_payload: Any | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch job data once, then match all keywords."""
        if cached_payload is None:
            cached_payload = await self._fetch_payload_async()
        return await asyncio.to_thread(
            self._scrape_keywords_sync, keywords, cached_payload
        )

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        payload = self._fetch_payload()
        return self._leads_for_keyword(payload, keyword)

    def _scrape_keywords_sync(
        self, keywords: list[str], payload: Any | None = None
    ) -> list[dict[str, Any]]:
        terms = [k.strip() for k in keywords if k and k.strip()]
        if not terms:
            return []
        print(f"[{self.platform_name}] API search ({len(terms)} keyword(s))")
        if payload is None:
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

    async def _fetch_payload_async(self) -> Any:
        url, params = self.api_request()
        try:
            async with httpx.AsyncClient(
                headers=_DEFAULT_HEADERS,
                timeout=_HTTP_TIMEOUT,
                follow_redirects=True,
            ) as client:
                res = await client.get(url, params=params or None)
                res.raise_for_status()
                return res.json()
        except Exception as e:
            print(f"[{self.platform_name}] API error: {e}")
            return None

    def _fetch_payload(self) -> Any:
        url, params = self.api_request()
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

    def _leads_for_keyword(self, payload: Any, keyword: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    @staticmethod
    def _matches_keyword(keyword: str, *parts: str) -> bool:
        kw = keyword.lower().strip()
        if not kw:
            return True
        haystack = " ".join(str(p) for p in parts if p).lower()
        return kw in haystack

    @staticmethod
    def _snippet(text: str, max_len: int = 800) -> str:
        """Trim large HTML/JSON descriptions before scoring (faster)."""
        text = (text or "").strip()
        if len(text) <= max_len:
            return text
        return text[:max_len]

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

        description = self._snippet(description, 800)

        job_data: dict[str, Any] = {
            "date_added": datetime.date.today().isoformat(),
            "platform": self.platform_name,
            "title": title,
            "company": (company or "").strip(),
            "description": description,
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


async def prefetch_api_payloads(
    scrapers: list[ApiJobScraper],
) -> list[tuple[ApiJobScraper, Any | None, str | None]]:
    """Download all platform JSON in parallel (one round-trip each)."""

    async def _fetch_one(
        client: httpx.AsyncClient, scraper: ApiJobScraper
    ) -> tuple[ApiJobScraper, Any | None, str | None]:
        url, params = scraper.api_request()
        try:
            res = await client.get(url, params=params or None)
            res.raise_for_status()
            return scraper, res.json(), None
        except Exception as e:
            print(f"[{scraper.platform_name}] API error: {e}")
            return scraper, None, str(e)

    limits = httpx.Limits(max_connections=8, max_keepalive_connections=8)
    async with httpx.AsyncClient(
        headers=_DEFAULT_HEADERS,
        timeout=_HTTP_TIMEOUT,
        limits=limits,
        follow_redirects=True,
    ) as client:
        return await asyncio.gather(
            *[_fetch_one(client, s) for s in scrapers]
        )
