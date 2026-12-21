import { z } from "zod";

export const searchParamsSchema = z.object({
  q: z.string().trim().max(300).optional().default(""),
  regions: z.array(z.string().trim().max(16)).optional().default([]),
  categories: z.array(z.string().trim().max(40)).optional().default([]),
  disciplines: z.array(z.string().trim().max(50)).optional().default([]),
  careerStages: z.array(z.string().trim().max(40)).optional().default([]),
  funderTypes: z.array(z.string().trim().max(40)).optional().default([]),
  deadlineWindow: z
    .enum(["any", "30d", "90d", "rolling"])
    .optional()
    .default("any"),
  sort: z
    .enum(["relevance", "deadline_asc", "amount_desc", "recent"])
    .optional()
    .default("relevance"),
  mode: z.enum(["keyword", "hybrid"]).optional().default("hybrid"),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export type SearchQueryInput = z.infer<typeof searchParamsSchema>;

export interface GrantSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  funderId: string;
  funderName: string;
  funderSlug?: string;
  institutionType?: string;
  category: string;
  careerStages: string[];
  disciplines: string[];
  eligibleRegions: string[];
  hostCountries: string[];
  applicantNationalities: string[];
  amountMin: string | null;
  amountMax: string | null;
  currencyCode: string;
  amountUsdApprox: string | null;
  deadlineAt: string | null;
  deadlineType: string;
  deadlineTimezone: string;
  officialUrl: string;
  applicationUrl: string | null;
  status: string;
  license: string;
  attributionUrl: string | null;
  verifiedAt: string | null;
  score?: number;
}

export interface SearchResponse {
  items: GrantSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  modeUsed: "keyword" | "hybrid" | "browse" | "trigram";
}

export interface FacetBucket {
  value: string;
  count: number;
}

export interface FacetsResponse {
  regions: FacetBucket[];
  categories: FacetBucket[];
  disciplines: FacetBucket[];
  careerStages: FacetBucket[];
  funderTypes: FacetBucket[];
  totalActiveGrants: number;
}

export interface SearchBackend {
  searchGrants(
    input: SearchQueryInput,
    options?: { queryEmbedding?: number[] | null },
  ): Promise<SearchResponse>;
  getFacets(): Promise<FacetsResponse>;
}

export function parseCsvParam(val: string | string[] | null | undefined): string[] {
  if (!val) return [];
  const raw = Array.isArray(val) ? val : [val];
  return raw
    .flatMap((entry) => entry.split(","))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseSearchQueryFromUrl(sp: URLSearchParams): SearchQueryInput {
  return searchParamsSchema.parse({
    q: sp.get("q") ?? "",
    regions: parseCsvParam(sp.getAll("region")),
    categories: parseCsvParam(sp.getAll("category")),
    disciplines: parseCsvParam(sp.getAll("discipline")),
    careerStages: parseCsvParam(sp.getAll("career")),
    funderTypes: parseCsvParam(sp.getAll("funderType")),
    deadlineWindow: sp.get("deadline") ?? "any",
    sort: sp.get("sort") ?? "relevance",
    mode: sp.get("mode") ?? "hybrid",
    page: sp.get("page") ?? 1,
    limit: sp.get("limit") ?? 20,
  });
}
