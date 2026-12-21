import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { grantCandidates } from "@/db/schema";
import { checkRateLimit, extractClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { isSafeHttpUrl } from "@/lib/format";

const submissionSchema = z.object({
  title: z.string().trim().min(5).max(200),
  funder_name: z.string().trim().min(2).max(160),
  summary: z.string().trim().min(15).max(600),
  eligibility_md: z.string().trim().max(3000).optional(),
  category: z.enum([
    "research_grant",
    "fellowship",
    "travel_grant",
    "award",
    "scholarship",
    "startup_grant",
  ]),
  official_url: z.string().trim().url().refine(isSafeHttpUrl, "Must be http(s) URL"),
  region_code: z.string().trim().min(2).max(12).default("GLOBAL"),
  disciplines: z.array(z.string()).max(10).default([]),
  career_stages: z.array(z.string()).max(10).default([]),
  currency_code: z.string().trim().length(3).default("USD"),
  amount_max: z.coerce.number().positive().optional().nullable(),
  deadline_at: z.string().optional().nullable(),
  deadline_type: z
    .enum(["fixed", "rolling", "annual_cycle", "unknown"])
    .default("fixed"),
  submitted_by_email: z.string().email().optional().or(z.literal("")),
  website_honeypot: z.string().max(0).optional(), // Anti-spam honeypot
});

export async function POST(req: Request) {
  const ip = extractClientIp(req.headers);
  const rl = await checkRateLimit(`submit:${ip}`, 5, 3600);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Submission rate limit exceeded. Please try again later." },
      { status: 429, headers: rateLimitHeaders(rl) },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = submissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // Silently accept honeypot triggers
  if (parsed.data.website_honeypot) {
    return NextResponse.json({ ok: true, id: "queued" }, { status: 201 });
  }

  const db = getDb();
  const [created] = await db
    .insert(grantCandidates)
    .values({
      origin: "community",
      sourceUrl: parsed.data.official_url,
      extractedJson: {
        title: parsed.data.title,
        funder_name: parsed.data.funder_name,
        summary: parsed.data.summary,
        description_md: parsed.data.summary,
        eligibility_md: parsed.data.eligibility_md ?? null,
        category: parsed.data.category,
        eligible_regions: [parsed.data.region_code.toUpperCase()],
        host_countries: [parsed.data.region_code.toUpperCase()],
        applicant_nationalities: ["GLOBAL"],
        disciplines: parsed.data.disciplines,
        career_stages: parsed.data.career_stages,
        currency_code: parsed.data.currency_code.toUpperCase(),
        amount_max: parsed.data.amount_max ?? null,
        deadline_at: parsed.data.deadline_at || null,
        deadline_type: parsed.data.deadline_type,
        official_url: parsed.data.official_url,
      },
      confidenceScore: 0.7,
      reviewStatus: "pending",
      submittedByEmail: parsed.data.submitted_by_email || null,
    })
    .returning({ id: grantCandidates.id });

  return NextResponse.json(
    { ok: true, id: created?.id, message: "Submitted for editorial review." },
    { status: 201, headers: rateLimitHeaders(rl) },
  );
}
