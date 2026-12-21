import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { funders, grants } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const db = getDb();

  const [row] = await db
    .select({
      grant: grants,
      funderSlug: funders.slug,
      institutionType: funders.institutionType,
      funderWebsite: funders.websiteUrl,
    })
    .from(grants)
    .innerJoin(funders, eq(grants.funderId, funders.id))
    .where(eq(grants.slug, slug))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "Grant not found" }, { status: 404 });
  }

  return NextResponse.json(
    {
      ...row.grant,
      funderSlug: row.funderSlug,
      institutionType: row.institutionType,
      funderWebsite: row.funderWebsite,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    },
  );
}
