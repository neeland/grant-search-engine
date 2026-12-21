export type EffectiveTier = "anonymous" | "free" | "pro" | "api_lab";

export interface TierEntitlements {
  tier: EffectiveTier;
  requestsPerMinute: number;
  semanticSearchesPerDay: number | null; // null = unlimited
  maxSavedGrants: number | null;
  maxSavedSearches: number | null;
  aiMatchesPerMonth: number | null;
  allowApiKeys: boolean;
  allowDailyAlerts: boolean;
  allowLiveCalendarFeed: boolean;
  allowDailyDump: boolean;
}

export const TIER_ENTITLEMENTS: Record<EffectiveTier, TierEntitlements> = {
  anonymous: {
    tier: "anonymous",
    requestsPerMinute: 30,
    semanticSearchesPerDay: 20,
    maxSavedGrants: 0,
    maxSavedSearches: 0,
    aiMatchesPerMonth: 0,
    allowApiKeys: false,
    allowDailyAlerts: false,
    allowLiveCalendarFeed: false,
    allowDailyDump: false,
  },
  free: {
    tier: "free",
    requestsPerMinute: 60,
    semanticSearchesPerDay: 50,
    maxSavedGrants: 25,
    maxSavedSearches: 1,
    aiMatchesPerMonth: 3,
    allowApiKeys: false,
    allowDailyAlerts: false,
    allowLiveCalendarFeed: false,
    allowDailyDump: false,
  },
  pro: {
    tier: "pro",
    requestsPerMinute: 120,
    semanticSearchesPerDay: null,
    maxSavedGrants: null,
    maxSavedSearches: 20,
    aiMatchesPerMonth: null,
    allowApiKeys: false,
    allowDailyAlerts: true,
    allowLiveCalendarFeed: true,
    allowDailyDump: true,
  },
  api_lab: {
    tier: "api_lab",
    requestsPerMinute: 600,
    semanticSearchesPerDay: null,
    maxSavedGrants: null,
    maxSavedSearches: 50,
    aiMatchesPerMonth: null,
    allowApiKeys: true,
    allowDailyAlerts: true,
    allowLiveCalendarFeed: true,
    allowDailyDump: true,
  },
};

export function getEntitlements(tier: EffectiveTier): TierEntitlements {
  return TIER_ENTITLEMENTS[tier];
}

export function canSaveAnotherGrant(tier: EffectiveTier, currentCount: number): boolean {
  const max = getEntitlements(tier).maxSavedGrants;
  if (max === null) return true;
  return currentCount < max;
}

export function canCreateAnotherAlert(
  tier: EffectiveTier,
  currentCount: number,
  cadence: "daily" | "weekly",
): { allowed: boolean; reason?: string } {
  const ent = getEntitlements(tier);
  if (cadence === "daily" && !ent.allowDailyAlerts) {
    return {
      allowed: false,
      reason: "Daily alerts require the Pro Researcher or API / Lab plan.",
    };
  }
  if (ent.maxSavedSearches !== null && currentCount >= ent.maxSavedSearches) {
    return {
      allowed: false,
      reason: `Your ${tier} plan supports up to ${ent.maxSavedSearches} saved alert(s). Upgrade for more.`,
    };
  }
  return { allowed: true };
}

export function hasQuotaRemaining(limit: number | null, used: number): boolean {
  if (limit === null) return true;
  return used < limit;
}
