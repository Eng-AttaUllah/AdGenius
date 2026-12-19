"""Safe website fetching and content extraction.

Only public http(s) pages are fetched. Redirects are re-validated, responses
are size-limited, robots.txt is respected and JavaScript rendering is optional.
"""

from __future__ import annotations

import asyncio
import colorsys
import logging
import re
from dataclasses import dataclass, field
from io import BytesIO
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup
from PIL import Image, UnidentifiedImageError

from app.config import get_settings
from app.utils.errors import WebsiteError
from app.utils.text import clean_text, normalize_hex_color, unique_strings
from app.utils.url_safety import is_public_hostname, validate_public_url

logger = logging.getLogger(__name__)

USER_AGENT = "Mozilla/5.0 (compatible; AdGeniusBot/0.1; +https://adgenius.local)"
BOT_NAME = "AdGeniusBot"
MAX_TEXT_PER_PAGE = 6500

PAGE_KEYWORDS = {
    "about": 9,
    "company": 8,
    "story": 6,
    "product": 10,
    "service": 10,
    "solution": 8,
    "feature": 7,
    "pricing": 8,
    "price": 6,
    "menu": 8,
    "shop": 9,
    "store": 7,
    "course": 9,
    "program": 7,
    "property": 9,
    "listing": 7,
    "portfolio": 6,
    "work": 4,
    "contact": 5,
    "team": 4,
}

SKIP_EXTENSIONS = (
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",
    ".svg",
    ".pdf",
    ".zip",
    ".mp4",
    ".mp3",
    ".css",
    ".js",
    ".xml",
    ".ico",
)
SKIP_PATHS = ("logout", "login", "signin", "sign-in", "signup", "sign-up", "cart", "checkout", "account", "wp-admin")

SOCIAL_HOSTS = {
    "instagram.com": "instagram",
    "facebook.com": "facebook",
    "fb.com": "facebook",
    "twitter.com": "x",
    "x.com": "x",
    "linkedin.com": "linkedin",
    "youtube.com": "youtube",
    "youtu.be": "youtube",
    "tiktok.com": "tiktok",
    "pinterest.com": "pinterest",
}

_HEX_RE = re.compile(r"#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
_RGB_RE = re.compile(r"rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})", re.I)
_EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)


@dataclass
class FetchedPage:
    url: str
    title: str
    description: str
    headings: list[str]
    text: str
    image_urls: list[str]
    logo_candidates: list[str]
    colors: list[str]
    social_links: dict[str, str]
    emails: list[str]
    phones: list[str]
    contact_url: str | None = None


@dataclass
class WebsiteContent:
    url: str
    final_url: str
    site_name: str
    meta_description: str
    pages: list[FetchedPage] = field(default_factory=list)
    logo_candidates: list[str] = field(default_factory=list)
    imagery_candidates: list[str] = field(default_factory=list)
    brand_colors: list[str] = field(default_factory=list)
    social_links: dict[str, str] = field(default_factory=dict)
    emails: list[str] = field(default_factory=list)
    phones: list[str] = field(default_factory=list)
    contact_url: str | None = None
    used_playwright: bool = False
    notes: list[str] = field(default_factory=list)

    @property
    def combined_text(self) -> str:
        chunks = []
        for page in self.pages:
            chunks.append(f"PAGE: {page.title or page.url}\nURL: {page.url}\n{page.text}")
        return "\n\n".join(chunks)


def _same_site(candidate: str, base: str) -> bool:
    try:
        a = urlsplit(candidate)
        b = urlsplit(base)
    except ValueError:
        return False
    if a.scheme not in {"http", "https"}:
        return False
    host_a = (a.hostname or "").removeprefix("www.")
    host_b = (b.hostname or "").removeprefix("www.")
    return host_a == host_b


def _color_saturation(hex_color: str) -> float:
    value = hex_color.lstrip("#")
    try:
        r, g, b = (int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))
    except (ValueError, IndexError):
        return 0.0
    _h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if v < 0.06 or v > 0.985:
        return 0.0
    return s


def _extract_colors(html: str) -> list[str]:
    counts: dict[str, int] = {}
    for match in _HEX_RE.finditer(html):
        color = normalize_hex_color(match.group(0))
        if color:
            counts[color] = counts.get(color, 0) + 1
    for match in _RGB_RE.finditer(html):
        r, g, b = (min(255, int(part)) for part in match.groups())
        color = f"#{r:02X}{g:02X}{b:02X}"
        counts[color] = counts.get(color, 0) + 1

    ranked = [
        color
        for color, _count in sorted(counts.items(), key=lambda item: item[1], reverse=True)
        if _color_saturation(color) >= 0.14
    ]
    return ranked[:8]


