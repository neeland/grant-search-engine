import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { apiKeys } from "@/db/schema";
import { generateApiKey, resolveApiIdentity } from "@/lib/api-keys";
import { getEntitlements } from "@/lib/entitlements";
import { extractClientIp } from "@/lib/rate-limit";

const createKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export async function GET(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      planTier: apiKeys.planTier,
      lastUsedAt: apiKeys.lastUsedAt,
      revokedAt: apiKeys.revokedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, id.userId))
    .orderBy(desc(apiKeys.createdAt));

  return NextResponse.json({ items: rows });
}

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ent = getEntitlements(id.tier);
  if (!ent.allowApiKeys && id.role !== "admin") {
    return NextResponse.json(
      { error: "Programmatic API keys require the API / Lab plan." },
      { status: 402 },
    );
  }

  const parsed = createKeySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Key name is required" }, { status: 400 });
  }

  const generated = generateApiKey();
  const db = getDb();
  const [created] = await db
    .insert(apiKeys)
    .values({
      userId: id.userId,
      name: parsed.data.name,
      keyPrefix: generated.prefix,
      keyHash: generated.hash,
      planTier: id.tier === "anonymous" ? "free" : id.tier,
      scopes: ["read"],
    })
    .returning({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
    });

  return NextResponse.json(
    {
      item: created,
      secretKey: generated.plaintext,
      warning: "Copy this key now — it will not be shown again.",
    },
    { status: 201 },
  );
}

export async function DELETE(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const keyId = new URL(req.url).searchParams.get("id");
  if (!keyId) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const db = getDb();
  await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, id.userId), isNull(apiKeys.revokedAt)));

  return NextResponse.json({ ok: true });
}
