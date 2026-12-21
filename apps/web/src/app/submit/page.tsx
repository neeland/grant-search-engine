"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { GRANT_CATEGORIES, DISCIPLINES, CAREER_STAGES } from "@/lib/taxonomy";

export default function SubmitGrantPage() {
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const fd = new FormData(e.currentTarget);
    const payload = {
      title: String(fd.get("title") ?? ""),
      funder_name: String(fd.get("funder_name") ?? ""),
      summary: String(fd.get("summary") ?? ""),
      eligibility_md: String(fd.get("eligibility_md") ?? "") || undefined,
      category: String(fd.get("category") ?? "research_grant"),
      region_code: String(fd.get("region_code") ?? "GLOBAL"),
      official_url: String(fd.get("official_url") ?? ""),
      currency_code: String(fd.get("currency_code") ?? "USD"),
      amount_max: fd.get("amount_max") ? Number(fd.get("amount_max")) : null,
      deadline_type: String(fd.get("deadline_type") ?? "fixed"),
      deadline_at: String(fd.get("deadline_at") ?? "") || null,
      disciplines: fd.getAll("disciplines").map(String),
      career_stages: fd.getAll("career_stages").map(String),
      submitted_by_email: String(fd.get("submitted_by_email") ?? ""),
      website_honeypot: String(fd.get("website_honeypot") ?? ""),
    };

    const res = await fetch("/api/v1/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    setSubmitting(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Submission failed. Please verify all fields.");
      return;
    }
    const data = (await res.json()) as { id: string };
    setSubmittedId(data.id);
  }

  if (submittedId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#0f6b5b]" />
        <h1 className="mt-4 font-display text-3xl font-semibold text-stone-900">
          Thank you for contributing
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Your submission (<code className="font-mono-code text-xs">{submittedId}</code>) has been added to our editorial review queue and will go live once verified against the official source.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-semibold text-stone-900">
        Submit a Grant or Update
      </h1>
      <p className="mt-2 text-sm text-stone-600">
        Help keep the index accurate for researchers everywhere. All submissions
        pass through human review before publication.
      </p>

      <form
        onSubmit={onSubmit}
        className="mt-8 space-y-5 rounded-xl border border-[#e5e2da] bg-white p-6 shadow-sm"
      >
        <input
          type="text"
          name="website_honeypot"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-stone-800">
              Opportunity Title *
            </label>
            <input
              required
              name="title"
              placeholder="e.g., Global Climate Postdoctoral Fellowship 2027"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Funder / Institution *
            </label>
            <input
              required
              name="funder_name"
              placeholder="e.g., Wellcome Trust"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Official Source URL *
            </label>
            <input
              required
              type="url"
              name="official_url"
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Category
            </label>
            <select
              name="category"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            >
              {GRANT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Primary Region
            </label>
            <select
              name="region_code"
              defaultValue="GLOBAL"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            >
              <option value="GLOBAL">Global / International</option>
              <option value="IN">India</option>
              <option value="EU">European Union</option>
              <option value="GB">United Kingdom</option>
              <option value="US">United States</option>
              <option value="AF">Africa</option>
              <option value="APAC">Asia-Pacific</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Max Funding Amount (optional)
            </label>
            <input
              type="number"
              name="amount_max"
              placeholder="50000"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Currency Code
            </label>
            <input
              name="currency_code"
              defaultValue="USD"
              maxLength={3}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#0f6b5b]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Deadline Type
            </label>
            <select
              name="deadline_type"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            >
              <option value="fixed">Fixed Date</option>
              <option value="rolling">Rolling</option>
              <option value="annual_cycle">Annual Cycle</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800">
              Deadline Date (optional)
            </label>
            <input
              type="date"
              name="deadline_at"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-800">
            Short Summary *
          </label>
          <textarea
            required
            name="summary"
            rows={3}
            placeholder="Describe what the grant funds and who should apply..."
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-800">
            Eligibility Notes (optional)
          </label>
          <textarea
            name="eligibility_md"
            rows={3}
            placeholder="Citizenship, degree stage, institutional host requirements..."
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
          />
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-stone-800">Disciplines</legend>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {DISCIPLINES.slice(0, 9).map((d) => (
              <label key={d.value} className="flex items-center gap-2 text-xs text-stone-700">
                <input type="checkbox" name="disciplines" value={d.value} />
                {d.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-stone-800">Career Stages</legend>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {CAREER_STAGES.slice(0, 8).map((c) => (
              <label key={c.value} className="flex items-center gap-2 text-xs text-stone-700">
                <input type="checkbox" name="career_stages" value={c.value} />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="block text-sm font-medium text-stone-800">
            Your Email (optional, for verification follow-up)
          </label>
          <input
            type="email"
            name="submitted_by_email"
            placeholder="researcher@university.edu"
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#0f6b5b]"
          />
        </div>

        {error && <p className="text-sm text-red-700">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[#0f6b5b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0a5346] disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit for Review"}
        </button>
      </form>
    </div>
  );
}
