import { NextResponse } from "next/server";
import { getSearchBackend } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  const facets = await getSearchBackend().getFacets();
  return NextResponse.json(facets, {
    headers: {
      "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
    },
  });
}
