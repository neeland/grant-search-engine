"""URL canonicalization and fuzzy title/funder deduplication."""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from rapidfuzz import fuzz

TRACKING_PARAMS = {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "fbclid"}


def _normalize_title(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    return " ".join(cleaned.split())


def canonicalize_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    path = parsed.path.rstrip("/") or "/"
    filtered_qs = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in TRACKING_PARAMS
    ]
    filtered_qs.sort()
    return urlunparse((scheme, netloc, path, "", urlencode(filtered_qs), ""))


def find_duplicate_grant_id(
    candidate_title: str,
    candidate_url: str,
    existing_grants: list[tuple[str, str, str]],  # (id, title, official_url)
    *,
    threshold: float = 84.0,
) -> tuple[str | None, float]:
    """Return (matched_grant_id, similarity_score) if candidate likely matches an existing record."""
    canon_candidate = canonicalize_url(candidate_url)
    norm_candidate = _normalize_title(candidate_title)

    for grant_id, existing_title, existing_url in existing_grants:
        if canonicalize_url(existing_url) == canon_candidate:
            return grant_id, 100.0
        score = fuzz.token_set_ratio(norm_candidate, _normalize_title(existing_title))
        if score >= threshold:
            return grant_id, float(score)

    return None, 0.0
