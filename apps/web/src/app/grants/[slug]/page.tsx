import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  ExternalLink,
  Globe2,
  ShieldCheck,
} from "lucide-react";
import { getDb } from "@/db";
import { funders, grants } from "@/db/schema";
import { formatCurrencyAmount, formatDeadline, renderSafeMarkdown } from "@/lib/format";
import {
  careerLabel,
  categoryLabel,
  disciplineLabel,
  institutionLabel,
} from "@/lib/taxonomy";
import { buildGrantJsonLd } from "@/lib/seo";
import { SaveGrantButton } from "@/components/SaveGrantButton";

export const dynamic = "force-dynamic";

export default async function GrantDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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
    notFound();
  }

  const g = row.grant;
  const deadline = formatDeadline(g.deadlineAt, g.deadlineType);
  const amount = formatCurrencyAmount(g.amountMin, g.amountMax, g.currencyCode);
  const jsonLd = buildGrantJsonLd({
    id: g.id,
    slug: g.slug,
    title: g.title,
    summary: g.summary,
    funderId: g.funderId,
    funderName: g.funderName,
    category: g.category,
    careerStages: g.careerStages,
    disciplines: g.disciplines,
    eligibleRegions: g.eligibleRegions,
    hostCountries: g.hostCountries,
    applicantNationalities: g.applicantNationalities,
    amountMin: g.amountMin,
    amountMax: g.amountMax,
    currencyCode: g.currencyCode,
    amountUsdApprox: g.amountUsdApprox,
    deadlineAt: g.deadlineAt?.toISOString() ?? null,
    deadlineType: g.deadlineType,
    deadlineTimezone: g.deadlineTimezone,
    officialUrl: g.officialUrl,
    applicationUrl: g.applicationUrl,
    status: g.status,
    license: g.license,
    attributionUrl: g.attributionUrl,
    verifiedAt: g.verifiedAt?.toISOString() ?? null,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Link
        href="/grants"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-[#0f6b5b]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to search
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_300px]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#edf5f3] px-2.5 py-0.5 text-xs font-medium text-[#0f6b5b]">
              {categoryLabel(g.category)}
            </span>
            <span className="rounded-md bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
              {institutionLabel(row.institutionType)}
            </span>
            <span className="rounded-md border border-stone-200 px-2.5 py-0.5 text-xs text-stone-600">
              License: {g.license}
            </span>
          </div>

          <h1 className="mt-4 font-display text-3xl font-semibold leading-tight text-stone-950 sm:text-4xl">
            {g.title}
          </h1>
          <p className="mt-2 text-base font-medium text-stone-700">
            Offered by{" "}
            <a
              href={row.funderWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#0f6b5b] underline-offset-4 hover:underline"
            >
              {g.funderName}
            </a>
          </p>

          <p className="mt-5 text-base leading-relaxed text-stone-700">{g.summary}</p>

          <section className="mt-8 rounded-xl border border-[#e5e2da] bg-white p-6">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Program Overview
            </h2>
            <div
              className="mt-3 space-y-3 text-sm leading-relaxed text-stone-700"
              dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(g.descriptionMd) }}
            />
          </section>

          {g.eligibilityMd && (
            <section className="mt-6 rounded-xl border border-[#e5e2da] bg-white p-6">
              <h2 className="font-display text-xl font-semibold text-stone-900">
                Eligibility Criteria
              </h2>
              <div
                className="mt-3 space-y-3 text-sm leading-relaxed text-stone-700"
                dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(g.eligibilityMd) }}
              />
            </section>
          )}

          <section className="mt-6 rounded-xl border border-[#e5e2da] bg-white p-6">
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Classification &amp; Scope
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Career Stages
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {g.careerStages.map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-700"
                    >
                      {careerLabel(s)}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Disciplines
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {g.disciplines.map((d) => (
                    <span
                      key={d}
                      className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-700"
                    >
                      {disciplineLabel(d)}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Eligible Regions
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {g.eligibleRegions.map((r) => (
                    <span
                      key={r}
                      className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2 py-0.5 text-xs text-stone-700"
                    >
                      <Globe2 className="h-3 w-3 text-stone-400" />
                      {r}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Applicant Nationalities
                </dt>
                <dd className="mt-1 text-stone-700">
                  {g.applicantNationalities.join(", ") || "See official portal"}
                </dd>
              </div>
            </dl>
          </section>

          <div className="mt-6 rounded-lg border border-stone-200 bg-stone-50 p-4 text-xs text-stone-600">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0f6b5b]" />
              <div>
                <p className="font-medium text-stone-800">Source &amp; Attribution</p>
                <p className="mt-0.5">
                  {g.attributionNote ?? "Verify live deadlines and rules on the official portal."}
                  {g.attributionUrl && (
                    <>
                      {" "}
                      <a
                        href={g.attributionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#0f6b5b] underline"
                      >
                        Source link
                      </a>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Action Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-[#e5e2da] bg-white p-5 shadow-sm space-y-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Funding Amount
              </span>
              <p className="mt-1 font-display text-2xl font-semibold text-stone-900">
                {amount}
              </p>
            </div>

            <div className="border-t border-stone-100 pt-4">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Deadline
              </span>
              <p
                className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${
                  deadline.urgent ? "text-[#b45309]" : "text-stone-900"
                }`}
              >
                <Calendar className="h-4 w-4" />
                {deadline.label}
              </p>
              <p className="mt-0.5 text-xs text-stone-500">
                Timezone: {g.deadlineTimezone}
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <a
                href={g.applicationUrl ?? g.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f6b5b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a5346]"
              >
                Official Application Portal
                <ExternalLink className="h-4 w-4" />
              </a>

              <SaveGrantButton grantId={g.id} />

              {g.deadlineAt && (
                <a
                  href={`/api/v1/grants/${g.slug}/ics`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Add Deadline to Calendar (.ics)
                </a>
              )}
            </div>
          </div>

          <Link
            href="/submit"
            className="block rounded-lg border border-dashed border-stone-300 px-4 py-3 text-center text-xs text-stone-600 hover:border-[#0f6b5b] hover:text-[#0f6b5b]"
          >
            Spotted a changed deadline? Suggest an update
          </Link>
        </aside>
      </div>
    </div>
  );
}
