import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, getPool } from "./index";
import { regions, funders, grants, grantSources, grantCandidates } from "./schema";

interface SeedFile {
  regions: Array<{
    code: string;
    name: string;
    currency_code: string;
    sort_order: number;
  }>;
  funders: Array<{
    slug: string;
    name: string;
    short_name?: string;
    institution_type:
      | "government"
      | "foundation"
      | "university"
      | "international_body"
      | "industry"
      | "nonprofit";
    country_code: string;
    region_code: string;
    website_url: string;
    description?: string;
    verified?: boolean;
  }>;
  grants: Array<{
    slug: string;
    title: string;
    summary: string;
    description_md: string;
    eligibility_md?: string;
    funder_slug: string;
    category:
      | "research_grant"
      | "fellowship"
      | "travel_grant"
      | "award"
      | "scholarship"
      | "startup_grant";
    career_stages: string[];
    disciplines: string[];
    eligible_regions: string[];
    host_countries: string[];
    applicant_nationalities: string[];
    tags: string[];
    amount_min?: number | null;
    amount_max?: number | null;
    currency_code: string;
    amount_usd_approx?: number | null;
    deadline_offset_days?: number | null;
    deadline_type: "fixed" | "rolling" | "annual_cycle" | "closed" | "unknown";
    deadline_timezone?: string;
    official_url: string;
    application_url?: string;
    license?: string;
    attribution_url?: string;
    attribution_note?: string;
  }>;
  sources: Array<{
    name: string;
    url: string;
    funder_slug?: string;
    source_type: "html" | "rss" | "pdf" | "api" | "json_dump";
    region_code: string;
    fetch_mode: "http" | "playwright";
    schedule_cron: string;
  }>;
}

