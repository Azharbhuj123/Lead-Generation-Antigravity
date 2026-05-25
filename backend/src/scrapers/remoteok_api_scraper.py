"""RemoteOK scraper via public JSON API (no Playwright required)."""

from __future__ import annotations

from typing import Any

from src.scrapers.api_scraper_base import ApiJobScraper

_API_URL = "https://remoteok.com/api"


class RemoteOKApiScraper(ApiJobScraper):
    """Fetches RemoteOK listings without a browser."""

    platform_name = "RemoteOK"

    def _scrape_sync(self, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        print(f"[{self.platform_name}] API search for: {keyword}")

        payload = self._get_json(_API_URL)
        if not isinstance(payload, list) or len(payload) < 2:
            return leads

        for row in payload:
            if not isinstance(row, dict) or not row.get("position"):
                continue

            title = str(row.get("position") or "").strip()
            company = str(row.get("company") or "").strip()
            tags = self._normalize_tags(row.get("tags"))
            tag_text = ", ".join(tags)
            description = f"{tag_text} {title}".strip()

            if not self._matches_keyword(keyword, title, company, tag_text):
                continue

            slug = str(row.get("slug") or "").strip()
            url = str(row.get("url") or "").strip()
            if not url and slug:
                url = f"https://remoteok.com/remote-jobs/{slug}"
            if url and not url.startswith("http"):
                url = f"https://remoteok.com{url}"

            lead = self._build_lead(
                title=title,
                company=company,
                description=description,
                url=url,
                skills=tag_text,
            )
            if lead:
                leads.append(lead)

        print(f"[{self.platform_name}] Matched {len(leads)} leads for '{keyword}'")
        return leads
