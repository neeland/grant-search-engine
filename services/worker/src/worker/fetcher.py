"""HTTP / PDF / RSS / optional Playwright fetcher with ETag + SHA-256 change detection."""

from __future__ import annotations

import hashlib
import io
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse

import feedparser
import httpx
from bs4 import BeautifulSoup
from pypdf import PdfReader

from .config import Settings
from .safety import DomainRateLimiter, UnsafeUrlError, is_allowed_by_robots, validate_public_url


@dataclass
class FetchResult:
    status_code: int
    not_modified: bool
    final_url: str
    content_type: str
    etag: str | None
    last_modified: str | None
    raw_bytes: bytes
    clean_text: str
    content_sha256: str


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def extract_clean_html_text(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "nav", "footer", "header"]):
        tag.decompose()
    lines = [line.strip() for line in soup.get_text(separator="\n").splitlines()]
    cleaned = [line for line in lines if line]
    return "\n".join(cleaned)


def extract_pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    chunks: list[str] = []
    for page in reader.pages[:40]:
        text = page.extract_text() or ""
        if text.strip():
            chunks.append(text.strip())
    return "\n\n".join(chunks)


def extract_feed_text(raw: str) -> str:
    parsed = feedparser.parse(raw)
    parts: list[str] = []
    for entry in parsed.entries[:25]:
        title = getattr(entry, "title", "")
        link = getattr(entry, "link", "")
        summary = getattr(entry, "summary", "")
        parts.append(f"TITLE: {title}\nURL: {link}\nSUMMARY: {extract_clean_html_text(summary)}")
    return "\n\n---\n\n".join(parts)


def check_robots(client: httpx.Client, url: str, user_agent: str) -> bool:
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    try:
        validate_public_url(robots_url)
        resp = client.get(robots_url, headers={"User-Agent": user_agent}, timeout=8.0)
        if resp.status_code == 200:
            return is_allowed_by_robots(resp.text, user_agent, url)
    except UnsafeUrlError:
        return False
    except (httpx.HTTPError, OSError):
        return True
    return True


def fetch_source(
    url: str,
    settings: Settings,
    limiter: DomainRateLimiter,
    *,
    source_type: str = "html",
    etag: str | None = None,
    last_modified: str | None = None,
    resolve_dns: bool = True,
) -> FetchResult:
    validate_public_url(url, resolve_dns=resolve_dns)
    headers = {"User-Agent": settings.worker_user_agent}
    if etag:
        headers["If-None-Match"] = etag
    if last_modified:
        headers["If-Modified-Since"] = last_modified

    current_url = url
    max_redirects = 5

    with httpx.Client(follow_redirects=False, timeout=settings.worker_request_timeout_seconds) as client:
        if not check_robots(client, current_url, settings.worker_user_agent):
            raise UnsafeUrlError(f"Disallowed by robots.txt: {current_url}")

        for _ in range(max_redirects + 1):
            limiter.wait(current_url)
            resp = client.get(current_url, headers=headers)

            if resp.status_code in (301, 302, 303, 307, 308):
                loc = resp.headers.get("location")
                if not loc:
                    break
                next_url = urljoin(current_url, loc)
                validate_public_url(next_url, resolve_dns=resolve_dns)
                current_url = next_url
                continue

            if resp.status_code == 304:
                return FetchResult(
                    status_code=304,
                    not_modified=True,
                    final_url=current_url,
                    content_type="",
                    etag=resp.headers.get("etag") or etag,
                    last_modified=resp.headers.get("last-modified") or last_modified,
                    raw_bytes=b"",
                    clean_text="",
                    content_sha256="",
                )

            resp.raise_for_status()
            raw = resp.content[: settings.worker_max_response_bytes]
            ctype = resp.headers.get("content-type", "").lower()

            if source_type == "pdf" or "application/pdf" in ctype or current_url.lower().endswith(".pdf"):
                clean = extract_pdf_text(raw)
            elif source_type == "rss" or "xml" in ctype:
                clean = extract_feed_text(raw.decode("utf-8", errors="replace"))
            else:
                clean = extract_clean_html_text(raw.decode("utf-8", errors="replace"))

            return FetchResult(
                status_code=resp.status_code,
                not_modified=False,
                final_url=current_url,
                content_type=ctype,
                etag=resp.headers.get("etag"),
                last_modified=resp.headers.get("last-modified"),
                raw_bytes=raw,
                clean_text=clean,
                content_sha256=sha256_text(clean),
            )

    raise RuntimeError(f"Too many redirects while fetching {url}")
