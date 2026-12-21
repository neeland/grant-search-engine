"""Structured grant extraction with Pydantic validation and hash-gated LLM calls."""

from __future__ import annotations

import json
import re
from typing import Literal

import httpx
from pydantic import BaseModel, Field

from .config import Settings

CategoryLiteral = Literal[
    "research_grant",
    "fellowship",
    "travel_grant",
    "award",
    "scholarship",
    "startup_grant",
]

DeadlineTypeLiteral = Literal["fixed", "rolling", "annual_cycle", "closed", "unknown"]


class ExtractedGrant(BaseModel):
    title: str = Field(min_length=4, max_length=220)
    funder_name: str = Field(min_length=2, max_length=180)
    summary: str = Field(min_length=10, max_length=600)
    description_md: str = Field(min_length=10, max_length=6000)
    eligibility_md: str | None = None
    category: CategoryLiteral = "research_grant"
    career_stages: list[str] = Field(default_factory=list)
    disciplines: list[str] = Field(default_factory=list)
    eligible_regions: list[str] = Field(default_factory=lambda: ["GLOBAL"])
    host_countries: list[str] = Field(default_factory=lambda: ["GLOBAL"])
    applicant_nationalities: list[str] = Field(default_factory=lambda: ["GLOBAL"])
    amount_min: float | None = None
    amount_max: float | None = None
    currency_code: str = "USD"
    deadline_at: str | None = None  # ISO-8601 date/datetime string
    deadline_type: DeadlineTypeLiteral = "unknown"
    official_url: str
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)


def infer_category_heuristic(text: str) -> CategoryLiteral:
    low = text.lower()
    if "travel grant" in low or "travel support" in low or "conference travel" in low:
        return "travel_grant"
    if "fellowship" in low or "postdoctoral" in low:
        return "fellowship"
    if "scholarship" in low:
        return "scholarship"
    if "startup" in low or "ignition grant" in low:
        return "startup_grant"
    if "prize" in low or "award" in low:
        return "award"
    return "research_grant"


def extract_grant_heuristic(clean_text: str, source_url: str, source_name: str, region_code: str) -> ExtractedGrant:
    """Zero-cost fallback extractor used when LLM_API_KEY is unset or budget exhausted."""
    lines = [ln.strip() for ln in clean_text.splitlines() if ln.strip()]
    title = (lines[0] if lines else source_name)[:180]
    summary = " ".join(lines[:4])[:500] if lines else f"Funding call from {source_name}"
    rolling = bool(
        re.search(r"\brolling\b|\bopen throughout\b|\byear[- ]round\b", clean_text, re.IGNORECASE)
    )
    return ExtractedGrant(
        title=title,
        funder_name=source_name,
        summary=summary,
        description_md="\n\n".join(lines[:15])[:4000] or summary,
        category=infer_category_heuristic(clean_text),
        eligible_regions=[region_code.upper()],
        host_countries=[region_code.upper()],
        applicant_nationalities=["GLOBAL"],
        deadline_type="rolling" if rolling else "unknown",
        official_url=source_url,
        confidence=0.45,
    )


def extract_grant_via_llm(
    clean_text: str,
    source_url: str,
    source_name: str,
    region_code: str,
    settings: Settings,
) -> tuple[ExtractedGrant, int]:
    """Extract normalized grant metadata via an OpenAI-compatible JSON-mode endpoint."""
    if not settings.llm_api_key:
        return extract_grant_heuristic(clean_text, source_url, source_name, region_code), 0

    system_prompt = (
        "You extract research grant metadata into strict JSON matching this schema keys: "
        "title, funder_name, summary, description_md, eligibility_md, category "
        "(research_grant|fellowship|travel_grant|award|scholarship|startup_grant), "
        "career_stages, disciplines, eligible_regions (e.g. IN, EU, GB, US, AF, GLOBAL), "
        "host_countries, applicant_nationalities, amount_min, amount_max, currency_code, "
        "deadline_at (ISO-8601 or null), deadline_type (fixed|rolling|annual_cycle|closed|unknown), "
        "official_url, confidence (0.0-1.0). Never fabricate deadlines or amounts; use null if absent."
    )

    payload = {
        "model": settings.llm_extract_model,
        "response_format": {"type": "json_object"},
        "temperature": 0,
        "messages": [
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": f"Source Name: {source_name}\nSource URL: {source_url}\nRegion: {region_code}\n\nTEXT:\n{clean_text[:12000]}",
            },
        ],
    }

    url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    with httpx.Client(timeout=30.0) as client:
        resp = client.post(
            url,
            headers={"Authorization": f"Bearer {settings.llm_api_key}"},
            json=payload,
        )
        resp.raise_for_status()
        body = resp.json()

    content = body["choices"][0]["message"]["content"]
    tokens = int(body.get("usage", {}).get("total_tokens", 0))
    parsed = json.loads(content)
    parsed.setdefault("official_url", source_url)
    parsed.setdefault("funder_name", source_name)
    return ExtractedGrant.model_validate(parsed), tokens


def generate_embedding(text: str, settings: Settings) -> list[float] | None:
    if not settings.llm_api_key or not text.strip():
        return None
    url = f"{settings.llm_base_url.rstrip('/')}/embeddings"
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            url,
            headers={"Authorization": f"Bearer {settings.llm_api_key}"},
            json={"model": settings.embedding_model, "input": text[:6000]},
        )
        resp.raise_for_status()
        vec = resp.json()["data"][0]["embedding"]
        return vec if len(vec) == settings.embedding_dim else None
