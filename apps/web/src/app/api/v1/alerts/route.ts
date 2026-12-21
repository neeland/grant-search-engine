import { and, count, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { savedSearches } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { canCreateAnotherAlert } from "@/lib/entitlements";
import { extractClientIp } from "@/lib/rate-limit";

const createAlertSchema = z.object({
  name: z.string().trim().min(2).max(120),
  queryText: z.string().trim().max(250).default(""),
  filtersJson: z.record(z.string(), z.unknown()).default({}),
  cadence: z.enum(["daily", "weekly"]).default("weekly"),
});

export async function GET(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const items = await db
    .select()
    .from(savedSearches)
    .where(eq(savedSearches.userId, id.userId))
    .orderBy(desc(savedSearches.createdAt));

  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createAlertSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alert payload" }, { status: 400 });
  }

  const db = getDb();
  const [cnt] = await db
    .select({ total: count() })
    .from(savedSearches)
    .where(eq(savedSearches.userId, id.userId));

  const gate = canCreateAnotherAlert(id.tier, cnt?.total ?? 0, parsed.data.cadence);
  if (!gate.allowed) {
    return NextResponse.json({ error: gate.reason }, { status: 402 });
  }

  const [created] = await db
    .insert(savedSearches)
    .values({
      userId: id.userId,
      name: parsed.data.name,
      queryText: parsed.data.queryText,
      filtersJson: parsed.data.filtersJson,
      cadence: parsed.data.cadence,
      enabled: true,
    })
    .returning();

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function DELETE(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const alertId = new URL(req.url).searchParams.get("id");
  if (!alertId) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const db = getDb();
  await db
    .delete(savedSearches)
    .where(and(eq(savedSearches.id, alertId), eq(savedSearches.userId, id.userId)));

  return NextResponse.json({ ok: true });
}
