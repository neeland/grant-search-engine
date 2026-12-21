import type { GrantSummary } from "./search/types";
import { getEnv } from "./env";

export function buildGrantJsonLd(grant: GrantSummary & { descriptionMd?: string }) {
  const baseUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "MonetaryGrant",
    name: grant.title,
    description: grant.summary,
    url: `${baseUrl}/grants/${grant.slug}`,
    sameAs: grant.officialUrl,
    funder: {
      "@type": "Organization",
      name: grant.funderName,
    },
    ...(grant.amountMax
      ? {
          amount: {
            "@type": "MonetaryAmount",
            currency: grant.currencyCode,
            maxValue: Number(grant.amountMax),
            ...(grant.amountMin ? { minValue: Number(grant.amountMin) } : {}),
          },
        }
      : {}),
    ...(grant.deadlineAt ? { validThrough: grant.deadlineAt } : {}),
  };
}
