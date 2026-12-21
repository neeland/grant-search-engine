"use client";

import { useState } from "react";
import { Bookmark, Check } from "lucide-react";

export function SaveGrantButton({ grantId }: { grantId: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  async function onSave() {
    setState("saving");
    setMsg(null);
    const res = await fetch("/api/v1/saved", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grantId, status: "saved" }),
    });
    if (res.ok) {
      setState("saved");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setState("error");
    setMsg(
      res.status === 401
        ? "Sign in first to save and track deadlines."
        : data.error ?? "Could not save grant.",
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={onSave}
        disabled={state === "saving" || state === "saved"}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 transition hover:border-[#0f6b5b] hover:text-[#0f6b5b] disabled:opacity-70"
      >
        {state === "saved" ? (
          <>
            <Check className="h-4 w-4 text-[#0f6b5b]" />
            Saved to Tracker
          </>
        ) : (
          <>
            <Bookmark className="h-4 w-4" />
            {state === "saving" ? "Saving..." : "Save Grant"}
          </>
        )}
      </button>
      {msg && <p className="mt-1.5 text-xs text-amber-800">{msg}</p>}
    </div>
  );
}
