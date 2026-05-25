"""RemoteOK scraper — uses the public JSON API (no Playwright).

Kept for backwards compatibility; the workflow uses RemoteOKApiScraper via registry.
"""

from __future__ import annotations

from src.scrapers.remoteok_api_scraper import RemoteOKApiScraper


class RemoteOKScraper(RemoteOKApiScraper):
    """Same as RemoteOKApiScraper; browser scraping removed for reliability."""

    pass
