import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { resolveApiIdentity } from "@/lib/api-keys";
import { billingProvider } from "@/lib/billing";
import { getEnv } from "@/lib/env";
import { extractClientIp } from "@/lib/rate-limit";

const bodySchema = z.object({
  plan: z.enum(["pro", "api_lab"]),
});

export async function POST(req: Request) {
  const id = await resolveApiIdentity(req.headers, extractClientIp(req.headers));
  if (!id.userId || !id.email) {
    return NextResponse.json({ error: "Sign in required to subscribe" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid plan selection" }, { status: 400 });
  }

  const db = getDb();
  const [sub] = await db
    .select({ customerId: subscriptions.stripeCustomerId })
    .from(subscriptions)
    .where(eq(subscriptions.userId, id.userId))
    .limit(1);

  const appUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const session = await billingProvider.createCheckoutSession({
    userId: id.userId,
    email: id.email,
    plan: parsed.data.plan,
    customerId: sub?.customerId ?? null,
    successUrl: `${appUrl}/dashboard/billing?checkout=success`,
    cancelUrl: `${appUrl}/pricing?checkout=cancelled`,
  });

  if (!session.configured || !session.url) {
    return NextResponse.json(
      {
        error: "Stripe billing is not configured yet in this environment. Set STRIPE_SECRET_KEY and price IDs.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ url: session.url });
}
