"""Bark.com lead search (Playwright)."""

from __future__ import annotations

from typing import Any

from src.scrapers.base_scraper import BaseScraper, _parse_budget

_BARK_BASE = "https://www.bark.com"
_SEARCH_URL = _BARK_BASE + "/en/gb/search/?q={keyword}"

# Primary + fallback selectors (Bark changes markup occasionally)
_CARD_SELECTORS = (
    ".public-lead-card",
    "[data-testid='lead-card']",
    ".lead-card",
    "article.lead-list-item",
)
_TITLE_SELECTORS = (".lead-title", "h3", "[class*='lead-title']")
_DESC_SELECTORS = (".lead-description", "p", "[class*='description']")
_LINK_SELECTORS = ("a.view-lead", "a[href*='/lead/']", "a[href*='view-lead']")
_BUDGET_SELECTORS = (".lead-budget", "[class*='budget']", ".price")


class BarkScraper(BaseScraper):
    def __init__(self):
        super().__init__("Bark")

    async def _query_first(self, root, selectors: tuple[str, ...]):
        for sel in selectors:
            el = await root.query_selector(sel)
            if el:
                return el
        return None

    async def _collect_cards(self) -> list:
        for sel in _CARD_SELECTORS:
            cards = await self.page.query_selector_all(sel)
            if cards:
                return cards
        return []

    async def scrape(self, keyword: str) -> list[dict[str, Any]]:
        leads: list[dict[str, Any]] = []
        query = keyword.strip().replace(" ", "+")
        search_url = _SEARCH_URL.format(keyword=query)

        print(f"[{self.platform_name}] Searching for: {keyword}")
        if not await self.goto_search(search_url):
            return leads

        await self.scroll_page(steps=2)
        job_cards = await self._collect_cards()

        if not job_cards:
            print(
                f"[{self.platform_name}] No lead cards found "
                "(site layout may have changed)."
            )
            return leads

        for card in job_cards:
            try:
                title_elem = await self._query_first(card, _TITLE_SELECTORS)
                if not title_elem:
                    continue

                title = (await title_elem.inner_text()).strip()
                desc_elem = await self._query_first(card, _DESC_SELECTORS)
                description = (
                    (await desc_elem.inner_text()).strip() if desc_elem else ""
                )
                link_elem = await self._query_first(card, _LINK_SELECTORS)
                href = await link_elem.get_attribute("href") if link_elem else ""
                url = self.absolutize_url(href, _BARK_BASE)

                budget_elem = await self._query_first(card, _BUDGET_SELECTORS)
                budget_text = (
                    (await budget_elem.inner_text()).strip()
                    if budget_elem
                    else ""
                )

                if not self.matches_keyword(keyword, title, description):
                    continue

                lead = self.build_lead(
                    title=title,
                    description=description,
                    url=url,
                    budget_value=_parse_budget(budget_text),
                    country="UK",
                )
                if lead:
                    leads.append(lead)

            except Exception as e:
                print(f"[{self.platform_name}] Error parsing card: {e}")

        print(f"[{self.platform_name}] Matched {len(leads)} leads for '{keyword}'")
        return leads
