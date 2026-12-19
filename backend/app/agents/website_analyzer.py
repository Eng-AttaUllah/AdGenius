"""AGENT 1 — Website analyzer.

Turns a public website into structured, source-grounded content for the
business-understanding agent. Network safety lives in services.website_fetcher.
"""

from __future__ import annotations

from app.services.website_fetcher import WebsiteContent, WebsiteFetcher


class WebsiteAnalyzer:
    def __init__(self, fetcher: WebsiteFetcher | None = None) -> None:
        self.fetcher = fetcher or WebsiteFetcher()

    def analyze(self, url: str) -> WebsiteContent:
        return self.fetcher.fetch(url)

    def download_image(self, url: str) -> tuple[bytes, str, str]:
        return self.fetcher.download_image(url)
