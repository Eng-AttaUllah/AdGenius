"""Website extraction and safe fetching tests (no real network calls)."""

from __future__ import annotations

from urllib.robotparser import RobotFileParser

import pytest

from app.services.website_fetcher import FetchedPage, WebsiteContent, WebsiteFetcher, extract_page
from app.utils.errors import WebsiteError

HOME_HTML = """
<!doctype html><html><head>
<title>Harbor &amp; Hearth | Neighbourhood Café</title>
<meta name="description" content="Fresh coffee and seasonal brunch in the heart of the city.">
<meta name="theme-color" content="#0B1F3A">
<meta property="og:image" content="/images/interior.jpg">
<link rel="apple-touch-icon" href="/apple-icon.png">
<style>
  body { color: #FFFFFF; background: #0b1f3a; }
  .btn { background-color: #E0A45B; border-color: rgb(224, 164, 91); }
  .muted { color: #777777; }
</style>
</head><body>
<header><a href="/"><img src="/images/logo.png" alt="Harbor & Hearth logo" class="site-logo"></a>
<nav><a href="/about">About us</a><a href="/menu">Menu</a><a href="/contact">Contact</a></nav></header>
<main>
<h1>Fresh coffee, seasonal plates</h1>
<p>Harbor & Hearth is a neighbourhood café serving single-origin coffee roasted in small batches and a seasonal brunch menu.</p>
<p>Visit us for weekend brunch, pastries and warm hospitality.</p>
<img src="/images/coffee.jpg" alt="coffee">
<a href="https://www.instagram.com/harborhearth">Instagram</a>
<a href="mailto:hello@harborhearth.example">Email</a>
<a href="tel:+15551234567">Call</a>
</main>
<footer>Copyright Harbor & Hearth</footer>
</body></html>
"""

ABOUT_HTML = """
<html><head><title>About | Harbor &amp; Hearth</title></head><body>
<main><h1>Our story</h1><p>Founded by two neighbours who love coffee, Harbor & Hearth roasts beans in small batches every week.</p></main>
</body></html>
"""


def test_extract_page_structure():
    page = extract_page(HOME_HTML, "https://example.com/")
    assert page.title.startswith("Harbor & Hearth")
    assert page.description.startswith("Fresh coffee")
    assert "Fresh coffee, seasonal plates" in page.headings
    assert "single-origin coffee" in page.text
    assert "Copyright" not in page.text  # footer removed from main content
    assert "https://example.com/images/logo.png" in page.logo_candidates
    assert "https://example.com/images/coffee.jpg" in page.image_urls
    assert "#0B1F3A" in page.colors
    assert "#E0A45B" in page.colors
    assert "#FFFFFF" not in page.colors
    assert page.social_links.get("instagram") == "https://www.instagram.com/harborhearth"
    assert "hello@harborhearth.example" in page.emails
    assert "+15551234567" in page.phones
    assert page.contact_url == "https://example.com/contact"


def test_fetch_discovers_pages_and_aggregates(monkeypatch):
    fetcher = WebsiteFetcher()
    monkeypatch.setattr("app.services.website_fetcher.validate_public_url", lambda url: url)
    monkeypatch.setattr(fetcher, "_robots_for", lambda url: None)

    def fake_fetch(url):
        if "about" in url:
            return ABOUT_HTML, url
        if "menu" in url:
            return "<html><head><title>Menu</title></head><body><main><h1>Menu</h1><p>Seasonal brunch plates, pastries and coffee.</p></main></body></html>", url
        if "contact" in url:
            return "<html><head><title>Contact</title></head><body><main><h1>Contact</h1><p>Find us on the corner of Harbor Street.</p></main></body></html>", url
        return HOME_HTML, "https://example.com/"

    monkeypatch.setattr(fetcher, "_fetch_html", fake_fetch)
    content = fetcher.fetch("https://example.com/")
    assert isinstance(content, WebsiteContent)
    assert len(content.pages) == 4
    assert content.pages[1].url == "https://example.com/about"
    assert any("roasts beans in small batches" in page.text for page in content.pages[1:])
    assert content.site_name.startswith("Harbor & Hearth")
    assert content.brand_colors[0] == "#0B1F3A"
    assert content.logo_candidates
    assert content.emails
    assert content.notes


def test_fetch_respects_robots_disallow(monkeypatch):
    fetcher = WebsiteFetcher()
    parser = RobotFileParser()
    parser.parse(["User-agent: *", "Disallow: /"])
    monkeypatch.setattr("app.services.website_fetcher.validate_public_url", lambda url: url)
    monkeypatch.setattr(fetcher, "_robots_for", lambda url: parser)
    with pytest.raises(WebsiteError) as excinfo:
        fetcher.fetch("https://example.com/")
    assert excinfo.value.code == "WEBSITE_BLOCKED"


def test_fetch_rejects_insufficient_content(monkeypatch):
    fetcher = WebsiteFetcher()
    monkeypatch.setattr("app.services.website_fetcher.validate_public_url", lambda url: url)
    monkeypatch.setattr(fetcher, "_robots_for", lambda url: None)
    monkeypatch.setattr(
        fetcher,
        "_fetch_html",
        lambda url: ("<html><head><title>Empty</title></head><body>Hi</body></html>", url),
    )
    with pytest.raises(WebsiteError) as excinfo:
        fetcher.fetch("https://example.com/")
    assert excinfo.value.code == "WEBSITE_INSUFFICIENT_CONTENT"


def test_fetch_blocks_localhost_before_network():
    fetcher = WebsiteFetcher()
    with pytest.raises(Exception) as excinfo:
        fetcher.fetch("http://127.0.0.1:8000/")
    assert getattr(excinfo.value, "code", None) in {"UNSAFE_URL", "INVALID_URL"}


def test_page_url_helpers():
    page = FetchedPage(
        url="https://example.com/",
        title="Example",
        description="",
        headings=[],
        text="Some content",
        image_urls=[],
        logo_candidates=[],
        colors=[],
        social_links={},
        emails=[],
        phones=[],
    )
    assert page.url == "https://example.com/"
