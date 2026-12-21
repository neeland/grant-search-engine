import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { apiKeys, subscriptions } from "@/db/schema";
import { getAuth } from "./auth";
import type { EffectiveTier } from "./entitlements";

export function generateApiKey(): { plaintext: string; prefix: string; hash: string } {
  const random = crypto.randomBytes(24).toString("base64url");
  const plaintext = `ga_live_${random}`;
  const prefix = plaintext.slice(0, 14);
  const hash = hashApiKey(plaintext);
  return { plaintext, prefix, hash };
}

export function hashApiKey(plaintext: string): string {
  return crypto.createHash("sha256").update(plaintext).digest("hex");
}

export interface RequestIdentity {
  tier: EffectiveTier;
  userId: string | null;
  email: string | null;
  role: string | null;
  apiKeyId: string | null;
  rateLimitKey: string;
}

export async function getSessionUser() {
  try {
    const hdrs = await headers();
    const session = await getAuth().api.getSession({ headers: hdrs });
    if (!session?.user) return null;
    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: (session.user as { role?: string }).role ?? "user",
    };
  } catch {
    return null;
  }
}

export async function getUserPlanTier(userId: string): Promise<EffectiveTier> {
  try {
    const db = getDb();
    const [sub] = await db
      .select({ planTier: subscriptions.planTier, status: subscriptions.status })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    if (!sub) return "free";
    if (sub.status === "active" || sub.status === "trialing") {
      return sub.planTier;
    }
    return "free";
  } catch {
    return "free";
  }
}

export async function resolveApiIdentity(
  reqHeaders: Headers,
  fallbackIp: string,
): Promise<RequestIdentity> {
  // 1. Check Bearer / X-API-Key header
  const authHeader = reqHeaders.get("authorization");
  const bearerKey = authHeader?.toLowerCase().startsWith("bearer ga_")
    ? authHeader.slice(7).trim()
    : null;
  const rawKey = reqHeaders.get("x-api-key")?.trim() || bearerKey;

  if (rawKey && rawKey.startsWith("ga_")) {
    try {
      const db = getDb();
      const keyHash = hashApiKey(rawKey);
      const [row] = await db
        .select({
          id: apiKeys.id,
          userId: apiKeys.userId,
          planTier: apiKeys.planTier,
        })
        .from(apiKeys)
        .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
        .limit(1);

      if (row) {
        // Fire-and-forget lastUsedAt update
        void db
          .update(apiKeys)
          .set({ lastUsedAt: new Date() })
          .where(eq(apiKeys.id, row.id))
          .catch(() => {});

        const currentTier = await getUserPlanTier(row.userId);
        return {
          tier: currentTier === "free" ? row.planTier : currentTier,
          userId: row.userId,
          email: null,
          role: "user",
          apiKeyId: row.id,
          rateLimitKey: `key:${row.id}`,
        };
      }
    } catch {
      // Fall through to anonymous if DB check fails
    }
  }

  // 2. Check Better Auth session cookie
  try {
    const session = await getAuth().api.getSession({ headers: reqHeaders });
    if (session?.user) {
      const tier = await getUserPlanTier(session.user.id);
      return {
        tier,
        userId: session.user.id,
        email: session.user.email,
        role: (session.user as { role?: string }).role ?? "user",
        apiKeyId: null,
        rateLimitKey: `user:${session.user.id}`,
      };
    }
  } catch {
    // Ignore cookie errors for public endpoints
  }

  // 3. Anonymous IP identity
  return {
    tier: "anonymous",
    userId: null,
    email: null,
    role: null,
    apiKeyId: null,
    rateLimitKey: `ip:${fallbackIp}`,
  };
}
