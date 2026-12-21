import { getPool } from "@/db";
import type {
  FacetBucket,
  FacetsResponse,
  GrantSummary,
  SearchBackend,
  SearchQueryInput,
  SearchResponse,
} from "./types";

interface DbGrantRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  funder_id: string;
  funder_name: string;
  funder_slug?: string;
  institution_type?: string;
  category: string;
  career_stages: string[];
  disciplines: string[];
  eligible_regions: string[];
  host_countries: string[];
  applicant_nationalities: string[];
  amount_min: string | null;
  amount_max: string | null;
  currency_code: string;
  amount_usd_approx: string | null;
  deadline_at: Date | string | null;
  deadline_type: string;
  deadline_timezone: string;
  official_url: string;
  application_url: string | null;
  status: string;
  license: string;
  attribution_url: string | null;
  verified_at: Date | string | null;
  rrf_score?: number | string;
}

function mapRow(row: DbGrantRow): GrantSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    funderId: row.funder_id,
    funderName: row.funder_name,
    funderSlug: row.funder_slug,
    institutionType: row.institution_type,
    category: row.category,
    careerStages: row.career_stages ?? [],
    disciplines: row.disciplines ?? [],
    eligibleRegions: row.eligible_regions ?? [],
    hostCountries: row.host_countries ?? [],
    applicantNationalities: row.applicant_nationalities ?? [],
    amountMin: row.amount_min,
    amountMax: row.amount_max,
    currencyCode: row.currency_code,
    amountUsdApprox: row.amount_usd_approx,
    deadlineAt: row.deadline_at ? new Date(row.deadline_at).toISOString() : null,
    deadlineType: row.deadline_type,
    deadlineTimezone: row.deadline_timezone,
    officialUrl: row.official_url,
    applicationUrl: row.application_url,
    status: row.status,
    license: row.license,
    attributionUrl: row.attribution_url,
    verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
    score: row.rrf_score != null ? Number(row.rrf_score) : undefined,
  };
}

function buildFilterClauses(input: SearchQueryInput, params: unknown[]): string[] {
  const clauses: string[] = [`g.status IN ('active', 'expiring_soon')`];

  if (input.regions.length > 0) {
    params.push(input.regions);
    clauses.push(`g.eligible_regions && $${params.length}::text[]`);
  }
  if (input.categories.length > 0) {
    params.push(input.categories);
    clauses.push(`g.category::text = ANY($${params.length}::text[])`);
  }
  if (input.disciplines.length > 0) {
    params.push(input.disciplines);
    clauses.push(`g.disciplines && $${params.length}::text[]`);
  }
  if (input.careerStages.length > 0) {
    params.push(input.careerStages);
    clauses.push(`g.career_stages && $${params.length}::text[]`);
  }
  if (input.funderTypes.length > 0) {
    params.push(input.funderTypes);
    clauses.push(`f.institution_type::text = ANY($${params.length}::text[])`);
  }

  if (input.deadlineWindow === "rolling") {
    clauses.push(`g.deadline_type = 'rolling'`);
  } else if (input.deadlineWindow === "30d") {
    clauses.push(
      `g.deadline_at IS NOT NULL AND g.deadline_at >= NOW() AND g.deadline_at <= NOW() + INTERVAL '30 days'`,
    );
  } else if (input.deadlineWindow === "90d") {
    clauses.push(
      `g.deadline_at IS NOT NULL AND g.deadline_at >= NOW() AND g.deadline_at <= NOW() + INTERVAL '90 days'`,
    );
  }

  return clauses;
}

function sortOrderSql(sort: SearchQueryInput["sort"], hasScore: boolean): string {
  switch (sort) {
    case "deadline_asc":
      return `g.deadline_at ASC NULLS LAST, g.title ASC`;
    case "amount_desc":
      return `g.amount_usd_approx DESC NULLS LAST, g.deadline_at ASC NULLS LAST`;
    case "recent":
      return `g.updated_at DESC, g.title ASC`;
    case "relevance":
    default:
      return hasScore
        ? `rrf_score DESC, g.deadline_at ASC NULLS LAST`
        : `CASE WHEN g.status = 'expiring_soon' THEN 0 ELSE 1 END ASC, g.deadline_at ASC NULLS LAST, g.updated_at DESC`;
  }
}

