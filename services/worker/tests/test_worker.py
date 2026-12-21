import io
import json
import zipfile

import pytest

from worker.dedup import canonicalize_url, find_duplicate_grant_id
from worker.dump_builder import build_dump_zip_bytes, filter_open_licensed
from worker.extractor import extract_grant_heuristic
from worker.fetcher import extract_clean_html_text
from worker.safety import UnsafeUrlError, is_allowed_by_robots, is_ip_blocked, validate_public_url


def test_ssrf_blocks_private_and_metadata_ips():
    assert is_ip_blocked("127.0.0.1") is True
    assert is_ip_blocked("10.0.0.5") is True
    assert is_ip_blocked("169.254.169.254") is True
    assert is_ip_blocked("192.168.1.10") is True
    assert is_ip_blocked("8.8.8.8") is False


def test_validate_public_url_rejects_bad_schemes_and_localhost():
    with pytest.raises(UnsafeUrlError):
        validate_public_url("file:///etc/passwd", resolve_dns=False)
    with pytest.raises(UnsafeUrlError):
        validate_public_url("http://localhost:5432/secret", resolve_dns=False)
    with pytest.raises(UnsafeUrlError):
        validate_public_url("http://169.254.169.254/latest/meta-data/", resolve_dns=False)
    # Valid literal public IP passes without DNS
    validate_public_url("https://93.184.216.34/grants", resolve_dns=False)


def test_robots_txt_respects_disallow():
    robots = "User-agent: *\nDisallow: /private/\nAllow: /grants/\n"
    assert is_allowed_by_robots(robots, "GrantAtlasBot/1.0", "https://example.org/grants/1") is True
    assert is_allowed_by_robots(robots, "GrantAtlasBot/1.0", "https://example.org/private/x") is False


def test_html_extraction_strips_scripts_and_nav():
    html = "<html><head><script>alert(1)</script><style>.x{}</style></head><body><nav>Menu</nav><main><h1>Travel Grant</h1><p>Apply now</p></main><footer>Copyright</footer></body></html>"
    text = extract_clean_html_text(html)
    assert "Travel Grant" in text
    assert "Apply now" in text
    assert "alert(1)" not in text
    assert "Menu" not in text


def test_heuristic_extractor_detects_travel_and_rolling():
    sample = "ANRF International Travel Grant\nOpen throughout the year on a rolling basis for PhD researchers."
    g = extract_grant_heuristic(sample, "https://anrfonline.in/its", "ANRF", "IN")
    assert g.category == "travel_grant"
    assert g.deadline_type == "rolling"
    assert g.eligible_regions == ["IN"]


def test_dedup_canonical_url_and_fuzzy_title():
    existing = [("g1", "MSCA Postdoctoral Fellowships (Horizon Europe)", "https://example.org/msca/")]
    assert canonicalize_url("https://example.org/msca/?utm_source=x&a=1") == "https://example.org/msca?a=1"
    dup_id, score = find_duplicate_grant_id(
        "Unrelated title",
        "https://example.org/msca?utm_campaign=fall",
        existing,
    )
    assert dup_id == "g1"
    assert score == 100.0

    dup_id2, score2 = find_duplicate_grant_id(
        "MSCA Postdoctoral Fellowship Horizon Europe 2027",
        "https://other.org/call",
        existing,
    )
    assert dup_id2 == "g1"
    assert score2 >= 86.0


def test_open_dump_filters_non_open_licenses():
    rows = [
        {"slug": "open-1", "title": "Open Grant", "license": "CC-BY-SA-4.0", "eligible_regions": ["IN"]},
        {"slug": "open-2", "title": "Official Call", "license": "public_official", "eligible_regions": ["EU"]},
        {"slug": "closed-1", "title": "Proprietary Partner", "license": "proprietary", "eligible_regions": ["US"]},
    ]
    assert len(filter_open_licensed(rows)) == 2
    zip_bytes = build_dump_zip_bytes(rows, [{"slug": "f1", "name": "Funder"}])
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        names = set(zf.namelist())
        assert {"grants.json", "grants.csv", "funders.json", "LICENSE.md", "ATTRIBUTION.md"}.issubset(names)
        exported = json.loads(zf.read("grants.json").decode("utf-8"))
        assert {g["slug"] for g in exported} == {"open-1", "open-2"}
