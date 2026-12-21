import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { auditLogs, funders, grantCandidates, grants, regions } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { slugify } from "@/lib/format";
import { extractClientIp } from "@/lib/rate-limit";

const decisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reviewNotes: z.string().max(1000).optional(),
});

interface CandidateExtracted {
  title?: string;
  funder_name?: string;
  summary?: string;
  description_md?: string;
  eligibility_md?: string | null;
  category?:
    | "research_grant"
    | "fellowship"
    | "travel_grant"
    | "award"
    | "scholarship"
    | "startup_grant";
  career_stages?: string[];
  disciplines?: string[];
  eligible_regions?: string[];
  host_countries?: string[];
  applicant_nationalities?: string[];
  currency_code?: string;
  amount_min?: number | null;
  amount_max?: number | null;
  deadline_at?: string | null;
  deadline_type?: "fixed" | "rolling" | "annual_cycle" | "closed" | "unknown";
  official_url?: string;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!identity.userId || identity.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const parsed = decisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid decision payload" }, { status: 400 });
  }

  const { id } = await context.params;
  const db = getDb();
  const [candidate] = await db
    .select()
    .from(grantCandidates)
    .where(eq(grantCandidates.id, id))
    .limit(1);

  if (!candidate) {
    return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  }

  if (parsed.data.decision === "reject") {
    await db
      .update(grantCandidates)
      .set({
        reviewStatus: "rejected",
        reviewNotes: parsed.data.reviewNotes ?? null,
        reviewedBy: identity.email ?? identity.userId,
        reviewedAt: new Date(),
      })
      .where(eq(grantCandidates.id, id));

    await db.insert(auditLogs).values({
      actorId: identity.userId,
      action: "candidate.rejected",
      entityType: "grant_candidate",
      entityId: id,
      metadata: { notes: parsed.data.reviewNotes ?? null },
    });

    return NextResponse.json({ ok: true, status: "rejected" });
  }

  // Approve -> upsert funder + grant
  const data = candidate.extractedJson as CandidateExtracted;
  const title = (data.title ?? "").trim();
  const funderName = (data.funder_name ?? "Verified Funder").trim();
  if (!title) {
    return NextResponse.json({ error: "Candidate missing title" }, { status: 400 });
  }

  const regionCode = (data.eligible_regions?.[0] ?? "GLOBAL").toUpperCase();
  await db
    .insert(regions)
    .values({ code: regionCode, name: regionCode, currencyCode: data.currency_code ?? "USD" })
    .onConflictDoNothing();

  const funderSlug = slugify(funderName) || "funder";
  const [funder] = await db
    .insert(funders)
    .values({
      slug: funderSlug,
      name: funderName,
      institutionType: "foundation",
      countryCode: regionCode,
      regionCode,
      websiteUrl: data.official_url ?? candidate.sourceUrl,
      verified: true,
    })
    .onConflictDoUpdate({
      target: funders.slug,
      set: { updatedAt: new Date() },
    })
    .returning({ id: funders.id, name: funders.name });

  if (!funder) {
    return NextResponse.json({ error: "Could not resolve funder" }, { status: 500 });
  }

  const slug = slugify(`${funderSlug}-${title}`);
  const summary = (data.summary ?? title).slice(0, 600);
  const desc = data.description_md ?? summary;
  const deadline = data.deadline_at ? new Date(data.deadline_at) : null;
  const validDeadline = deadline && !Number.isNaN(deadline.getTime()) ? deadline : null;
  const hash = crypto
    .createHash("sha256")
    .update(`${title}|${summary}|${desc}|${data.eligibility_md ?? ""}`)
    .digest("hex");

  const [published] = await db
    .insert(grants)
    .values({
      slug,
      title,
      summary,
      descriptionMd: desc,
      eligibilityMd: data.eligibility_md ?? null,
      funderId: funder.id,
      funderName: funder.name,
      category: data.category ?? "research_grant",
      careerStages: data.career_stages ?? [],
      disciplines: data.disciplines ?? [],
      eligibleRegions: data.eligible_regions ?? ["GLOBAL"],
      hostCountries: data.host_countries ?? ["GLOBAL"],
      applicantNationalities: data.applicant_nationalities ?? ["GLOBAL"],
      amountMin: data.amount_min != null ? String(data.amount_min) : null,
      amountMax: data.amount_max != null ? String(data.amount_max) : null,
      currencyCode: (data.currency_code ?? "USD").toUpperCase(),
      deadlineAt: validDeadline,
      deadlineType: data.deadline_type ?? (validDeadline ? "fixed" : "unknown"),
      officialUrl: data.official_url ?? candidate.sourceUrl,
      applicationUrl: data.official_url ?? candidate.sourceUrl,
      status: "active",
      license: "public_official",
      attributionUrl: candidate.sourceUrl,
      contentSha256: hash,
      verifiedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: grants.slug,
      set: {
        title,
        summary,
        descriptionMd: desc,
        eligibilityMd: data.eligibility_md ?? null,
        deadlineAt: validDeadline,
        amountMax: data.amount_max != null ? String(data.amount_max) : null,
        contentSha256: hash,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning({ id: grants.id, slug: grants.slug });

  await db
    .update(grantCandidates)
    .set({
      reviewStatus: "approved",
      matchedGrantId: published?.id ?? null,
      reviewNotes: parsed.data.reviewNotes ?? null,
      reviewedBy: identity.email ?? identity.userId,
      reviewedAt: new Date(),
    })
    .where(eq(grantCandidates.id, id));

  await db.insert(auditLogs).values({
    actorId: identity.userId,
    action: "candidate.approved",
    entityType: "grant",
    entityId: published?.id ?? slug,
    metadata: { candidateId: id, slug },
  });

  return NextResponse.json({ ok: true, status: "approved", grant: published });
}
