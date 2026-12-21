"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, ExternalLink } from "lucide-react";

interface Candidate {
  id: string;
  origin: string;
  sourceUrl: string;
  confidenceScore: number;
  reviewStatus: string;
  submittedByEmail: string | null;
  extractedJson: Record<string, unknown>;
  createdAt: string;
}

export function AdminReviewClient({
  candidates,
}: {
  candidates: Candidate[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function decide(id: string, decision: "approve" | "reject") {
    setBusyId(id);
    await fetch(`/api/admin/candidates/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    setBusyId(null);
    router.refresh();
  }

  if (candidates.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-600">
        Review queue is clear — no pending candidates.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {candidates.map((c) => {
        const data = c.extractedJson;
        return (
          <div
            key={c.id}
            className="rounded-xl border border-[#e5e2da] bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                    origin: {c.origin}
                  </span>
                  <span className="rounded bg-[#edf5f3] px-2 py-0.5 font-medium text-[#0f6b5b]">
                    confidence: {Math.round(c.confidenceScore * 100)}%
                  </span>
                </div>
                <h2 className="mt-2 font-display text-xl font-semibold text-stone-900">
                  {String(data.title ?? "Untitled Candidate")}
                </h2>
                <p className="text-sm text-stone-600">
                  {String(data.funder_name ?? "Unknown funder")}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === c.id}
                  onClick={() => decide(c.id, "approve")}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0f6b5b] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0a5346] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve &amp; Publish
                </button>
                <button
                  type="button"
                  disabled={busyId === c.id}
                  onClick={() => decide(c.id, "reject")}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>

            <p className="mt-3 text-sm text-stone-700">
              {String(data.summary ?? "")}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-stone-500">
              <a
                href={c.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#0f6b5b] hover:underline"
              >
                Official source <ExternalLink className="h-3 w-3" />
              </a>
              {c.submittedByEmail && <span>Submitted by: {c.submittedByEmail}</span>}
              <span>Category: {String(data.category ?? "research_grant")}</span>
            </div>

            <details className="mt-3 text-xs">
              <summary className="cursor-pointer font-medium text-stone-600">
                Inspect extracted JSON payload
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-stone-900 p-3 font-mono-code text-[11px] text-stone-100">
                {JSON.stringify(data, null, 2)}
              </pre>
            </details>
          </div>
        );
      })}
    </div>
  );
}
