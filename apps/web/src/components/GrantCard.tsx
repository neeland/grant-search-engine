import Link from "next/link";
import { Calendar, Globe2, ArrowUpRight, Sparkles } from "lucide-react";
import type { GrantSummary } from "@/lib/search/types";
import { formatCurrencyAmount, formatDeadline } from "@/lib/format";
import { categoryLabel, disciplineLabel } from "@/lib/taxonomy";

export function GrantCard({ grant }: { grant: GrantSummary }) {
  const deadline = formatDeadline(grant.deadlineAt, grant.deadlineType);
  const amount = formatCurrencyAmount(grant.amountMin, grant.amountMax, grant.currencyCode);

  return (
    <article className="group flex flex-col rounded-xl border border-[#e5e2da] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[#0f6b5b]/50 hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-[#edf5f3] px-2.5 py-0.5 text-xs font-medium text-[#0f6b5b]">
            {categoryLabel(grant.category)}
          </span>
          {grant.license === "CC-BY-SA-4.0" && (
            <span className="inline-flex items-center rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
              CC BY-SA 4.0
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 text-xs font-medium ${
            deadline.urgent ? "text-[#b45309]" : "text-stone-600"
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          {deadline.label}
        </span>
      </div>

      <Link href={`/grants/${grant.slug}`} className="mt-3 block">
        <h3 className="font-display text-xl font-semibold leading-snug text-stone-900 group-hover:text-[#0f6b5b] transition">
          {grant.title}
        </h3>
      </Link>

      <p className="mt-1 text-sm font-medium text-stone-600">{grant.funderName}</p>
      <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-stone-600">
        {grant.summary}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {grant.eligibleRegions.slice(0, 3).map((r) => (
          <span
            key={r}
            className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700"
          >
            <Globe2 className="h-3 w-3 text-stone-400" />
            {r}
          </span>
        ))}
        {grant.disciplines.slice(0, 3).map((d) => (
          <span
            key={d}
            className="rounded-md border border-stone-200 px-2 py-0.5 text-[11px] text-stone-600"
          >
            {disciplineLabel(d)}
          </span>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-3.5">
        <div>
          <span className="block text-[11px] uppercase tracking-wide text-stone-400">
            Funding
          </span>
          <span className="text-sm font-semibold text-stone-900">{amount}</span>
        </div>

        <div className="flex items-center gap-3">
          {grant.score != null && grant.score > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-stone-400">
              <Sparkles className="h-3 w-3" />
              Match {grant.score.toFixed(3)}
            </span>
          )}
          <Link
            href={`/grants/${grant.slug}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0f6b5b] hover:text-[#0a5346]"
          >
            Details
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
