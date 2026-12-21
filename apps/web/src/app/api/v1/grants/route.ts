import { NextResponse } from "next/server";
import { getSearchBackend, parseSearchQueryFromUrl } from "@/lib/search";
import { resolveApiIdentity } from "@/lib/api-keys";
import { getEntitlements } from "@/lib/entitlements";
import {
  checkRateLimit,
  extractClientIp,
  rateLimitHeaders,
} from "@/lib/rate-limit";
import { generateEmbedding } from "@/lib/llm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ip = extractClientIp(req.headers);
  const identity = await resolveApiIdentity(req.headers, ip);
  const entitlements = getEntitlements(identity.tier);

  const rl = await checkRateLimit(identity.rateLimitKey, entitlements.requestsPerMinute, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Authenticate or upgrade plan for higher limits." },
      { status: 429, headers: rateLimitHeaders(rl) },
    );
  }

  try {
    const url = new URL(req.url);
    const input = parseSearchQueryFromUrl(url.searchParams);

    let queryEmbedding: number[] | null = null;
    if (input.q && input.mode === "hybrid") {
      queryEmbedding = await generateEmbedding(input.q);
    }

    const result = await getSearchBackend().searchGrants(input, { queryEmbedding });
    const cacheHeaders: Record<string, string> =
      identity.tier === "anonymous"
        ? { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" }
        : { "Cache-Control": "private, no-store" };

    return NextResponse.json(result, {
      headers: { ...rateLimitHeaders(rl), ...cacheHeaders },
    });
  } catch (err) {
    console.error("[api/v1/grants] error:", err);
    return NextResponse.json(
      { error: "Invalid search query or database unavailable" },
      { status: 400, headers: rateLimitHeaders(rl) },
    );
  }
}
