import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  getSearchBackend,
  parseSearchQueryFromUrl,
} from "@/lib/search";
import { generateEmbedding } from "@/lib/llm";
import { GrantCard } from "@/components/GrantCard";
import {
  CAREER_STAGES,
  DISCIPLINES,
  GRANT_CATEGORIES,
  INSTITUTION_TYPES,
  careerLabel,
  categoryLabel,
  disciplineLabel,
  institutionLabel,
} from "@/lib/taxonomy";

export const dynamic = "force-dynamic";

function buildNextUrl(
  base: Record<string, string | string[] | undefined>,
  patch: Record<string, string | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => sp.append(k, item));
    else if (v) sp.set(k, v);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (!v) sp.delete(k);
    else sp.set(k, v);
  }
  sp.delete("page");
  const qs = sp.toString();
  return qs ? `/grants?${qs}` : "/grants";
}

export default async function GrantsExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawSp = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(rawSp)) {
    if (Array.isArray(v)) v.forEach((entry) => sp.append(k, entry));
    else if (typeof v === "string") sp.set(k, v);
  }

  const input = parseSearchQueryFromUrl(sp);
  const backend = getSearchBackend();

  let results = {
    items: [] as Awaited<ReturnType<typeof backend.searchGrants>>["items"],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    modeUsed: "browse" as "keyword" | "hybrid" | "browse" | "trigram",
  };
  let facets = {
    regions: [] as Array<{ value: string; count: number }>,
    categories: [] as Array<{ value: string; count: number }>,
    disciplines: [] as Array<{ value: string; count: number }>,
    careerStages: [] as Array<{ value: string; count: number }>,
    funderTypes: [] as Array<{ value: string; count: number }>,
    totalActiveGrants: 0,
  };
  let dbError = false;

  try {
    const emb = input.q && input.mode === "hybrid" ? await generateEmbedding(input.q) : null;
    const [r, f] = await Promise.all([
      backend.searchGrants(input, { queryEmbedding: emb }),
      backend.getFacets(),
    ]);
    results = r;
    facets = f;
  } catch {
    dbError = true;
  }

  const hasActiveFilters =
    input.q ||
    input.regions.length > 0 ||
    input.categories.length > 0 ||
    input.disciplines.length > 0 ||
    input.careerStages.length > 0 ||
    input.funderTypes.length > 0 ||
    input.deadlineWindow !== "any";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[#e5e2da] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900">
            Explore Funding Opportunities
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {dbError
              ? "Database connection unavailable — start Postgres to query live records."
              : `${results.total} matching opportunit${results.total === 1 ? "y" : "ies"} · mode: ${results.modeUsed}`}
          </p>
        </div>

        <form action="/grants" method="GET" className="flex w-full gap-2 md:max-w-lg">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              name="q"
              defaultValue={input.q}
              placeholder="Keywords, disciplines, funder acronyms..."
              className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#0f6b5b] focus:ring-2 focus:ring-[#0f6b5b]/15"
            />
          </div>
          {input.regions[0] && <input type="hidden" name="region" value={input.regions[0]} />}
          {input.categories[0] && (
            <input type="hidden" name="category" value={input.categories[0]} />
          )}
          <select
            name="sort"
            defaultValue={input.sort}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#0f6b5b]"
          >
            <option value="relevance">Relevance</option>
            <option value="deadline_asc">Nearest deadline</option>
            <option value="amount_desc">Largest amount</option>
            <option value="recent">Recently updated</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-[#0f6b5b] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a5346]"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[260px_1fr]">
        {/* Facet Sidebar */}
        <aside className="space-y-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </span>
            {hasActiveFilters && (
              <Link
                href="/grants"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0f6b5b] hover:underline"
              >
                <X className="h-3 w-3" />
                Reset
              </Link>
            )}
          </div>

          <FilterGroup title="Region">
            {(facets.regions.length > 0
              ? facets.regions
              : [
                  { value: "IN", count: 0 },
                  { value: "GLOBAL", count: 0 },
                  { value: "EU", count: 0 },
                  { value: "GB", count: 0 },
                  { value: "US", count: 0 },
                  { value: "AF", count: 0 },
                ]
            ).map((bucket) => {
              const active = input.regions.includes(bucket.value);
              return (
                <Link
                  key={bucket.value}
                  href={buildNextUrl(rawSp, { region: active ? undefined : bucket.value })}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span>{bucket.value}</span>
                  <span className="text-xs text-stone-400">{bucket.count}</span>
                </Link>
              );
            })}
          </FilterGroup>

          <FilterGroup title="Category">
            {GRANT_CATEGORIES.map((c) => {
              const active = input.categories.includes(c.value);
              const count = facets.categories.find((f) => f.value === c.value)?.count ?? 0;
              return (
                <Link
                  key={c.value}
                  href={buildNextUrl(rawSp, { category: active ? undefined : c.value })}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span>{categoryLabel(c.value)}</span>
                  <span className="text-xs text-stone-400">{count}</span>
                </Link>
              );
            })}
          </FilterGroup>

          <FilterGroup title="Deadline Window">
            {[
              { value: "any", label: "Any deadline" },
              { value: "30d", label: "Closing within 30 days" },
              { value: "90d", label: "Closing within 90 days" },
              { value: "rolling", label: "Rolling / open" },
            ].map((opt) => {
              const active = input.deadlineWindow === opt.value;
              return (
                <Link
                  key={opt.value}
                  href={buildNextUrl(rawSp, {
                    deadline: opt.value === "any" ? undefined : opt.value,
                  })}
                  className={`block rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {opt.label}
                </Link>
              );
            })}
          </FilterGroup>

          <FilterGroup title="Career Stage">
            {CAREER_STAGES.slice(0, 7).map((st) => {
              const active = input.careerStages.includes(st.value);
              const count = facets.careerStages.find((f) => f.value === st.value)?.count ?? 0;
              return (
                <Link
                  key={st.value}
                  href={buildNextUrl(rawSp, { career: active ? undefined : st.value })}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span>{careerLabel(st.value)}</span>
                  <span className="text-xs text-stone-400">{count}</span>
                </Link>
              );
            })}
          </FilterGroup>

          <FilterGroup title="Discipline">
            {DISCIPLINES.slice(0, 9).map((d) => {
              const active = input.disciplines.includes(d.value);
              const count = facets.disciplines.find((f) => f.value === d.value)?.count ?? 0;
              return (
                <Link
                  key={d.value}
                  href={buildNextUrl(rawSp, { discipline: active ? undefined : d.value })}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span className="truncate">{disciplineLabel(d.value)}</span>
                  <span className="text-xs text-stone-400">{count}</span>
                </Link>
              );
            })}
          </FilterGroup>

          <FilterGroup title="Funder Type">
            {INSTITUTION_TYPES.map((t) => {
              const active = input.funderTypes.includes(t.value);
              const count = facets.funderTypes.find((f) => f.value === t.value)?.count ?? 0;
              return (
                <Link
                  key={t.value}
                  href={buildNextUrl(rawSp, { funderType: active ? undefined : t.value })}
                  className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition ${
                    active
                      ? "bg-[#edf5f3] font-medium text-[#0f6b5b]"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <span>{institutionLabel(t.value)}</span>
                  <span className="text-xs text-stone-400">{count}</span>
                </Link>
              );
            })}
          </FilterGroup>
        </aside>

        {/* Results */}
        <div>
          {results.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {results.items.map((grant) => (
                  <GrantCard key={grant.id} grant={grant} />
                ))}
              </div>

              {results.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-between border-t border-[#e5e2da] pt-5 text-sm">
                  <span className="text-stone-600">
                    Page {results.page} of {results.totalPages}
                  </span>
                  <div className="flex gap-2">
                    {results.page > 1 && (
                      <Link
                        href={buildNextUrl(rawSp, { page: String(results.page - 1) })}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 hover:border-[#0f6b5b]"
                      >
                        Previous
                      </Link>
                    )}
                    {results.page < results.totalPages && (
                      <Link
                        href={buildNextUrl(rawSp, { page: String(results.page + 1) })}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 hover:border-[#0f6b5b]"
                      >
                        Next
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-12 text-center">
              <p className="font-display text-xl text-stone-900">
                No matching grants found
              </p>
              <p className="mt-2 text-sm text-stone-600">
                Try removing a filter or broadening your search terms.
              </p>
              <Link
                href="/grants"
                className="mt-4 inline-block rounded-lg bg-[#0f6b5b] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a5346]"
              >
                Clear filters
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-[#e5e2da] pt-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}
