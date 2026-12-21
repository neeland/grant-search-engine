import Link from "next/link";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { getPool } from "@/db";
import { institutionLabel } from "@/lib/taxonomy";

export const dynamic = "force-dynamic";

export default async function FundersPage() {
  let rows: Array<{
    id: string;
    slug: string;
    name: string;
    short_name: string | null;
    institution_type: string;
    country_code: string;
    region_code: string;
    website_url: string;
    description: string | null;
    verified: boolean;
    active_grants: number;
  }> = [];

  try {
    const res = await getPool().query(`
      SELECT f.id, f.slug, f.name, f.short_name, f.institution_type,
             f.country_code, f.region_code, f.website_url, f.description, f.verified,
             COUNT(g.id) FILTER (WHERE g.status IN ('active', 'expiring_soon'))::int AS active_grants
      FROM funders f
      LEFT JOIN grants g ON g.funder_id = f.id
      GROUP BY f.id
      ORDER BY active_grants DESC, f.name ASC
    `);
    rows = res.rows;
  } catch {
    // Graceful empty state without DB
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-semibold text-stone-900">
        Funder &amp; Institution Directory
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-stone-600">
        Public research agencies, philanthropic foundations, academies, and
        international funding bodies indexed across GrantAtlas.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((f) => (
          <div
            key={f.id}
            className="flex flex-col rounded-xl border border-[#e5e2da] bg-white p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
                {institutionLabel(f.institution_type)}
              </span>
              <span className="rounded-md bg-[#edf5f3] px-2 py-0.5 text-xs font-medium text-[#0f6b5b]">
                {f.region_code}
              </span>
            </div>

            <h2 className="mt-3 font-display text-lg font-semibold text-stone-900 flex items-center gap-1.5">
              {f.name}
              {f.verified && <ShieldCheck className="h-4 w-4 text-[#0f6b5b]" />}
            </h2>
            {f.description && (
              <p className="mt-1.5 line-clamp-3 text-sm text-stone-600">{f.description}</p>
            )}

            <div className="mt-auto pt-4 flex items-center justify-between border-t border-stone-100 text-sm">
              <Link
                href={`/grants?q=${encodeURIComponent(f.short_name ?? f.name)}`}
                className="font-medium text-[#0f6b5b] hover:underline"
              >
                {f.active_grants} active call{f.active_grants === 1 ? "" : "s"}
              </Link>
              <a
                href={f.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-800"
              >
                Portal <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