def _logo_score(tag, src: str, page_url: str) -> int:
    haystack = " ".join(
        [
            src,
            str(tag.get("alt", "")),
            str(tag.get("class", "")),
            str(tag.get("id", "")),
            str(tag.get("aria-label", "")),
        ]
    ).lower()
    score = 0
    if "logo" in haystack:
        score += 12
    if tag.find_parent(["header", "nav"]):
        score += 6
    if any(part in (urlsplit(page_url).path or "").lower() for part in ("home", "index")):
        score += 1
    if "icon" in haystack:
        score += 3
    return score


def extract_page(html: str, page_url: str) -> FetchedPage:
    soup = BeautifulSoup(html, "html.parser")

    title_tag = soup.find("title")
    title = clean_text(title_tag.get_text(" ", strip=True) if title_tag else "")
    og_title = soup.find("meta", property="og:title")
    if not title and og_title:
        title = clean_text(og_title.get("content", ""))

    description = ""
    meta_desc = soup.find("meta", attrs={"name": "description"})
    if meta_desc:
        description = clean_text(meta_desc.get("content", ""))
    if not description:
        og_desc = soup.find("meta", property="og:description")
        if og_desc:
            description = clean_text(og_desc.get("content", ""))

    headings: list[str] = []
    for tag in soup.find_all(["h1", "h2", "h3"]):
        value = clean_text(tag.get_text(" ", strip=True))
        if value and value not in headings:
            headings.append(value)
        if len(headings) >= 24:
            break

    # Extract visible text from a separate copy so links/images/navigation in
    # the original tree remain available for analysis below.
    text_soup = BeautifulSoup(html, "html.parser")
    for tag in text_soup.find_all(["script", "style", "noscript", "svg", "nav", "footer", "form", "header"]):
        tag.decompose()
    main = text_soup.find("main") or text_soup.find("article")
    content_root = main if main and len(main.get_text(" ", strip=True)) > 250 else text_soup.body
    if content_root is None:
        content_root = text_soup
    text = clean_text(content_root.get_text(" ", strip=True))[:MAX_TEXT_PER_PAGE]

    image_urls: list[str] = []
    logo_scores: dict[str, int] = {}
    for tag in soup.find_all("img"):
        src = tag.get("src") or tag.get("data-src") or tag.get("data-lazy-src") or ""
        if not src or src.startswith("data:"):
            continue
        absolute = urljoin(page_url, src)
        if urlsplit(absolute).scheme not in {"http", "https"}:
            continue
        image_urls.append(absolute)
        score = _logo_score(tag, src, page_url)
        if score > 0:
            logo_scores[absolute] = max(score, logo_scores.get(absolute, 0))

    for tag, rel_score in (
        (soup.find("link", rel=lambda value: value and "apple-touch-icon" in " ".join(value)), 10),
        (soup.find("link", rel=lambda value: value and "icon" in " ".join(value)), 4),
    ):
        if tag and tag.get("href"):
            absolute = urljoin(page_url, tag.get("href"))
            if urlsplit(absolute).scheme in {"http", "https"}:
                logo_scores[absolute] = max(rel_score, logo_scores.get(absolute, 0))
                image_urls.append(absolute)

    og_image = soup.find("meta", property="og:image")
    og_image_url = None
    if og_image and og_image.get("content"):
        og_image_url = urljoin(page_url, og_image.get("content"))
        image_urls.append(og_image_url)

    logos = [url for url, _score in sorted(logo_scores.items(), key=lambda item: item[1], reverse=True)]

    social_links: dict[str, str] = {}
    emails: list[str] = []
    phones: list[str] = []
    contact_url: str | None = None
    for anchor in soup.find_all("a", href=True):
        href = anchor.get("href", "").strip()
        if not href:
            continue
        absolute = urljoin(page_url, href)
        host = (urlsplit(absolute).hostname or "").lower().removeprefix("www.")
        for domain, platform in SOCIAL_HOSTS.items():
            if host == domain or host.endswith(f".{domain}"):
                social_links.setdefault(platform, absolute)
                break
        if href.lower().startswith("mailto:"):
            email = href[7:].split("?", 1)[0].strip()
            if email:
                emails.append(email)
        if href.lower().startswith("tel:"):
            phone = href[4:].strip()
            if phone:
                phones.append(phone)
        if "contact" in href.lower() and contact_url is None and _same_site(absolute, page_url):
            contact_url = absolute

    for match in _EMAIL_RE.finditer(soup.get_text(" ", strip=True)):
        emails.append(match.group(0))

    return FetchedPage(
        url=page_url,
        title=title,
        description=description,
        headings=headings,
        text=text,
        image_urls=unique_strings(image_urls, limit=40),
        logo_candidates=logos,
        colors=_extract_colors(html),
        social_links=social_links,
        emails=unique_strings(emails, limit=5),
        phones=unique_strings(phones, limit=5),
        contact_url=contact_url,
    )


