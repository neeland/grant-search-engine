"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Key, Sparkles, Trash2, ExternalLink } from "lucide-react";
import { CAREER_STAGES, DISCIPLINES } from "@/lib/taxonomy";

interface SavedItem {
  savedId: string;
  status: string;
  notes: string | null;
  grant: {
    id: string;
    slug: string;
    title: string;
    funderName: string;
    deadlineAt: string | null;
    deadlineType: string;
    officialUrl: string;
  };
}

interface AlertItem {
  id: string;
  name: string;
  queryText: string;
  cadence: string;
  enabled: boolean;
}

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

interface MatchResult {
  grant: {
    slug: string;
    title: string;
    funderName: string;
    officialUrl: string;
  };
  fitScore: number;
  reasons: string[];
  gaps: string[];
}

export function DashboardClient({
  user,
  planTier,
}: {
  user: { name: string; email: string; role: string };
  planTier: string;
}) {
  const [tab, setTab] = useState<"saved" | "alerts" | "match" | "keys">("saved");
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Alert creation form
  const [alertName, setAlertName] = useState("");
  const [alertQuery, setAlertQuery] = useState("");
  const [alertCadence, setAlertCadence] = useState<"weekly" | "daily">("weekly");

  // AI Match form
  const [careerStage, setCareerStage] = useState("postdoc");
  const [country, setCountry] = useState("IN");
  const [selectedDisc, setSelectedDisc] = useState<string[]>(["natural_sciences"]);
  const [summary, setSummary] = useState("");
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [matching, setMatching] = useState(false);

  // API key form
  const [keyName, setKeyName] = useState("");

  async function refreshAll() {
    const [sRes, aRes, kRes] = await Promise.all([
      fetch("/api/v1/saved"),
      fetch("/api/v1/alerts"),
      fetch("/api/v1/keys"),
    ]);
    if (sRes.ok) setSaved(((await sRes.json()) as { items: SavedItem[] }).items);
    if (aRes.ok) setAlerts(((await aRes.json()) as { items: AlertItem[] }).items);
    if (kRes.ok) setKeys(((await kRes.json()) as { items: ApiKeyItem[] }).items);
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  async function createAlert(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/v1/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: alertName,
        queryText: alertQuery,
        cadence: alertCadence,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFeedback(data.error ?? "Failed to create alert");
      return;
    }
    setAlertName("");
    setAlertQuery("");
    void refreshAll();
  }

  async function runMatch(e: React.FormEvent) {
    e.preventDefault();
    setMatching(true);
    setFeedback(null);
    const res = await fetch("/api/v1/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        careerStage,
        disciplines: selectedDisc,
        citizenship: country,
        summary,
        limit: 8,
      }),
    });
    setMatching(false);
    const data = (await res.json().catch(() => ({}))) as {
      matches?: MatchResult[];
      error?: string;
    };
    if (!res.ok) {
      setFeedback(data.error ?? "AI matching failed");
      return;
    }
    setMatches(data.matches ?? []);
  }

  async function createApiKey(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setNewKeySecret(null);
    const res = await fetch("/api/v1/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: keyName }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      secretKey?: string;
      error?: string;
    };
    if (!res.ok) {
      setFeedback(data.error ?? "Could not create API key");
      return;
    }
    setNewKeySecret(data.secretKey ?? null);
    setKeyName("");
    void refreshAll();
  }

  async function openPortal() {
    const res = await fetch("/api/v1/billing/portal", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (data.url) window.location.href = data.url;
    else setFeedback(data.error ?? "No active billing subscription found.");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e2da] pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900">
            Welcome, {user.name}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {user.email} · Plan:{" "}
            <span className="rounded bg-[#edf5f3] px-2 py-0.5 text-xs font-semibold uppercase text-[#0f6b5b]">
              {planTier}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {user.role === "admin" && (
            <Link
              href="/admin/review"
              className="rounded-lg bg-amber-100 px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-200"
            >
              Moderation Queue
            </Link>
          )}
          <button
            type="button"
            onClick={openPortal}
            className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:border-[#0f6b5b]"
          >
            Manage Billing
          </button>
          <Link
            href="/pricing"
            className="rounded-lg bg-[#0f6b5b] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0a5346]"
          >
            Upgrade Plan
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { id: "saved", label: `Saved Grants (${saved.length})` },
          { id: "alerts", label: `Search Alerts (${alerts.length})`, icon: Bell },
          { id: "match", label: "AI Eligibility Match", icon: Sparkles },
          { id: "keys", label: `API Keys (${keys.filter((k) => !k.revokedAt).length})`, icon: Key },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id as typeof tab);
              setFeedback(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === t.id
                ? "bg-[#0f6b5b] text-white"
                : "text-stone-700 hover:bg-stone-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {feedback}
        </div>
      )}

      {/* Saved Grants Tab */}
      {tab === "saved" && (
        <div className="mt-6 space-y-3">
          {saved.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">
              No saved grants yet.{" "}
              <Link href="/grants" className="text-[#0f6b5b] underline">
                Explore active calls
              </Link>{" "}
              to start tracking deadlines.
            </p>
          ) : (
            saved.map((item) => (
              <div
                key={item.savedId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e2da] bg-white p-4"
              >
                <div>
                  <Link
                    href={`/grants/${item.grant.slug}`}
                    className="font-display text-lg font-semibold text-stone-900 hover:text-[#0f6b5b]"
                  >
                    {item.grant.title}
                  </Link>
                  <p className="text-sm text-stone-600">
                    {item.grant.funderName} · Status: {item.status}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <a
                    href={item.grant.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0f6b5b] hover:underline"
                  >
                    Portal <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/v1/saved?grantId=${item.grant.id}`, {
                        method: "DELETE",
                      });
                      void refreshAll();
                    }}
                    className="text-stone-400 hover:text-red-600"
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Alerts Tab */}
      {tab === "alerts" && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={createAlert}
            className="space-y-4 rounded-xl border border-[#e5e2da] bg-white p-5"
          >
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Create Search Alert
            </h2>
            <div>
              <label className="block text-xs font-medium text-stone-700">Label</label>
              <input
                required
                value={alertName}
                onChange={(e) => setAlertName(e.target.value)}
                placeholder="Climate Postdoc Fellowships"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Query keywords</label>
              <input
                value={alertQuery}
                onChange={(e) => setAlertQuery(e.target.value)}
                placeholder="climate health postdoc"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Cadence</label>
              <select
                value={alertCadence}
                onChange={(e) => setAlertCadence(e.target.value as "weekly" | "daily")}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="weekly">Weekly digest</option>
                <option value="daily">Daily digest (Pro / API)</option>
              </select>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#0f6b5b] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a5346]"
            >
              Save Alert
            </button>
          </form>

          <div className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-[#e5e2da] bg-white p-4"
              >
                <div>
                  <p className="font-medium text-stone-900">{a.name}</p>
                  <p className="text-xs text-stone-500">
                    Query: &ldquo;{a.queryText || "all new"}&rdquo; · {a.cadence}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/alerts?id=${a.id}`, { method: "DELETE" });
                    void refreshAll();
                  }}
                  className="text-stone-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Eligibility Match Tab */}
      {tab === "match" && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={runMatch}
            className="space-y-4 rounded-xl border border-[#e5e2da] bg-white p-5 self-start"
          >
            <h2 className="font-display text-xl font-semibold text-stone-900">
              Researcher Profile
            </h2>
            <div>
              <label className="block text-xs font-medium text-stone-700">Career Stage</label>
              <select
                value={careerStage}
                onChange={(e) => setCareerStage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {CAREER_STAGES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Citizenship / Region Code</label>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
                placeholder="IN, ZA, GB, US, EU"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Disciplines</label>
              <div className="mt-1.5 grid grid-cols-2 gap-1 text-xs">
                {DISCIPLINES.slice(0, 8).map((d) => (
                  <label key={d.value} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selectedDisc.includes(d.value)}
                      onChange={(e) => {
                        setSelectedDisc((prev) =>
                          e.target.checked
                            ? [...prev, d.value]
                            : prev.filter((x) => x !== d.value),
                        );
                      }}
                    />
                    {d.label}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700">Research Focus Summary</label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Postdoctoral researcher studying climate-driven infectious disease modelling in South Asia..."
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={matching}
              className="w-full rounded-lg bg-[#0f6b5b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0a5346] disabled:opacity-60"
            >
              {matching ? "Matching..." : "Find Eligible Grants"}
            </button>
          </form>

          <div className="space-y-3">
            {matches.map((m) => (
              <div
                key={m.grant.slug}
                className="rounded-xl border border-[#e5e2da] bg-white p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/grants/${m.grant.slug}`}
                    className="font-display text-lg font-semibold text-stone-900 hover:text-[#0f6b5b]"
                  >
                    {m.grant.title}
                  </Link>
                  <span className="rounded-full bg-[#edf5f3] px-3 py-0.5 text-xs font-semibold text-[#0f6b5b]">
                    {m.fitScore}% fit
                  </span>
                </div>
                <p className="text-xs text-stone-500">{m.grant.funderName}</p>
                <ul className="mt-2.5 space-y-1 text-xs text-emerald-800">
                  {m.reasons.map((r) => (
                    <li key={r}>✓ {r}</li>
                  ))}
                </ul>
                {m.gaps.length > 0 && (
                  <ul className="mt-1.5 space-y-1 text-xs text-amber-800">
                    {m.gaps.map((g) => (
                      <li key={g}>! {g}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* API Keys Tab */}
      {tab === "keys" && (
        <div className="mt-6 space-y-5">
          <form onSubmit={createApiKey} className="flex flex-wrap gap-2">
            <input
              required
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Lab portal / CI integration"
              className="flex-1 min-w-[220px] rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0f6b5b] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a5346]"
            >
              Generate API Key
            </button>
          </form>

          {newKeySecret && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <p className="font-semibold text-emerald-900">
                Copy your new API key (shown once):
              </p>
              <code className="mt-2 block break-all rounded bg-white p-2 font-mono-code text-xs">
                {newKeySecret}
              </code>
            </div>
          )}

          <div className="space-y-2">
            {keys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between rounded-xl border border-[#e5e2da] bg-white p-4 text-sm"
              >
                <div>
                  <p className="font-medium text-stone-900">{k.name}</p>
                  <p className="font-mono-code text-xs text-stone-500">
                    {k.keyPrefix}… {k.revokedAt ? "(revoked)" : ""}
                  </p>
                </div>
                {!k.revokedAt && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/v1/keys?id=${k.id}`, { method: "DELETE" });
                      void refreshAll();
                    }}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
