/**
 * Optional importer for CC BY-SA 4.0 data dumps exported from indiagrants.org.
 *
 * Usage:
 *   npm --prefix apps/web run import:indiagrants -- --file /path/to/grants.json --i-acknowledge-cc-by-sa-4
 *
 * Compliance:
 *   Records imported via this script are strictly tagged with:
 *     license = 'CC-BY-SA-4.0'
 *     attribution_url = 'https://indiagrants.org'
 *   so downstream open-data exports preserve attribution and ShareAlike separation.
 */
import fs from "node:fs";
import crypto from "node:crypto";
import { getDb, getPool } from "../../apps/web/src/db";
import { funders, grants, regions } from "../../apps/web/src/db/schema";

interface RawGrant {
  id?: string;
  slug?: string;
  title: string;
  summary?: string;
  description?: string;
  eligibility?: string;
  funder?: string;
  category?: string;
  disciplines?: string[];
  deadline?: string | null;
  url?: string;
  source_link?: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
}

function mapCategory(
  raw?: string,
): "research_grant" | "fellowship" | "travel_grant" | "award" | "scholarship" | "startup_grant" {
  const value = (raw ?? "").toLowerCase();
  if (value.includes("fellow")) return "fellowship";
  if (value.includes("travel")) return "travel_grant";
  if (value.includes("award") || value.includes("prize")) return "award";
  if (value.includes("scholar")) return "scholarship";
  if (value.includes("startup")) return "startup_grant";
  return "research_grant";
}

async function main() {
  const args = process.argv.slice(2);
  const ack = args.includes("--i-acknowledge-cc-by-sa-4");
  const fileIdx = args.indexOf("--file");
  const filePath = fileIdx >= 0 ? args[fileIdx + 1] : undefined;

  if (!ack) {
    console.error(
      "Refusing to run without --i-acknowledge-cc-by-sa-4. Imported rows carry CC BY-SA 4.0 ShareAlike + attribution obligations.",
    );
    process.exit(1);
  }
  if (!filePath || !fs.existsSync(filePath)) {
    console.error("Provide a valid JSON dump path via --file /path/to/grants.json");
    process.exit(1);
  }

  const parsed: RawGrant[] = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a JSON array of grant objects");
  }

  const db = getDb();
  await db
    .insert(regions)
    .values({ code: "IN", name: "India", currencyCode: "INR", sortOrder: 1 })
    .onConflictDoNothing();

  let imported = 0;
  for (const item of parsed) {
    if (!item.title || !(item.url || item.source_link)) continue;
    const funderName = (item.funder ?? "Unknown Institution").trim();
    const funderSlug = slugify(funderName) || "unknown-institution";
    const [funder] = await db
      .insert(funders)
      .values({
        slug: funderSlug,
        name: funderName,
        institutionType: "foundation",
        countryCode: "IN",
        regionCode: "IN",
        websiteUrl: item.source_link ?? item.url ?? "https://indiagrants.org",
      })
      .onConflictDoUpdate({
        target: funders.slug,
        set: { updatedAt: new Date() },
      })
      .returning({ id: funders.id, name: funders.name });

    if (!funder) continue;

    const grantSlug = item.slug ? slugify(item.slug) : slugify(`${funderSlug}-${item.title}`);
    const summary = (item.summary ?? item.description ?? item.title).slice(0, 320);
    const descriptionMd = item.description ?? summary;
    const officialUrl = item.url ?? item.source_link ?? "https://indiagrants.org";
    const parsedDeadline = item.deadline ? new Date(item.deadline) : null;
    const validDeadline = parsedDeadline && !Number.isNaN(parsedDeadline.getTime()) ? parsedDeadline : null;
    const hash = crypto
      .createHash("sha256")
      .update(`${item.title}|${summary}|${descriptionMd}`)
      .digest("hex");

    await db
      .insert(grants)
      .values({
        slug: grantSlug,
        title: item.title,
        summary,
        descriptionMd,
        eligibilityMd: item.eligibility ?? null,
        funderId: funder.id,
        funderName: funder.name,
        category: mapCategory(item.category),
        disciplines: Array.isArray(item.disciplines) ? item.disciplines.map((d) => d.toLowerCase()) : [],
        eligibleRegions: ["IN"],
        hostCountries: ["IN"],
        applicantNationalities: ["IN"],
        currencyCode: "INR",
        deadlineAt: validDeadline,
        deadlineType: validDeadline ? "fixed" : "unknown",
        deadlineTimezone: "Asia/Kolkata",
        officialUrl,
        applicationUrl: officialUrl,
        status: "active",
        license: "CC-BY-SA-4.0",
        attributionUrl: "https://indiagrants.org",
        attributionNote: "Source: India Grants (https://indiagrants.org), licensed under CC BY-SA 4.0.",
        contentSha256: hash,
        verifiedAt: new Date(),
      })
      .onConflictDoNothing({ target: grants.slug });

    imported += 1;
  }

  console.log(`[import:indiagrants] Processed ${parsed.length} rows, upserted ${imported} CC-BY-SA-4.0 records.`);
  await getPool().end();
}

main().catch((err) => {
  console.error("[import:indiagrants] Failed:", err);
  process.exit(1);
});
