import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { grants, usageCounters } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { getEntitlements, hasQuotaRemaining } from "@/lib/entitlements";
import { scoreProfileAgainstGrant } from "@/lib/llm";
import { extractClientIp } from "@/lib/rate-limit";

const matchRequestSchema = z.object({
  careerStage: z.string().optional(),
  disciplines: z.array(z.string()).default([]),
  country: z.string().optional(),
  citizenship: z.string().optional(),
  summary: z.string().min(10).max(2500),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

export async function POST(req: Request) {
  const identity = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!identity.userId) {
    return NextResponse.json(
      { error: "Sign in to use AI eligibility matching." },
      { status: 401 },
    );
  }

  const ent = getEntitlements(identity.tier);
  const windowKey = new Date().toISOString().slice(0, 7); // YYYY-MM
  const db = getDb();

  if (ent.aiMatchesPerMonth !== null) {
    const [usage] = await db
      .select()
      .from(usageCounters)
      .where(
        and(
          eq(usageCounters.subjectKey, `user:${identity.userId}`),
          eq(usageCounters.feature, "ai_match"),
          eq(usageCounters.windowKey, windowKey),
        ),
      )
      .limit(1);

    const used = usage?.count ?? 0;
    if (!hasQuotaRemaining(ent.aiMatchesPerMonth, used)) {
      return NextResponse.json(
        {
          error: `Monthly AI match quota (${ent.aiMatchesPerMonth}) reached. Upgrade to Pro for unlimited matching.`,
        },
        { status: 402 },
      );
    }

    if (usage) {
      await db
        .update(usageCounters)
        .set({ count: used + 1, updatedAt: new Date() })
        .where(eq(usageCounters.id, usage.id));
    } else {
      await db.insert(usageCounters).values({
        subjectKey: `user:${identity.userId}`,
        feature: "ai_match",
        windowKey,
        count: 1,
      });
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = matchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const activeGrants = await db
    .select()
    .from(grants)
    .where(inArray(grants.status, ["active", "expiring_soon"]))
    .limit(200);

  const scored = await Promise.all(
    activeGrants.map(async (g) => {
      const match = await scoreProfileAgainstGrant(parsed.data, {
        id: g.id,
        title: g.title,
        careerStages: g.careerStages,
        disciplines: g.disciplines,
        eligibleRegions: g.eligibleRegions,
        applicantNationalities: g.applicantNationalities,
        eligibilityMd: g.eligibilityMd,
        summary: g.summary,
      });
      return {
        grant: {
          id: g.id,
          slug: g.slug,
          title: g.title,
          funderName: g.funderName,
          category: g.category,
          summary: g.summary,
          deadlineAt: g.deadlineAt?.toISOString() ?? null,
          deadlineType: g.deadlineType,
          currencyCode: g.currencyCode,
          amountMax: g.amountMax,
          officialUrl: g.officialUrl,
        },
        ...match,
      };
    }),
  );

  scored.sort((a, b) => b.fitScore - a.fitScore);

  return NextResponse.json({
    tier: identity.tier,
    matches: scored.slice(0, parsed.data.limit),
  });
}
