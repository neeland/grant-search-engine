"""CLI entrypoints executed locally, via Docker Compose, or by Cloud Run Jobs."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import httpx
import psycopg
import typer
from psycopg.rows import dict_row

from .alerts import build_alert_digest_email, send_email
from .config import Settings
from .dedup import find_duplicate_grant_id
from .dump_builder import build_dump_zip_bytes, save_dump_local
from .extractor import extract_grant_via_llm
from .fetcher import fetch_source
from .safety import DomainRateLimiter, UnsafeUrlError

app = typer.Typer(help="GrantAtlas scheduled ingestion, alert, and open-data dump worker.")


@app.command()
def health() -> None:
    """Verify worker configuration and PostgreSQL connectivity."""
    settings = Settings()
    with psycopg.connect(settings.database_url, connect_timeout=5) as conn:
        row = conn.execute("SELECT 1 AS ok").fetchone()
    typer.echo(f"worker health ok: db={row}")


@app.command()
def ingest(region: str = typer.Option("", help="Optional region code filter (e.g. IN, EU)")) -> None:
    """Fetch due grant_sources, skip unchanged pages via ETag/SHA-256, extract candidates."""
    settings = Settings()
    limiter = DomainRateLimiter(settings.worker_per_domain_delay_seconds)
    tokens_spent = 0
    fetched = 0
    changed = 0
    candidates_created = 0
    errors: list[str] = []

    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        existing_rows = conn.execute(
            "SELECT id::text, title, official_url FROM grants"
        ).fetchall()
        existing_tuples = [(r["id"], r["title"], r["official_url"]) for r in existing_rows]

        run_row = conn.execute(
            "INSERT INTO grant_ingest_runs (region_code, status) VALUES (%s, 'running') RETURNING id::text",
            (region or None,),
        ).fetchone()
        run_id = run_row["id"]
        conn.commit()

        query = "SELECT * FROM grant_sources WHERE enabled = TRUE"
        params: tuple = ()
        if region:
            query += " AND region_code = %s"
            params = (region.upper(),)
        sources = conn.execute(query, params).fetchall()

        for src in sources:
            if tokens_spent >= settings.ingest_max_tokens_per_run:
                errors.append("Per-run LLM token budget reached; stopping early.")
                break
            try:
                res = fetch_source(
                    src["url"],
                    settings,
                    limiter,
                    source_type=src["source_type"],
                    etag=src.get("etag"),
                    last_modified=src.get("last_modified"),
                )
                fetched += 1

                if res.not_modified or (
                    res.content_sha256 and res.content_sha256 == src.get("content_sha256")
                ):
                    conn.execute(
                        "UPDATE grant_sources SET last_fetched_at = NOW(), consecutive_failures = 0, health_status = 'healthy' WHERE id = %s",
                        (src["id"],),
                    )
                    conn.commit()
                    continue

                changed += 1
                snapshot_dir = Path(settings.local_storage_dir) / "snapshots" / str(src["id"])
                snapshot_dir.mkdir(parents=True, exist_ok=True)
                snap_path = snapshot_dir / f"{res.content_sha256[:16]}.txt"
                snap_path.write_text(res.clean_text[:50_000], encoding="utf-8")

                extracted, tok = extract_grant_via_llm(
                    res.clean_text,
                    res.final_url,
                    src["name"],
                    src["region_code"],
                    settings,
                )
                tokens_spent += tok

                matched_id, sim = find_duplicate_grant_id(
                    extracted.title, extracted.official_url, existing_tuples
                )
                conn.execute(
                    """
                    INSERT INTO grant_candidates (
                        source_id, ingest_run_id, origin, source_url, snapshot_uri,
                        extracted_json, diff_json, matched_grant_id, confidence_score, review_status
                    ) VALUES (%s, %s, 'scraper', %s, %s, %s::jsonb, %s::jsonb, %s, %s, 'pending')
                    """,
                    (
                        src["id"],
                        run_id,
                        res.final_url,
                        f"file://{snap_path}",
                        json.dumps(extracted.model_dump()),
                        json.dumps({"dedup_similarity": sim, "changed_sha256": res.content_sha256}),
                        matched_id,
                        extracted.confidence,
                    ),
                )
                candidates_created += 1

                conn.execute(
                    """
                    UPDATE grant_sources
                    SET etag = %s, last_modified = %s, content_sha256 = %s,
                        last_fetched_at = NOW(), consecutive_failures = 0,
                        health_status = 'healthy', last_error = NULL
                    WHERE id = %s
                    """,
                    (res.etag, res.last_modified, res.content_sha256, src["id"]),
                )
                conn.commit()
            except (httpx.HTTPError, UnsafeUrlError, ValueError, RuntimeError, OSError) as exc:
                err_msg = f"{src['name']}: {exc}"
                errors.append(err_msg)
                conn.execute(
                    """
                    UPDATE grant_sources
                    SET consecutive_failures = consecutive_failures + 1,
                        health_status = CASE WHEN consecutive_failures >= 2 THEN 'failing' ELSE 'degraded' END,
                        last_error = %s, last_fetched_at = NOW()
                    WHERE id = %s
                    """,
                    (str(exc)[:500], src["id"]),
                )
                conn.commit()

        conn.execute(
            """
            UPDATE grant_ingest_runs
            SET status = %s, pages_fetched = %s, pages_changed = %s,
                candidates_created = %s, tokens_used = %s, error_summary = %s, finished_at = NOW()
            WHERE id = %s
            """,
            (
                "completed_with_errors" if errors else "completed",
                fetched,
                changed,
                candidates_created,
                tokens_spent,
                "\n".join(errors)[:2000] if errors else None,
                run_id,
            ),
        )
        conn.commit()

    typer.echo(
        f"Ingest finished: fetched={fetched}, changed={changed}, candidates={candidates_created}, tokens={tokens_spent}"
    )


@app.command()
def alerts() -> None:
    """Send idempotent email digests for active saved searches."""
    settings = Settings()
    today_key = datetime.now(UTC).strftime("%Y-%m-%d")
    sent = 0

    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        saved = conn.execute(
            """
            SELECT s.id::text, s.user_id, s.name, s.query_text, s.cadence, u.email
            FROM saved_searches s
            JOIN "user" u ON u.id = s.user_id
            WHERE s.enabled = TRUE
            """
        ).fetchall()

        for alert in saved:
            alert_key = f"saved_search:{alert['id']}:{today_key}"
            exists = conn.execute(
                "SELECT 1 FROM alert_deliveries WHERE user_id = %s AND alert_key = %s",
                (alert["user_id"], alert_key),
            ).fetchone()
            if exists:
                continue

            q = (alert["query_text"] or "").strip()
            if q:
                matches = conn.execute(
                    """
                    SELECT slug, title, funder_name, deadline_at, deadline_type
                    FROM grants
                    WHERE status IN ('active', 'expiring_soon')
                      AND search_vector @@ websearch_to_tsquery('english', %s)
                    ORDER BY deadline_at ASC NULLS LAST
                    LIMIT 10
                    """,
                    (q,),
                ).fetchall()
            else:
                matches = conn.execute(
                    """
                    SELECT slug, title, funder_name, deadline_at, deadline_type
                    FROM grants
                    WHERE status IN ('active', 'expiring_soon')
                    ORDER BY created_at DESC
                    LIMIT 10
                    """
                ).fetchall()

            if not matches:
                continue

            subject, text_body, html_body = build_alert_digest_email(
                alert["email"], alert["name"], matches, settings.app_url
            )
            send_email(settings, alert["email"], subject, text_body, html_body)

            conn.execute(
                """
                INSERT INTO alert_deliveries (user_id, saved_search_id, alert_key, channel)
                VALUES (%s, %s, %s, 'email')
                """,
                (alert["user_id"], alert["id"], alert_key),
            )
            conn.execute(
                "UPDATE saved_searches SET last_sent_at = NOW() WHERE id = %s",
                (alert["id"],),
            )
            conn.commit()
            sent += 1

    typer.echo(f"Alerts dispatched: {sent}")


@app.command("build-dump")
def build_dump() -> None:
    """Export open-licensed active grants to a versioned ZIP archive."""
    settings = Settings()
    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        grants_rows = conn.execute(
            """
            SELECT slug, title, summary, funder_name, category::text, career_stages,
                   disciplines, eligible_regions, host_countries, applicant_nationalities,
                   amount_min::text, amount_max::text, currency_code,
                   deadline_at::text, deadline_type::text, official_url,
                   license, attribution_url, attribution_note
            FROM grants
            WHERE status IN ('active', 'expiring_soon')
            ORDER BY slug ASC
            """
        ).fetchall()
        funder_rows = conn.execute(
            """
            SELECT slug, name, short_name, institution_type::text,
                   country_code, region_code, website_url, description
            FROM funders
            ORDER BY name ASC
            """
        ).fetchall()

    zip_bytes = build_dump_zip_bytes(grants_rows, funder_rows)
    out_path = save_dump_local(zip_bytes, settings.local_storage_dir)
    typer.echo(f"Built open-data dump ({len(zip_bytes)} bytes) at {out_path}")


if __name__ == "__main__":
    app()
