import Stripe from "stripe";
import { getEnv } from "./env";
import type { EffectiveTier } from "./entitlements";

export interface CheckoutSessionResult {
  url: string | null;
  configured: boolean;
}

export interface BillingProvider {
  isConfigured(): boolean;
  createCheckoutSession(params: {
    userId: string;
    email: string;
    plan: "pro" | "api_lab";
    customerId?: string | null;
    successUrl: string;
    cancelUrl: string;
  }): Promise<CheckoutSessionResult>;
  createPortalSession(params: {
    customerId: string;
    returnUrl: string;
  }): Promise<CheckoutSessionResult>;
  mapPriceIdToTier(priceId?: string | null): EffectiveTier;
}

function getStripeClient(): Stripe | null {
  const key = getEnv().STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export class StripeBillingProvider implements BillingProvider {
  isConfigured(): boolean {
    const env = getEnv();
    return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_PRO_MONTHLY);
  }

  mapPriceIdToTier(priceId?: string | null): EffectiveTier {
    const env = getEnv();
    if (!priceId) return "free";
    if (env.STRIPE_PRICE_API_LAB_MONTHLY && priceId === env.STRIPE_PRICE_API_LAB_MONTHLY) {
      return "api_lab";
    }
    if (env.STRIPE_PRICE_PRO_MONTHLY && priceId === env.STRIPE_PRICE_PRO_MONTHLY) {
      return "pro";
    }
    return "free";
  }

  async createCheckoutSession(params: {
    userId: string;
    email: string;
    plan: "pro" | "api_lab";
    customerId?: string | null;
    successUrl: string;
    cancelUrl: string;
  }): Promise<CheckoutSessionResult> {
    const stripe = getStripeClient();
    const env = getEnv();
    const priceId =
      params.plan === "api_lab"
        ? env.STRIPE_PRICE_API_LAB_MONTHLY
        : env.STRIPE_PRICE_PRO_MONTHLY;

    if (!stripe || !priceId) {
      return { url: null, configured: false };
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: params.customerId ?? undefined,
      customer_email: params.customerId ? undefined : params.email,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      allow_promotion_codes: true,
      metadata: {
        userId: params.userId,
        plan: params.plan,
      },
      subscription_data: {
        metadata: {
          userId: params.userId,
          plan: params.plan,
        },
      },
    });

    return { url: session.url, configured: true };
  }

  async createPortalSession(params: {
    customerId: string;
    returnUrl: string;
  }): Promise<CheckoutSessionResult> {
    const stripe = getStripeClient();
    if (!stripe) {
      return { url: null, configured: false };
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });
    return { url: session.url, configured: true };
  }
}

export const billingProvider: BillingProvider = new StripeBillingProvider();

export function verifyStripeWebhook(rawBody: string, signature: string): Stripe.Event {
  const env = getEnv();
  const stripe = getStripeClient();
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) {
    throw new Error("Stripe webhook is not configured");
  }
  return stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
}
