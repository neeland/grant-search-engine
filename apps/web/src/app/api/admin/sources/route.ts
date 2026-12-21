import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { grantSources } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { isSafeHttpUrl } from "@/lib/format";
import { extractClientIp } from "@/lib/rate-limit";

const createSourceSchema = z.object({
  name: z.string().trim().min(2).max(160),
  url: z.string().trim().url().refine(isSafeHttpUrl, "Must be http(s) URL"),
  sourceType: z.enum(["html", "rss", "pdf", "api", "json_dump"]).default("html"),
  regionCode: z.string().trim().min(2).max(12).default("GLOBAL"),
  fetchMode: z.enum(["http", "playwright"]).default("http"),
  scheduleCron: z.string().trim().min(5).max(60).default("0 3 * * *"),
});

export async function GET(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId || id.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const db = getDb();
  const rows = await db
    .select()
    .from(grantSources)
    .orderBy(desc(grantSources.updatedAt));
  return NextResponse.json({ items: rows });
}

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId || id.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const parsed = createSourceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid source payload" }, { status: 400 });
  }

  const db = getDb();
  const [created] = await db
    .insert(grantSources)
    .values(parsed.data)
    .returning();

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId || id.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    enabled?: boolean;
  } | null;
  if (!body?.id || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "id and enabled boolean required" }, { status: 400 });
  }

  const db = getDb();
  await db
    .update(grantSources)
    .set({ enabled: body.enabled, updatedAt: new Date() })
    .where(eq(grantSources.id, body.id));

  return NextResponse.json({ ok: true });
}
