"""Jobicy remote jobs API — https://jobicy.com/api/v2/remote-jobs"""

from __future__ import annotations

from typing import Any

from src.scrapers.api_scraper_base import ApiJobScraper

_API_URL = "https://jobicy.com/api/v2/remote-jobs"


class JobicyApiScraper(ApiJobScraper):
    platform_name = "Jobicy"

    def _fetch_payload(self) -> Any:
        return self._get_json(_API_URL, params={"count": 50})

    def _leads_for_keyword(self, payload: Any, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        if not isinstance(payload, dict):
            return leads

        for row in payload.get("jobs") or []:
            if not isinstance(row, dict):
                continue

            title = str(row.get("jobTitle") or "").strip()
            company = str(row.get("companyName") or "").strip()
            industry = str(row.get("jobIndustry") or "")
            job_type = str(row.get("jobType") or "")
            excerpt = str(row.get("jobExcerpt") or "")
            description = str(row.get("jobDescription") or excerpt)[:2000]
            geo = str(row.get("jobGeo") or "Remote")

            if not self._matches_keyword(
                keyword, title, company, industry, job_type, excerpt, description
            ):
                continue

            url = str(row.get("url") or "").strip()
            salary_min = row.get("salaryMin")
            budget = 0.0
            if salary_min is not None:
                try:
                    budget = float(salary_min)
                except (TypeError, ValueError):
                    budget = 0.0

            lead = self._build_lead(
                title=title,
                company=company,
                description=description or f"{industry} {job_type} {title}".strip(),
                url=url,
                skills=", ".join(filter(None, [industry, job_type])),
                budget_value=budget,
                country=geo,
            )
            if lead:
                leads.append(lead)

        return leads
