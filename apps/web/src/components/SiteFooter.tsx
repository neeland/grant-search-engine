import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-[#e5e2da] bg-[#f4f2ec]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-display text-lg font-semibold text-stone-900">
              GrantAtlas
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-600">
              Multi-region discovery engine for research grants, fellowships,
              travel funding, and awards. Built for scholars, labs, and AI
              assistants with transparent open-data attribution.
            </p>
            <p className="mt-4 text-xs text-stone-500">
              Always verify live eligibility and deadlines directly on the
              official funder portal before submitting an application.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Discover
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-stone-700">
              <li><Link href="/grants?category=research_grant" className="hover:text-[#0f6b5b]">Research Grants</Link></li>
              <li><Link href="/grants?category=fellowship" className="hover:text-[#0f6b5b]">Fellowships</Link></li>
              <li><Link href="/grants?category=travel_grant" className="hover:text-[#0f6b5b]">Travel Grants</Link></li>
              <li><Link href="/grants?deadline=30d" className="hover:text-[#0f6b5b]">Closing in 30 Days</Link></li>
              <li><Link href="/funders" className="hover:text-[#0f6b5b]">Funder Directory</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Platform &amp; Open Data
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-stone-700">
              <li><Link href="/data" className="hover:text-[#0f6b5b]">REST API &amp; MCP Server</Link></li>
              <li><Link href="/data#dumps" className="hover:text-[#0f6b5b]">Data Dumps (ZIP / JSON)</Link></li>
              <li><Link href="/submit" className="hover:text-[#0f6b5b]">Submit Opportunity</Link></li>
              <li><Link href="/pricing" className="hover:text-[#0f6b5b]">Pricing &amp; API Plans</Link></li>
              <li><Link href="/dashboard" className="hover:text-[#0f6b5b]">Researcher Dashboard</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#e0ddd4] pt-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} GrantAtlas. Open-licensed records retain original CC BY-SA 4.0 / public-source attribution.</p>
          <p>Inspired by open academic infrastructure including indiagrants.org.</p>
        </div>
      </div>
    </footer>
  );
}
