import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getPool } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const pool = getPool();
  const res = await pool.query(`
    SELECT f.id, f.slug, f.name, f.short_name, f.institution_type,
           f.country_code, f.region_code, f.website_url, f.description, f.verified,
           COUNT(g.id) FILTER (WHERE g.status IN ('active', 'expiring_soon'))::int AS active_grants
    FROM funders f
    LEFT JOIN grants g ON g.funder_id = f.id
    GROUP BY f.id
    ORDER BY active_grants DESC, f.name ASC
  `);
  void sql;
  return NextResponse.json(
    { items: res.rows },
    { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } },
  );
}
