import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { grantCandidates, grantIngestRuns, grantSources } from "@/db/schema";
import { getSessionUser } from "@/lib/api-keys";
import { AdminReviewClient } from "@/components/AdminReviewClient";

export const dynamic = "force-dynamic";

export default async function AdminReviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/auth");
  if (user.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-stone-900">
          Admin Access Required
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Add your email to <code className="font-mono-code text-xs">ADMIN_EMAILS</code> before signing up to access moderation tools.
        </p>
      </div>
    );
  }

  const db = getDb();
  const [candidates, sources, runs] = await Promise.all([
    db
      .select()
      .from(grantCandidates)
      .where(eq(grantCandidates.reviewStatus, "pending"))
      .orderBy(desc(grantCandidates.createdAt))
      .limit(50),
    db.select().from(grantSources).orderBy(desc(grantSources.updatedAt)).limit(30),
    db.select().from(grantIngestRuns).orderBy(desc(grantIngestRuns.startedAt)).limit(10),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e2da] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900">
            Editorial Moderation Queue
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Review scraped updates and community submissions before publishing live.
          </p>
        </div>
        <Link href="/dashboard" className="text-sm font-medium text-[#0f6b5b] hover:underline">
          ← Back to Dashboard
        </Link>
      </div>

      <AdminReviewClient
        candidates={candidates.map((c) => ({
          id: c.id,
          origin: c.origin,
          sourceUrl: c.sourceUrl,
          confidenceScore: c.confidenceScore,
          reviewStatus: c.reviewStatus,
          submittedByEmail: c.submittedByEmail,
          extractedJson: c.extractedJson as Record<string, unknown>,
          createdAt: c.createdAt.toISOString(),
        }))}
      />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#e5e2da] bg-white p-5">
          <h2 className="font-display text-xl font-semibold text-stone-900">
            Ingestion Sources ({sources.length})
          </h2>
          <div className="mt-3 divide-y divide-stone-100 text-sm">
            {sources.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5">
                <div className="min-w-0 pr-3">
                  <p className="truncate font-medium text-stone-900">{s.name}</p>
                  <p className="truncate text-xs text-stone-500">
                    {s.regionCode} · {s.fetchMode} · {s.scheduleCron}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${
                    s.enabled
                      ? "bg-[#edf5f3] text-[#0f6b5b]"
                      : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {s.enabled ? s.healthStatus : "paused"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#e5e2da] bg-white p-5">
          <h2 className="font-display text-xl font-semibold text-stone-900">
            Recent Ingest Runs
          </h2>
          <div className="mt-3 divide-y divide-stone-100 text-sm">
            {runs.length === 0 ? (
              <p className="py-4 text-xs text-stone-500">
                No ingest runs yet. Trigger <code className="font-mono-code">worker ingest</code> via CLI or Cloud Scheduler.
              </p>
            ) : (
              runs.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2.5 text-xs">
                  <span>
                    {r.regionCode ?? "ALL"} · {r.pagesFetched} fetched / {r.pagesChanged} changed
                  </span>
                  <span className="font-medium text-stone-700">
                    {r.status} ({r.candidatesCreated} new)
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
