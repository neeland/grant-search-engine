import { and, count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { grants, savedGrants } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { canSaveAnotherGrant } from "@/lib/entitlements";
import { extractClientIp } from "@/lib/rate-limit";

const saveSchema = z.object({
  grantId: z.string().uuid(),
  status: z
    .enum(["saved", "applying", "submitted", "awarded", "declined"])
    .default("saved"),
  notes: z.string().max(1500).optional(),
});

export async function GET(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select({
      savedId: savedGrants.id,
      status: savedGrants.status,
      notes: savedGrants.notes,
      updatedAt: savedGrants.updatedAt,
      grant: grants,
    })
    .from(savedGrants)
    .innerJoin(grants, eq(savedGrants.grantId, grants.id))
    .where(eq(savedGrants.userId, id.userId));

  return NextResponse.json({ items: rows });
}

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = saveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getDb();
  const [existing] = await db
    .select({ id: savedGrants.id })
    .from(savedGrants)
    .where(
      and(
        eq(savedGrants.userId, id.userId),
        eq(savedGrants.grantId, parsed.data.grantId),
      ),
    )
    .limit(1);

  if (!existing) {
    const [cnt] = await db
      .select({ total: count() })
      .from(savedGrants)
      .where(eq(savedGrants.userId, id.userId));

    if (!canSaveAnotherGrant(id.tier, cnt?.total ?? 0)) {
      return NextResponse.json(
        { error: "Saved grants limit reached for your plan. Upgrade to Pro for unlimited saves." },
        { status: 402 },
      );
    }
  }

  const [row] = await db
    .insert(savedGrants)
    .values({
      userId: id.userId,
      grantId: parsed.data.grantId,
      status: parsed.data.status,
      notes: parsed.data.notes ?? null,
    })
    .onConflictDoUpdate({
      target: [savedGrants.userId, savedGrants.grantId],
      set: {
        status: parsed.data.status,
        notes: parsed.data.notes ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();

  return NextResponse.json({ item: row }, { status: existing ? 200 : 201 });
}

export async function DELETE(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const grantId = url.searchParams.get("grantId");
  if (!grantId) {
    return NextResponse.json({ error: "grantId is required" }, { status: 400 });
  }

  const db = getDb();
  await db
    .delete(savedGrants)
    .where(and(eq(savedGrants.userId, id.userId), eq(savedGrants.grantId, grantId)));

  return NextResponse.json({ ok: true });
}
