import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { grants } from "@/db/schema";
import { buildGrantIcs } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const db = getDb();
  const [grant] = await db
    .select()
    .from(grants)
    .where(eq(grants.slug, slug))
    .limit(1);

  if (!grant || !grant.deadlineAt) {
    return NextResponse.json(
      { error: "Grant not found or has no fixed deadline date" },
      { status: 404 },
    );
  }

  const ics = buildGrantIcs({
    slug: grant.slug,
    title: grant.title,
    funderName: grant.funderName,
    summary: grant.summary,
    officialUrl: grant.officialUrl,
    deadlineAt: grant.deadlineAt,
  });

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${grant.slug}.ics"`,
    },
  });
}
