import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getLocalObject } from "@/lib/storage";
import { getPool } from "@/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "zip";
  const env = getEnv();

  // Direct JSON export of open-licensed records for instant self-serve use
  if (format === "json") {
    const pool = getPool();
    const res = await pool.query(`
      SELECT slug, title, summary, funder_name, category, career_stages,
             disciplines, eligible_regions, host_countries, applicant_nationalities,
             amount_min, amount_max, currency_code, deadline_at, deadline_type,
             official_url, license, attribution_url, attribution_note, verified_at
      FROM grants
      WHERE status IN ('active', 'expiring_soon')
        AND license IN ('public_official', 'CC0', 'CC-BY-4.0', 'CC-BY-SA-4.0')
      ORDER BY updated_at DESC
    `);

    return NextResponse.json(
      {
        generatedAt: new Date().toISOString(),
        licenseNote:
          "Individual records carry their own license field; CC-BY-SA-4.0 rows must retain attribution and ShareAlike terms.",
        count: res.rows.length,
        grants: res.rows,
      },
      {
        headers: {
          "Content-Disposition": 'attachment; filename="grantatlas-open-grants.json"',
          "Cache-Control": "public, s-maxage=300",
        },
      },
    );
  }

  if (env.STORAGE_BACKEND === "gcs" && env.GCS_BUCKET) {
    return NextResponse.redirect(
      `https://storage.googleapis.com/${env.GCS_BUCKET}/dumps/latest.zip`,
      302,
    );
  }

  const zipBuf = await getLocalObject("dumps/latest.zip");
  if (!zipBuf) {
    return NextResponse.json(
      {
        error: "ZIP snapshot has not been built yet. Run worker build-dump or use ?format=json.",
      },
      { status: 404 },
    );
  }

  return new NextResponse(new Uint8Array(zipBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="grantatlas-open-grants.zip"',
    },
  });
}
