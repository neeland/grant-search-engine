import { Download, Terminal, Cpu, FileJson } from "lucide-react";
import { getEnv } from "@/lib/env";
import { getLatestDumpInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function DataAndApiPage() {
  const appUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const dumpInfo = await getLatestDumpInfo();
  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        grantatlas: {
          url: `${appUrl}/api/mcp`,
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div>
        <h1 className="font-display text-3xl font-semibold text-stone-900">
          REST API, MCP Server &amp; Open Data Dumps
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600">
          Programmatically query GrantAtlas from institutional portals, data
          notebooks, or AI research assistants using our REST API or Streamable
          HTTP Model Context Protocol (MCP) endpoint.
        </p>
      </div>

      {/* MCP Integration */}
      <section className="rounded-xl border border-[#e5e2da] bg-white p-6">
        <div className="flex items-center gap-2 text-[#0f6b5b]">
          <Cpu className="h-5 w-5" />
          <h2 className="font-display text-xl font-semibold text-stone-900">
            MCP Endpoint (Streamable HTTP)
          </h2>
        </div>
        <p className="mt-2 text-sm text-stone-600">
          Endpoint: <code className="font-mono-code rounded bg-stone-100 px-1.5 py-0.5 text-xs">{appUrl}/api/mcp</code>
        </p>
        <p className="mt-2 text-sm text-stone-600">
          Exposed tools: <code className="font-mono-code text-xs">search_grants</code>,{" "}
          <code className="font-mono-code text-xs">get_grant</code>,{" "}
          <code className="font-mono-code text-xs">list_facets</code>, and{" "}
          <code className="font-mono-code text-xs">match_profile</code>.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono-code text-xs text-stone-100">
          {mcpConfig}
        </pre>
      </section>

      {/* REST API */}
      <section className="rounded-xl border border-[#e5e2da] bg-white p-6">
        <div className="flex items-center gap-2 text-[#0f6b5b]">
          <Terminal className="h-5 w-5" />
          <h2 className="font-display text-xl font-semibold text-stone-900">
            REST API v1
          </h2>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs uppercase tracking-wider text-stone-500">
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Endpoint</th>
                <th className="py-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-700">
              <tr>
                <td className="py-2.5 pr-4 font-mono-code text-xs text-[#0f6b5b]">GET</td>
                <td className="py-2.5 pr-4 font-mono-code text-xs">/api/v1/grants?q=...&amp;region=IN&amp;category=fellowship</td>
                <td className="py-2.5">Hybrid keyword + vector search with facets &amp; pagination</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono-code text-xs text-[#0f6b5b]">GET</td>
                <td className="py-2.5 pr-4 font-mono-code text-xs">/api/v1/grants/:slug</td>
                <td className="py-2.5">Full grant record including attribution &amp; license metadata</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono-code text-xs text-[#0f6b5b]">GET</td>
                <td className="py-2.5 pr-4 font-mono-code text-xs">/api/v1/facets</td>
                <td className="py-2.5">Dynamic facet values and active counts</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono-code text-xs text-[#0f6b5b]">GET</td>
                <td className="py-2.5 pr-4 font-mono-code text-xs">/api/v1/funders</td>
                <td className="py-2.5">Verified funder directory with active opportunity counts</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono-code text-xs text-amber-800">POST</td>
                <td className="py-2.5 pr-4 font-mono-code text-xs">/api/v1/match</td>
                <td className="py-2.5">Authenticated AI researcher profile eligibility matching</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-stone-500">
          Pass <code className="font-mono-code">X-API-Key: ga_live_...</code> (from the API / Lab plan) for higher sliding-window rate limits (600 req/min).
        </p>
      </section>

      {/* Open Data Dumps */}
      <section id="dumps" className="rounded-xl border border-[#e5e2da] bg-white p-6">
        <div className="flex items-center gap-2 text-[#0f6b5b]">
          <Download className="h-5 w-5" />
          <h2 className="font-display text-xl font-semibold text-stone-900">
            Open-Licensed Bulk Dumps
          </h2>
        </div>
        <p className="mt-2 text-sm text-stone-600">
          Only records tagged with open licenses (<code>public_official</code>,{" "}
          <code>CC0</code>, <code>CC-BY-4.0</code>, or <code>CC-BY-SA-4.0</code>)
          are included in bulk downloads. Any derived work using{" "}
          <code>CC-BY-SA-4.0</code> rows (such as optional imports from{" "}
          <a href="https://indiagrants.org" className="text-[#0f6b5b] underline" target="_blank" rel="noopener noreferrer">
            indiagrants.org
          </a>
          ) must preserve attribution, indicate changes, and share adaptations under CC BY-SA 4.0.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href="/api/v1/dumps/latest?format=json"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f6b5b] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0a5346]"
          >
            <FileJson className="h-4 w-4" />
            Download Open JSON Export
          </a>
          {dumpInfo.available && (
            <a
              href="/api/v1/dumps/latest?format=zip"
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 hover:border-[#0f6b5b]"
            >
              <Download className="h-4 w-4" />
              Download ZIP Archive
              {dumpInfo.sizeBytes ? ` (${Math.round(dumpInfo.sizeBytes / 1024)} KB)` : ""}
            </a>
          )}
        </div>
      </section>
    </div>
  );
}
