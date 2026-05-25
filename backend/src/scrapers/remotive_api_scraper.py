"""Remotive remote jobs API — https://remotive.com/api/remote-jobs"""

from __future__ import annotations

from typing import Any

from src.scrapers.api_scraper_base import ApiJobScraper, _parse_budget

_API_URL = "https://remotive.com/api/remote-jobs"


class RemotiveApiScraper(ApiJobScraper):
    platform_name = "Remotive"

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        print(f"[{self.platform_name}] API search for: {keyword}")

        payload = self._get_json(_API_URL)
        if not isinstance(payload, dict):
            return leads

        jobs = payload.get("jobs") or []
        for row in jobs:
            if not isinstance(row, dict):
                continue

            title = str(row.get("title") or "").strip()
            company = str(row.get("company_name") or "").strip()
            tags = self._normalize_tags(row.get("tags"))
            tag_text = ", ".join(tags)
            description = str(row.get("description") or "")[:2000]
            location = str(row.get("candidate_required_location") or "Remote")

            if not self._matches_keyword(
                keyword, title, company, tag_text, description, row.get("category", "")
            ):
                continue

            lead = self._build_lead(
                title=title,
                company=company,
                description=description or f"{tag_text} {title}".strip(),
                url=str(row.get("url") or "").strip(),
                skills=tag_text,
                budget_value=_parse_budget(str(row.get("salary") or "")),
                country=location,
            )
            if lead:
                leads.append(lead)

        print(f"[{self.platform_name}] Matched {len(leads)} leads for '{keyword}'")
        return leads