export class PostgresHybridSearchBackend implements SearchBackend {
  async searchGrants(
    input: SearchQueryInput,
    options?: { queryEmbedding?: number[] | null },
  ): Promise<SearchResponse> {
    const pool = getPool();
    const offset = (input.page - 1) * input.limit;
    const query = input.q.trim();
    const hasEmbedding =
      input.mode === "hybrid" &&
      Array.isArray(options?.queryEmbedding) &&
      options.queryEmbedding.length === 1536;

    // 1. Empty query -> faceted browse
    if (!query) {
      const params: unknown[] = [];
      const where = buildFilterClauses(input, params).join(" AND ");
      const countRes = await pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM grants g JOIN funders f ON f.id = g.funder_id WHERE ${where}`,
        params,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);

      params.push(input.limit, offset);
      const rowsRes = await pool.query<DbGrantRow>(
        `
        SELECT g.*, f.slug AS funder_slug, f.institution_type
        FROM grants g
        JOIN funders f ON f.id = g.funder_id
        WHERE ${where}
        ORDER BY ${sortOrderSql(input.sort, false)}
        LIMIT $${params.length - 1} OFFSET $${params.length}
        `,
        params,
      );

      return {
        items: rowsRes.rows.map(mapRow),
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.max(1, Math.ceil(total / input.limit)),
        modeUsed: "browse",
      };
    }

    // 2. Hybrid RRF (tsvector + pgvector) OR full-text keyword search
    if (hasEmbedding) {
      const vecLiteral = `[${options!.queryEmbedding!.join(",")}]`;
      const params: unknown[] = [query, vecLiteral];
      const where = buildFilterClauses(input, params).join(" AND ");
      const countRes = await pool.query<{ total: string }>(
        `
        WITH kw AS (
          SELECT id FROM grants
          WHERE status IN ('active', 'expiring_soon')
            AND search_vector @@ websearch_to_tsquery('english', $1)
          LIMIT 150
        ),
        vec AS (
          SELECT id FROM grants
          WHERE status IN ('active', 'expiring_soon')
            AND embedding IS NOT NULL
          ORDER BY embedding <=> $2::vector
          LIMIT 150
        )
        SELECT COUNT(*)::text AS total
        FROM grants g
        JOIN funders f ON f.id = g.funder_id
        LEFT JOIN kw ON kw.id = g.id
        LEFT JOIN vec ON vec.id = g.id
        WHERE (kw.id IS NOT NULL OR vec.id IS NOT NULL) AND ${where}
        `,
        params,
      );
      const total = Number(countRes.rows[0]?.total ?? 0);
      params.push(input.limit, offset);
      const rowsRes = await pool.query<DbGrantRow>(
        `
        WITH kw AS (
          SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(search_vector, websearch_to_tsquery('english', $1)) DESC) AS r
          FROM grants
          WHERE status IN ('active', 'expiring_soon')
            AND search_vector @@ websearch_to_tsquery('english', $1)
          LIMIT 150
        ),
        vec AS (
          SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $2::vector) AS r
          FROM grants
          WHERE status IN ('active', 'expiring_soon')
            AND embedding IS NOT NULL
          ORDER BY embedding <=> $2::vector
          LIMIT 150
        )
        SELECT g.*, f.slug AS funder_slug, f.institution_type,
               COALESCE(1.0 / (60.0 + kw.r), 0.0) + COALESCE(1.0 / (60.0 + vec.r), 0.0) AS rrf_score
        FROM grants g
        JOIN funders f ON f.id = g.funder_id
        LEFT JOIN kw ON kw.id = g.id
        LEFT JOIN vec ON vec.id = g.id
        WHERE (kw.id IS NOT NULL OR vec.id IS NOT NULL) AND ${where}
        ORDER BY ${sortOrderSql(input.sort, true)}
        LIMIT $${params.length - 1} OFFSET $${params.length}
        `,
        params,
      );

      return {
        items: rowsRes.rows.map(mapRow),
        total,
        page: input.page,
        limit: input.limit,
        totalPages: Math.max(1, Math.ceil(total / input.limit)),
        modeUsed: "hybrid",
      };
    }

    // 3. Weighted FTS keyword query with trigram fallback on 0 hits
    const kwParams: unknown[] = [query];
    const kwWhere = buildFilterClauses(input, kwParams).join(" AND ");
    const kwCountRes = await pool.query<{ total: string }>(
      `
      SELECT COUNT(*)::text AS total
      FROM grants g
      JOIN funders f ON f.id = g.funder_id
      WHERE g.search_vector @@ websearch_to_tsquery('english', $1) AND ${kwWhere}
      `,
      kwParams,
    );
    const kwTotal = Number(kwCountRes.rows[0]?.total ?? 0);

    if (kwTotal > 0) {
      kwParams.push(input.limit, offset);
      const rowsRes = await pool.query<DbGrantRow>(
        `
        SELECT g.*, f.slug AS funder_slug, f.institution_type,
               ts_rank_cd(g.search_vector, websearch_to_tsquery('english', $1)) AS rrf_score
        FROM grants g
        JOIN funders f ON f.id = g.funder_id
        WHERE g.search_vector @@ websearch_to_tsquery('english', $1) AND ${kwWhere}
        ORDER BY ${sortOrderSql(input.sort, true)}
        LIMIT $${kwParams.length - 1} OFFSET $${kwParams.length}
        `,
        kwParams,
      );
      return {
        items: rowsRes.rows.map(mapRow),
        total: kwTotal,
        page: input.page,
        limit: input.limit,
        totalPages: Math.max(1, Math.ceil(kwTotal / input.limit)),
        modeUsed: "keyword",
      };
    }

    // 4. Trigram typo-tolerant fallback
    const trgmParams: unknown[] = [query];
    const trgmWhere = buildFilterClauses(input, trgmParams).join(" AND ");
    trgmParams.push(input.limit, offset);
    const trgmRes = await pool.query<DbGrantRow>(
      `
      SELECT g.*, f.slug AS funder_slug, f.institution_type,
             GREATEST(similarity(g.title, $1), similarity(g.funder_name, $1)) AS rrf_score
      FROM grants g
      JOIN funders f ON f.id = g.funder_id
      WHERE (g.title % $1 OR g.funder_name % $1 OR g.title ILIKE '%' || $1 || '%' OR g.summary ILIKE '%' || $1 || '%')
        AND ${trgmWhere}
      ORDER BY rrf_score DESC, g.deadline_at ASC NULLS LAST
      LIMIT $${trgmParams.length - 1} OFFSET $${trgmParams.length}
      `,
      trgmParams,
    );

    return {
      items: trgmRes.rows.map(mapRow),
      total: trgmRes.rows.length,
      page: input.page,
      limit: input.limit,
      totalPages: 1,
      modeUsed: "trigram",
    };
  }

  async getFacets(): Promise<FacetsResponse> {
    const pool = getPool();
    const [totalRes, regRes, catRes, discRes, stageRes, funderTypeRes] =
      await Promise.all([
        pool.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM grants WHERE status IN ('active', 'expiring_soon')`,
        ),
        pool.query<{ value: string; count: string }>(`
          SELECT u AS value, COUNT(*)::text AS count
          FROM grants, unnest(eligible_regions) AS u
          WHERE status IN ('active', 'expiring_soon')
          GROUP BY u ORDER BY COUNT(*) DESC, u ASC
        `),
        pool.query<{ value: string; count: string }>(`
          SELECT category::text AS value, COUNT(*)::text AS count
          FROM grants
          WHERE status IN ('active', 'expiring_soon')
          GROUP BY category ORDER BY COUNT(*) DESC, category ASC
        `),
        pool.query<{ value: string; count: string }>(`
          SELECT u AS value, COUNT(*)::text AS count
          FROM grants, unnest(disciplines) AS u
          WHERE status IN ('active', 'expiring_soon')
          GROUP BY u ORDER BY COUNT(*) DESC, u ASC
        `),
        pool.query<{ value: string; count: string }>(`
          SELECT u AS value, COUNT(*)::text AS count
          FROM grants, unnest(career_stages) AS u
          WHERE status IN ('active', 'expiring_soon')
          GROUP BY u ORDER BY COUNT(*) DESC, u ASC
        `),
        pool.query<{ value: string; count: string }>(`
          SELECT f.institution_type::text AS value, COUNT(*)::text AS count
          FROM grants g JOIN funders f ON f.id = g.funder_id
          WHERE g.status IN ('active', 'expiring_soon')
          GROUP BY f.institution_type ORDER BY COUNT(*) DESC
        `),
      ]);

    const toBuckets = (rows: Array<{ value: string; count: string }>): FacetBucket[] =>
      rows.map((r) => ({ value: r.value, count: Number(r.count) }));

    return {
      totalActiveGrants: Number(totalRes.rows[0]?.count ?? 0),
      regions: toBuckets(regRes.rows),
      categories: toBuckets(catRes.rows),
      disciplines: toBuckets(discRes.rows),
      careerStages: toBuckets(stageRes.rows),
      funderTypes: toBuckets(funderTypeRes.rows),
    };
  }
}
