"use client";

import { useState } from "react";
import { Check } from "lucide-react";

const PLANS = [
  {
    id: "free" as const,
    name: "Free Researcher",
    price: "$0",
    tagline: "Essential search and tracking for individual scholars.",
    features: [
      "Public faceted & keyword search",
      "50 hybrid semantic queries / day",
      "Save up to 25 grants",
      "1 weekly saved-search digest email",
      "3 AI eligibility matches / month",
      "Weekly open-data snapshot",
    ],
    cta: "Start Free",
  },
  {
    id: "pro" as const,
    name: "Pro Researcher",
    price: "$12",
    tagline: "Unlimited discovery, alerts, and AI profile matching.",
    highlight: true,
    features: [
      "Unlimited hybrid semantic search",
      "Unlimited saved grants & application tracker",
      "Up to 20 daily or weekly email alerts",
      "Unlimited AI eligibility matching & explanations",
      "Live calendar feed (.ics) & daily open snapshot",
      "120 req/min API & MCP throughput",
    ],
    cta: "Upgrade to Pro",
  },
  {
    id: "api_lab" as const,
    name: "API / Lab Plan",
    price: "$69",
    tagline: "For research offices, labs, incubators, and apps.",
    features: [
      "Everything in Pro Researcher",
      "Scoped programmatic API keys (ga_live_...)",
      "600 req/min REST API & MCP limits",
      "Up to 50 saved alerts & delta exports",
      "Priority ingestion source requests",
      "Dedicated support contact",
    ],
    cta: "Start API / Lab",
  },
];

export default function PricingPage() {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function startCheckout(plan: "free" | "pro" | "api_lab") {
    if (plan === "free") {
      window.location.href = "/auth?mode=signup";
      return;
    }
    setLoadingPlan(plan);
    setMessage(null);
    const res = await fetch("/api/v1/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    setLoadingPlan(null);

    if (res.status === 401) {
      window.location.href = "/auth?mode=signup";
      return;
    }
    if (data.url) {
      window.location.href = data.url;
      return;
    }
    setMessage(data.error ?? "Billing is not configured in this environment.");
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <h1 className="font-display text-4xl font-semibold text-stone-950">
          Simple, sustainable funding discovery
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-stone-600 sm:text-base">
          Public search remains free forever. Pro and API plans fund continuous
          crawler maintenance, verification, alerts, and AI infrastructure.
        </p>
      </div>

      {message && (
        <div className="mx-auto mt-6 max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
          {message}
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`flex flex-col rounded-2xl border p-6 ${
              plan.highlight
                ? "border-[#0f6b5b] bg-white shadow-lg ring-1 ring-[#0f6b5b]/15"
                : "border-[#e5e2da] bg-white"
            }`}
          >
            {plan.highlight && (
              <span className="mb-3 inline-block w-fit rounded-full bg-[#edf5f3] px-3 py-0.5 text-xs font-semibold text-[#0f6b5b]">
                Most Popular
              </span>
            )}
            <h2 className="font-display text-2xl font-semibold text-stone-900">
              {plan.name}
            </h2>
            <p className="mt-1 text-sm text-stone-600">{plan.tagline}</p>

            <p className="mt-5 flex items-baseline gap-1">
              <span className="font-display text-4xl font-semibold text-stone-950">
                {plan.price}
              </span>
              <span className="text-sm text-stone-500">/ month</span>
            </p>

            <ul className="mt-6 flex-1 space-y-2.5 text-sm text-stone-700">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0f6b5b]" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => startCheckout(plan.id)}
              disabled={loadingPlan === plan.id}
              className={`mt-8 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                plan.highlight
                  ? "bg-[#0f6b5b] text-white hover:bg-[#0a5346]"
                  : "border border-stone-300 bg-white text-stone-900 hover:border-[#0f6b5b]"
              }`}
            >
              {loadingPlan === plan.id ? "Redirecting..." : plan.cta}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
