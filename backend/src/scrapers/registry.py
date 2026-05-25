"""Register all lead scrapers (API + browser)."""

from __future__ import annotations

from src.config import SCRAPE_INCLUDE_BARK
from src.scrapers.arbeitnow_api_scraper import ArbeitnowApiScraper
from src.scrapers.bark_scraper import BarkScraper
from src.scrapers.jobicy_api_scraper import JobicyApiScraper
from src.scrapers.remoteok_api_scraper import RemoteOKApiScraper
from src.scrapers.remotive_api_scraper import RemotiveApiScraper


def get_scrapers():
    """Return scrapers in run order (API first, optional browser last)."""
    scrapers = [
        RemoteOKApiScraper(),
        RemotiveApiScraper(),
        ArbeitnowApiScraper(),
        JobicyApiScraper(),
    ]
    if SCRAPE_INCLUDE_BARK:
        scrapers.append(BarkScraper())
    return scrapers


def scrape_platform_names() -> list[str]:
    return [s.platform_name for s in get_scrapers()]


def scrape_platforms_label() -> str:
    names = scrape_platform_names()
    if not names:
        return "job boards"
    if len(names) == 1:
        return names[0]
    if len(names) == 2:
        return f"{names[0]} & {names[1]}"
    return f"{', '.join(names[:-1])}, and {names[-1]}"