function sha256(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

async function seed() {
  const db = getDb();
  const seedPath = path.resolve(process.cwd(), "../../data/seeds/starter_grants.json");
  const raw = fs.readFileSync(seedPath, "utf8");
  const data: SeedFile = JSON.parse(raw);

  console.log(`[seed] Loading ${data.regions.length} regions, ${data.funders.length} funders, ${data.grants.length} grants...`);

  for (const r of data.regions) {
    await db
      .insert(regions)
      .values({
        code: r.code,
        name: r.name,
        currencyCode: r.currency_code,
        sortOrder: r.sort_order,
        active: true,
      })
      .onConflictDoUpdate({
        target: regions.code,
        set: {
          name: r.name,
          currencyCode: r.currency_code,
          sortOrder: r.sort_order,
        },
      });
  }

  const funderMap = new Map<string, { id: string; name: string }>();
  for (const f of data.funders) {
    const [row] = await db
      .insert(funders)
      .values({
        slug: f.slug,
        name: f.name,
        shortName: f.short_name ?? null,
        institutionType: f.institution_type,
        countryCode: f.country_code,
        regionCode: f.region_code,
        websiteUrl: f.website_url,
        description: f.description ?? null,
        verified: f.verified ?? true,
      })
      .onConflictDoUpdate({
        target: funders.slug,
        set: {
          name: f.name,
          shortName: f.short_name ?? null,
          institutionType: f.institution_type,
          countryCode: f.country_code,
          regionCode: f.region_code,
          websiteUrl: f.website_url,
          description: f.description ?? null,
          verified: f.verified ?? true,
          updatedAt: new Date(),
        },
      })
      .returning({ id: funders.id, name: funders.name });

    if (row) {
      funderMap.set(f.slug, row);
    }
  }

  const now = Date.now();
  for (const g of data.grants) {
    const funder = funderMap.get(g.funder_slug);
    if (!funder) {
      throw new Error(`Missing funder for slug: ${g.funder_slug}`);
    }

    const deadlineAt =
      g.deadline_offset_days !== null && g.deadline_offset_days !== undefined
        ? new Date(now + g.deadline_offset_days * 24 * 60 * 60 * 1000)
        : null;

    const status =
      g.deadline_offset_days !== null &&
      g.deadline_offset_days !== undefined &&
      g.deadline_offset_days <= 21
        ? "expiring_soon"
        : "active";

    const hash = sha256(`${g.title}|${g.summary}|${g.description_md}|${g.eligibility_md ?? ""}`);

    await db
      .insert(grants)
      .values({
        slug: g.slug,
        title: g.title,
        summary: g.summary,
        descriptionMd: g.description_md,
        eligibilityMd: g.eligibility_md ?? null,
        funderId: funder.id,
        funderName: funder.name,
        category: g.category,
        careerStages: g.career_stages,
        disciplines: g.disciplines,
        eligibleRegions: g.eligible_regions,
        hostCountries: g.host_countries,
        applicantNationalities: g.applicant_nationalities,
        tags: g.tags,
        amountMin: g.amount_min != null ? String(g.amount_min) : null,
        amountMax: g.amount_max != null ? String(g.amount_max) : null,
        currencyCode: g.currency_code,
        amountUsdApprox: g.amount_usd_approx != null ? String(g.amount_usd_approx) : null,
        deadlineAt,
        deadlineType: g.deadline_type,
        deadlineTimezone: g.deadline_timezone ?? "UTC",
        officialUrl: g.official_url,
        applicationUrl: g.application_url ?? g.official_url,
        status,
        license: g.license ?? "public_official",
        attributionUrl: g.attribution_url ?? g.official_url,
        attributionNote: g.attribution_note ?? "Starter catalog record — verify live call details on official portal.",
        contentSha256: hash,
        verifiedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: grants.slug,
        set: {
          title: g.title,
          summary: g.summary,
          descriptionMd: g.description_md,
          eligibilityMd: g.eligibility_md ?? null,
          funderId: funder.id,
          funderName: funder.name,
          category: g.category,
          careerStages: g.career_stages,
          disciplines: g.disciplines,
          eligibleRegions: g.eligible_regions,
          hostCountries: g.host_countries,
          applicantNationalities: g.applicant_nationalities,
          tags: g.tags,
          amountMin: g.amount_min != null ? String(g.amount_min) : null,
          amountMax: g.amount_max != null ? String(g.amount_max) : null,
          currencyCode: g.currency_code,
          amountUsdApprox: g.amount_usd_approx != null ? String(g.amount_usd_approx) : null,
          deadlineAt,
          deadlineType: g.deadline_type,
          deadlineTimezone: g.deadline_timezone ?? "UTC",
          officialUrl: g.official_url,
          applicationUrl: g.application_url ?? g.official_url,
          status,
          license: g.license ?? "public_official",
          attributionUrl: g.attribution_url ?? g.official_url,
          contentSha256: hash,
          verifiedAt: new Date(),
          updatedAt: new Date(),
        },
      });
  }

  for (const s of data.sources) {
    const funder = s.funder_slug ? funderMap.get(s.funder_slug) : undefined;
    await db
      .insert(grantSources)
      .values({
        name: s.name,
        url: s.url,
        funderId: funder?.id ?? null,
        sourceType: s.source_type,
        regionCode: s.region_code,
        fetchMode: s.fetch_mode,
        scheduleCron: s.schedule_cron,
        enabled: true,
      })
      .onConflictDoNothing({ target: grantSources.url });
  }

  // Ensure one sample pending review candidate exists for admin demo
  const existingPending = await db
    .select({ id: grantCandidates.id })
    .from(grantCandidates)
    .where(eq(grantCandidates.origin, "seed_demo"))
    .limit(1);

  if (existingPending.length === 0) {
    await db.insert(grantCandidates).values({
      origin: "seed_demo",
      sourceUrl: "https://anrfonline.in/ANRF/its",
      extractedJson: {
        title: "ANRF International Travel Support (Cycle Update)",
        funder_name: "Anusandhan National Research Foundation (ANRF)",
        summary: "Updated travel grant guidance supporting Indian researchers presenting peer-reviewed papers abroad.",
        description_md:
          "Covers round-trip economy airfare, conference registration fees, and visa costs for active researchers and doctoral fellows presenting accepted oral or poster papers at international conferences.",
        eligibility_md:
          "Active faculty, scientists, or registered PhD scholars at recognized Indian institutions. No prior ITS award in the last 3 years.",
        category: "travel_grant",
        career_stages: ["phd", "postdoc", "early_career", "faculty"],
        disciplines: ["engineering", "natural_sciences", "medical_health", "social_sciences"],
        eligible_regions: ["IN", "GLOBAL"],
        host_countries: ["GLOBAL"],
        applicant_nationalities: ["IN"],
        currency_code: "INR",
        amount_max: 250000,
        deadline_type: "rolling",
        official_url: "https://anrfonline.in/ANRF/its",
      },
      diffJson: {
        note: "Demo candidate illustrating side-by-side moderation before publishing.",
      },
      confidenceScore: 0.91,
      reviewStatus: "pending",
    });
  }

  console.log("[seed] Completed successfully.");
  await getPool().end();
}

seed().catch((err) => {
  console.error("[seed] Failed:", err);
  process.exit(1);
});