class WebsiteFetcher:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.timeout = httpx.Timeout(
            self.settings.website_timeout_seconds,
            connect=min(6.0, self.settings.website_timeout_seconds),
        )
        self.headers = {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.8",
        }
        self._robots_cache: dict[str, RobotFileParser | None] = {}

    # --------------------------------------------------------------- fetching
    def _request_bytes(
        self,
        url: str,
        *,
        allowed_types: tuple[str, ...],
        max_bytes: int,
    ) -> tuple[bytes, str, str]:
        """Fetch a URL with manual redirect validation and a hard byte cap."""
        current = validate_public_url(url)
        for _ in range(self.settings.website_max_redirects + 1):
            validate_public_url(current)
            try:
                with httpx.Client(
                    timeout=self.timeout,
                    follow_redirects=False,
                    headers=self.headers,
                ) as client:
                    with client.stream("GET", current) as response:
                        if response.status_code in {301, 302, 303, 307, 308}:
                            location = response.headers.get("location")
                            if not location:
                                raise WebsiteError(
                                    "WEBSITE_UNREACHABLE",
                                    "The website returned an incomplete redirect.",
                                    502,
                                )
                            current = validate_public_url(urljoin(current, location))
                            continue
                        if response.status_code in {401, 403}:
                            raise WebsiteError(
                                "WEBSITE_BLOCKED",
                                "This website does not allow automated access.",
                                422,
                            )
                        if response.status_code >= 400:
                            raise WebsiteError(
                                "WEBSITE_UNREACHABLE",
                                f"The website returned an error (HTTP {response.status_code}).",
                                502,
                            )
                        content_type = response.headers.get("content-type", "").strip()
                        mime_type = content_type.split(";", 1)[0].strip().lower()
                        if allowed_types and not any(mime_type.startswith(value) for value in allowed_types):
                            raise WebsiteError(
                                "WEBSITE_UNSUPPORTED",
                                "The website did not return readable web content.",
                                422,
                            )
                        chunks: list[bytes] = []
                        total = 0
                        for chunk in response.iter_bytes():
                            if not chunk:
                                continue
                            remaining = max_bytes - total
                            if remaining <= 0:
                                break
                            chunks.append(chunk[:remaining])
                            total += len(chunk[:remaining])
                            if total >= max_bytes:
                                break
                        return b"".join(chunks), content_type, str(response.url)
            except WebsiteError:
                raise
            except httpx.TimeoutException as exc:
                raise WebsiteError(
                    "WEBSITE_TIMEOUT",
                    "The website took too long to respond. Please try again.",
                    504,
                ) from exc
            except httpx.HTTPError as exc:
                logger.info("Website request failed for %s: %s", current, exc)
                raise WebsiteError(
                    "WEBSITE_UNREACHABLE",
                    "We could not reach that website. Check the address and try again.",
                    502,
                ) from exc
        raise WebsiteError("TOO_MANY_REDIRECTS", "The website redirected too many times.", 422)

    def _fetch_html(self, url: str) -> tuple[str, str]:
        data, _content_type, final_url = self._request_bytes(
            url,
            allowed_types=("text/html", "application/xhtml+xml"),
            max_bytes=self.settings.website_max_bytes,
        )
        encoding = "utf-8"
        match = re.search(r"charset=([\w-]+)", _content_type)
        if match:
            encoding = match.group(1)
        try:
            html = data.decode(encoding, errors="replace")
        except LookupError:
            html = data.decode("utf-8", errors="replace")
        return html, final_url

    def _robots_for(self, url: str) -> RobotFileParser | None:
        parsed = urlsplit(url)
        robots_url = urlunsplit((parsed.scheme, parsed.netloc, "/robots.txt", "", ""))
        if robots_url in self._robots_cache:
            return self._robots_cache[robots_url]
        parser: RobotFileParser | None = None
        try:
            data, _content_type, _final = self._request_bytes(
                robots_url,
                allowed_types=("text/plain", "text/html"),
                max_bytes=512_000,
            )
        except WebsiteError as exc:
            if exc.code in {"WEBSITE_BLOCKED"}:
                parser = RobotFileParser()
                parser.set_url(robots_url)
                parser.parse(["User-agent: *", "Disallow: /"])
                self._robots_cache[robots_url] = parser
                return parser
            # A missing robots.txt means crawling is allowed.
            self._robots_cache[robots_url] = None
            return None
        parser = RobotFileParser()
        parser.set_url(robots_url)
        parser.parse(data.decode("utf-8", errors="replace").splitlines())
        self._robots_cache[robots_url] = parser
        return parser

    @staticmethod
    def _allowed_by_robots(parser: RobotFileParser | None, url: str) -> bool:
        if parser is None:
            return True
        return parser.can_fetch(BOT_NAME, url) and parser.can_fetch("*", url)

    def _discover_links(self, html: str, base_url: str) -> list[str]:
        soup = BeautifulSoup(html, "html.parser")
        scored: dict[str, int] = {}
        for anchor in soup.find_all("a", href=True):
            href = anchor["href"].strip()
            if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            absolute = urljoin(base_url, href)
            parsed = urlsplit(absolute)
            if parsed.scheme not in {"http", "https"} or not _same_site(absolute, base_url):
                continue
            path = parsed.path.lower().rstrip("/")
            if any(path.endswith(ext) for ext in SKIP_EXTENSIONS):
                continue
            if any(skip in path for skip in SKIP_PATHS):
                continue
            if parsed.query and len(parsed.query) > 60:
                continue
            clean_url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", "", ""))
            if clean_url.rstrip("/") == base_url.rstrip("/"):
                continue
            anchor_text = clean_text(anchor.get_text(" ", strip=True)).lower()
            haystack = f"{path} {anchor_text}"
            score = sum(points for keyword, points in PAGE_KEYWORDS.items() if keyword in haystack)
            if score > 0:
                scored[clean_url] = max(score, scored.get(clean_url, 0))
        return [
            url
            for url, _score in sorted(scored.items(), key=lambda item: item[1], reverse=True)
        ]

    # -------------------------------------------------------------- playwright
    async def _render_with_playwright(self, url: str) -> str | None:
        try:
            from playwright.async_api import async_playwright
        except ImportError:
            return None

        loop = asyncio.get_running_loop()

        async def is_safe_request(request_url: str) -> bool:
            parsed = urlsplit(request_url)
            if parsed.scheme in {"data", "blob"}:
                return True
            if parsed.scheme not in {"http", "https"} or not parsed.hostname:
                return False
            return await loop.run_in_executor(None, is_public_hostname, parsed.hostname)

        try:
            async with async_playwright() as playwright:
                try:
                    browser = await playwright.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
                except Exception:  # noqa: BLE001 - sandbox fallback for containers
                    browser = await playwright.chromium.launch(
                        headless=True, args=["--disable-dev-shm-usage", "--no-sandbox"]
                    )
                context = await browser.new_context(
                    user_agent=USER_AGENT,
                    viewport={"width": 1440, "height": 1000},
                    java_script_enabled=True,
                )
                page = await context.new_page()

                async def route_handler(route):  # type: ignore[no-untyped-def]
                    if await is_safe_request(route.request.url):
                        await route.continue_()
                    else:
                        await route.abort()

                await page.route("**/*", route_handler)
                try:
                    await page.goto(url, wait_until="networkidle", timeout=20_000)
                except Exception:  # noqa: BLE001 - content may still be usable
                    try:
                        await page.wait_for_timeout(1500)
                    except Exception:  # noqa: BLE001
                        pass
                html = await page.content()
                await context.close()
                await browser.close()
                return html
        except Exception as exc:  # noqa: BLE001
            logger.info("Playwright rendering unavailable for %s: %s", url, exc)
            return None

    # ------------------------------------------------------------------- main
    def fetch(self, url: str) -> WebsiteContent:
        normalized = validate_public_url(url)
        robots = self._robots_for(normalized)
        if not self._allowed_by_robots(robots, normalized):
            raise WebsiteError(
                "WEBSITE_BLOCKED",
                "This website's robots.txt does not allow automated analysis.",
                422,
            )

        home_html, final_url = self._fetch_html(normalized)
        home_page = extract_page(home_html, final_url)
        pages: list[FetchedPage] = [home_page]
        notes = ["Respected the website's robots.txt rules."]

        if len(home_page.text) < 350 and self.settings.playwright_enabled:
            rendered = asyncio.run(self._render_with_playwright(final_url))
            if rendered:
                rendered_page = extract_page(rendered, final_url)
                if len(rendered_page.text) > len(home_page.text):
                    pages[0] = rendered_page
                    home_page = rendered_page
                    notes.append("Used a headless browser to render JavaScript content.")
                    home_html = rendered

        links = self._discover_links(home_html, final_url)
        for link in links:
            if len(pages) >= self.settings.website_max_pages:
                break
            if not self._allowed_by_robots(robots, link):
                continue
            try:
                html, page_url = self._fetch_html(link)
                page = extract_page(html, page_url)
                if page.text or page.title:
                    pages.append(page)
            except WebsiteError as exc:
                notes.append(f"Skipped {urlsplit(link).path or '/'}: {exc.message}")

        all_text = "\n".join(page.text for page in pages)
        meta_description = next((page.description for page in pages if page.description), "")
        if len(all_text.strip()) < 80 and not meta_description:
            raise WebsiteError(
                "WEBSITE_INSUFFICIENT_CONTENT",
                "We could not find enough readable information on this website. "
                "Try another page or use the manual business form.",
                422,
            )

        logo_candidates: list[str] = []
        imagery_candidates: list[str] = []
        colors: list[str] = []
        socials: dict[str, str] = {}
        emails: list[str] = []
        phones: list[str] = []
        contact_url: str | None = None
        for index, page in enumerate(pages):
            logo_candidates.extend(page.logo_candidates[:6])
            # og:image / product-like imagery, excluding likely logos.
            for image_url in page.image_urls[:12]:
                if "logo" not in image_url.lower() and image_url not in logo_candidates:
                    imagery_candidates.append(image_url)
            colors.extend(page.colors)
            for platform, link in page.social_links.items():
                socials.setdefault(platform, link)
            emails.extend(page.emails)
            phones.extend(page.phones)
            if index == 0:
                contact_url = page.contact_url

        # Theme colour is a strong brand signal.
        theme_color = BeautifulSoup(home_html, "html.parser").find("meta", attrs={"name": "theme-color"})
        if theme_color and theme_color.get("content"):
            normalized_color = normalize_hex_color(theme_color.get("content", ""))
            if normalized_color:
                colors.insert(0, normalized_color)

        site_name = home_page.title.split("|")[0].split("—")[0].strip() if home_page.title else ""

        return WebsiteContent(
            url=normalized,
            final_url=final_url,
            site_name=site_name,
            meta_description=meta_description,
            pages=pages,
            logo_candidates=unique_strings(logo_candidates, limit=10),
            imagery_candidates=unique_strings(imagery_candidates, limit=10),
            brand_colors=unique_strings(colors, limit=6),
            social_links=socials,
            emails=unique_strings(emails, limit=5),
            phones=unique_strings(phones, limit=5),
            contact_url=contact_url,
            used_playwright=any("headless browser" in note for note in notes),
            notes=notes,
        )

    def download_image(self, url: str) -> tuple[bytes, str, str]:
        """Download a public image safely. Returns (bytes, format, content_type)."""
        normalized = validate_public_url(url)
        if not self._allowed_by_robots(self._robots_for(normalized), normalized):
            raise WebsiteError(
                "WEBSITE_BLOCKED",
                "robots.txt does not allow downloading this image.",
                422,
            )
        data, content_type, _final = self._request_bytes(
            url,
            allowed_types=("image/png", "image/jpeg", "image/jpg", "image/webp"),
            max_bytes=min(6 * 1024 * 1024, self.settings.max_upload_mb * 1024 * 1024),
        )
        try:
            with Image.open(BytesIO(data)) as probe:
                image_format = (probe.format or "").upper()
                probe.verify()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise WebsiteError("UNSUPPORTED_IMAGE", "A website image could not be read.", 422) from exc
        if image_format not in {"PNG", "JPEG", "WEBP"}:
            raise WebsiteError("UNSUPPORTED_IMAGE", "A website image used an unsupported format.", 422)
        return data, image_format, content_type
