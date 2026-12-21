import Link from "next/link";
import { Search, ArrowRight, Globe2, Sparkles, Database, BellRing, Cpu } from "lucide-react";
import { getSearchBackend } from "@/lib/search";
import { GrantCard } from "@/components/GrantCard";
import { GRANT_CATEGORIES } from "@/lib/taxonomy";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let facets = {
    totalActiveGrants: 0,
    regions: [] as Array<{ value: string; count: number }>,
    categories: [] as Array<{ value: string; count: number }>,
    disciplines: [] as Array<{ value: string; count: number }>,
    careerStages: [] as Array<{ value: string; count: number }>,
    funderTypes: [] as Array<{ value: string; count: number }>,
  };
  let closingSoon = [] as Awaited<ReturnType<ReturnType<typeof getSearchBackend>["searchGrants"]>>["items"];

  try {
    const backend = getSearchBackend();
    const [f, c] = await Promise.all([
      backend.getFacets(),
      backend.searchGrants({
        q: "",
        regions: [],
        categories: [],
        disciplines: [],
        careerStages: [],
        funderTypes: [],
        deadlineWindow: "any",
        sort: "deadline_asc",
        mode: "keyword",
        page: 1,
        limit: 6,
      }),
    ]);
    facets = f;
    closingSoon = c.items;
  } catch {
    // Allow rendering helpful empty state before DB is started
  }

  return (
    <div>
      {/* Editorial Hero */}
      <section className="border-b border-[#e5e2da] bg-[#f4f1ea]/70">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#0f6b5b]/25 bg-white px-3.5 py-1 text-xs font-medium text-[#0f6b5b] shadow-sm">
            <Globe2 className="h-3.5 w-3.5" />
            <span>
              {facets.totalActiveGrants > 0
                ? `${facets.totalActiveGrants} active opportunities across ${Math.max(1, facets.regions.length)} regions`
                : "Multi-region research grants, fellowships & open funding index"}
            </span>
          </div>

          <h1 className="mt-6 font-display text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl lg:text-6xl">
            A search engine for research grants and funding
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-stone-600 sm:text-lg">
            Discover grants, fellowships, conference travel support, and awards
            from public agencies, foundations, and international bodies — with
            deadline alerts, AI eligibility matching, REST API, and MCP access.
          </p>

          <form
            action="/grants"
            method="GET"
            className="mx-auto mt-9 flex max-w-2xl flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
              <input
                type="search"
                name="q"
                placeholder="Search by topic, funder, or acronym (e.g., climate postdoc, ANRF, MSCA)..."
                className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-11 pr-4 text-sm text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-[#0f6b5b] focus:ring-2 focus:ring-[#0f6b5b]/15"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6b5b] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a5346]"
            >
              Search Grants
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Category Pills */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {GRANT_CATEGORIES.map((cat) => (
              <Link
                key={cat.value}
                href={`/grants?category=${cat.value}`}
                className="rounded-full border border-[#dfdacf] bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-[#0f6b5b] hover:text-[#0f6b5b]"
              >
                {cat.label}
              </Link>
            ))}
            <Link
              href="/grants?region=IN"
              className="rounded-full border border-[#dfdacf] bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-[#0f6b5b] hover:text-[#0f6b5b]"
            >
              Region: India
            </Link>
            <Link
              href="/grants?deadline=rolling"
              className="rounded-full border border-[#dfdacf] bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:border-[#0f6b5b] hover:text-[#0f6b5b]"
            >
              Rolling Calls
            </Link>
          </div>
        </div>
      </section>

      {/* Upcoming / Featured Calls */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-stone-900 sm:text-3xl">
              Upcoming &amp; Featured Opportunities
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Sorted by nearest deadline. Open calls across India, Europe, UK, US, Africa, and global programs.
            </p>
          </div>
          <Link
            href="/grants"
            className="hidden sm:inline-flex items-center gap-1 text-sm font-medium text-[#0f6b5b] hover:text-[#0a5346]"
          >
            View all opportunities
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {closingSoon.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {closingSoon.map((grant) => (
              <GrantCard key={grant.id} grant={grant} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <p className="font-display text-lg font-medium text-stone-800">
              Catalog database not connected yet
            </p>
            <p className="mt-2 text-sm text-stone-600">
              Start PostgreSQL (<code className="font-mono-code text-xs">npm run stack:up</code>), run migrations, and seed starter opportunities (<code className="font-mono-code text-xs">npm run db:migrate &amp;&amp; npm run db:seed</code>).
            </p>
          </div>
        )}
      </section>

      {/* Platform Pillars */}
      <section className="border-t border-[#e5e2da] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf5f3] text-[#0f6b5b]">
                <Sparkles className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                Hybrid + AI Search
              </h3>
              <p className="mt-1.5 text-sm text-stone-600">
                Combines exact acronym/keyword ranking with pgvector semantic recall and typo-tolerant matching.
              </p>
            </div>
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf5f3] text-[#0f6b5b]">
                <BellRing className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                Deadline Alerts
              </h3>
              <p className="mt-1.5 text-sm text-stone-600">
                Save custom queries and track applications with automated daily or weekly email digests and .ics exports.
              </p>
            </div>
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf5f3] text-[#0f6b5b]">
                <Cpu className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                MCP &amp; REST API
              </h3>
              <p className="mt-1.5 text-sm text-stone-600">
                Plug GrantAtlas directly into Claude, Cursor, or research office workflows via Streamable HTTP MCP.
              </p>
            </div>
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf5f3] text-[#0f6b5b]">
                <Database className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold text-stone-900">
                Open &amp; Curated
              </h3>
              <p className="mt-1.5 text-sm text-stone-600">
                Automated change-detected crawlers feed a human review queue, keeping public-license snapshots clean and auditable.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
