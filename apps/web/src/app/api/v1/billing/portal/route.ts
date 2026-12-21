import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { billingProvider } from "@/lib/billing";
import { getEnv } from "@/lib/env";
import { extractClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const [sub] = await db
    .select({ customerId: subscriptions.stripeCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, id.userId))
    .limit(1);

  if (!sub?.customerId) {
    return NextResponse.json(
      { error: "No active Stripe customer record found for this account." },
      { status: 404 },
    );
  }

  const appUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const portal = await billingProvider.createPortalSession({
    customerId: sub.customerId,
    returnUrl: `${appUrl}/dashboard/billing`,
  });

  if (!portal.configured || !portal.url) {
    return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });
  }

  return NextResponse.json({ url: portal.url });
}
