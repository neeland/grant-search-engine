import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getDb } from "@/db";
import { auditLogs, subscriptions } from "@/db/schema";
import { billingProvider, verifyStripeWebhook } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
  }

  const rawBody = await req.text();
  let event: Stripe.Event;
  try {
    event = verifyStripeWebhook(rawBody, sig);
  } catch (err) {
    console.error("[webhook/stripe] Verification failed:", err);
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const db = getDb();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.userId;
      const plan = session.metadata?.plan === "api_lab" ? "api_lab" : "pro";
      if (userId) {
        await db
          .insert(subscriptions)
          .values({
            userId,
            planTier: plan,
            stripeCustomerId:
              typeof session.customer === "string" ? session.customer : null,
            stripeSubscriptionId:
              typeof session.subscription === "string" ? session.subscription : null,
            status: "active",
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: subscriptions.userId,
            set: {
              planTier: plan,
              stripeCustomerId:
                typeof session.customer === "string" ? session.customer : null,
              stripeSubscriptionId:
                typeof session.subscription === "string" ? session.subscription : null,
              status: "active",
              updatedAt: new Date(),
            },
          });

        await db.insert(auditLogs).values({
          actorId: "stripe",
          action: "subscription.activated",
          entityType: "user",
          entityId: userId,
          metadata: { plan, eventId: event.id },
        });
      }
      break;
    }

    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const priceId = sub.items.data[0]?.price?.id;
      const tier =
        event.type === "customer.subscription.deleted"
          ? "free"
          : billingProvider.mapPriceIdToTier(priceId);
      const periodEndSec = (sub as unknown as { current_period_end?: number })
        .current_period_end;

      await db
        .update(subscriptions)
        .set({
          planTier: tier === "anonymous" ? "free" : tier,
          stripePriceId: priceId ?? null,
          status: sub.status,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
          currentPeriodEnd: periodEndSec ? new Date(periodEndSec * 1000) : null,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.stripeSubscriptionId, sub.id));
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
