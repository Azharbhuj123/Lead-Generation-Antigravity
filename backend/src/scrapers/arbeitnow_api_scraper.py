"""Arbeitnow job board API — https://www.arbeitnow.com/api/job-board-api"""

from __future__ import annotations

from typing import Any

from src.scrapers.api_scraper_base import ApiJobScraper

_API_URL = "https://www.arbeitnow.com/api/job-board-api"


class ArbeitnowApiScraper(ApiJobScraper):
    platform_name = "Arbeitnow"

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        print(f"[{self.platform_name}] API search for: {keyword}")

        payload = self._get_json(_API_URL)
        if not isinstance(payload, dict):
            return leads

        for row in payload.get("data") or []:
            if not isinstance(row, dict):
                continue

            title = str(row.get("title") or "").strip()
            company = str(row.get("company_name") or "").strip()
            tags = self._normalize_tags(row.get("tags"))
            tag_text = ", ".join(tags)
            description = str(row.get("description") or "")[:2000]
            location = str(row.get("location") or "Remote")

            if not self._matches_keyword(keyword, title, company, tag_text, description):
                continue

            url = str(row.get("url") or "").strip()
            if url and not url.startswith("http"):
                url = f"https://www.arbeitnow.com{url}"

            lead = self._build_lead(
                title=title,
                company=company,
                description=description or f"{tag_text} {title}".strip(),
                url=url,
                skills=tag_text,
                country="Remote" if row.get("remote") else location,
            )
            if lead:
                leads.append(lead)

        print(f"[{self.platform_name}] Matched {len(leads)} leads for '{keyword}'")
        return leads
