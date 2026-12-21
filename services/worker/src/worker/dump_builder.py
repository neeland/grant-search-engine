"""Idempotent open-data dump builder (filters strictly to open-licensed grants)."""

from __future__ import annotations

import csv
import io
import json
import zipfile
from pathlib import Path

OPEN_LICENSES = ("public_official", "CC0", "CC-BY-4.0", "CC-BY-SA-4.0")


def filter_open_licensed(rows: list[dict]) -> list[dict]:
    return [r for r in rows if r.get("license") in OPEN_LICENSES]


def build_dump_zip_bytes(grant_rows: list[dict], funder_rows: list[dict]) -> bytes:
    open_grants = filter_open_licensed(grant_rows)
    buf = io.BytesIO()

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("grants.json", json.dumps(open_grants, indent=2, default=str))
        zf.writestr("funders.json", json.dumps(funder_rows, indent=2, default=str))

        csv_buf = io.StringIO()
        fieldnames = [
            "slug",
            "title",
            "funder_name",
            "category",
            "eligible_regions",
            "disciplines",
            "career_stages",
            "amount_min",
            "amount_max",
            "currency_code",
            "deadline_at",
            "deadline_type",
            "official_url",
            "license",
            "attribution_url",
        ]
        writer = csv.DictWriter(csv_buf, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in open_grants:
            formatted = dict(row)
            for list_col in ("eligible_regions", "disciplines", "career_stages"):
                if isinstance(formatted.get(list_col), list):
                    formatted[list_col] = ";".join(formatted[list_col])
            writer.writerow(formatted)
        zf.writestr("grants.csv", csv_buf.getvalue())

        zf.writestr(
            "LICENSE.md",
            "# GrantAtlas Open Data Export License\n\n"
            "Each record in `grants.json` and `grants.csv` carries an explicit `license` field.\n"
            "Records marked `CC-BY-SA-4.0` must retain attribution and ShareAlike licensing.\n",
        )
        zf.writestr(
            "ATTRIBUTION.md",
            "# Attribution\n\n"
            "Source URLs are preserved in `official_url` and `attribution_url`.\n"
            "Optional imports originating from India Grants retain attribution to https://indiagrants.org (CC BY-SA 4.0).\n",
        )

    return buf.getvalue()


def save_dump_local(zip_bytes: bytes, base_dir: str) -> Path:
    target = Path(base_dir) / "dumps" / "latest.zip"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(zip_bytes)
    return target
