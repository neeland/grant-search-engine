import { createMcpHandler } from "mcp-handler";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { grants } from "@/db/schema";
import { getSearchBackend } from "@/lib/search";
import { generateEmbedding, scoreProfileAgainstGrant } from "@/lib/llm";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handler = createMcpHandler((server) => {
  server.registerTool(
    "search_grants",
    {
      description:
        "Search active research grants, fellowships, travel grants, scholarships, and awards across regions using hybrid keyword + semantic search.",
      inputSchema: z.object({
        query: z.string().optional().default(""),
        regions: z.array(z.string()).optional().default([]),
        categories: z.array(z.string()).optional().default([]),
        disciplines: z.array(z.string()).optional().default([]),
        careerStages: z.array(z.string()).optional().default([]),
        deadlineWindow: z
          .enum(["any", "30d", "90d", "rolling"])
          .optional()
          .default("any"),
        limit: z.number().int().min(1).max(25).optional().default(10),
      }),
    },
    async ({
      query,
      regions,
      categories,
      disciplines,
      careerStages,
      deadlineWindow,
      limit,
    }) => {
      const emb = query ? await generateEmbedding(query) : null;
      const results = await getSearchBackend().searchGrants(
        {
          q: query,
          regions,
          categories,
          disciplines,
          careerStages,
          funderTypes: [],
          deadlineWindow,
          sort: "relevance",
          mode: "hybrid",
          page: 1,
          limit,
        },
        { queryEmbedding: emb },
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(results, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_grant",
    {
      description:
        "Fetch full structured details, eligibility rules, funding amount, deadline, license attribution, and official portal URL for a specific grant slug.",
      inputSchema: z.object({
        slug: z.string().min(1),
      }),
    },
    async ({ slug }) => {
      const db = getDb();
      const [grant] = await db
        .select()
        .from(grants)
        .where(eq(grants.slug, slug))
        .limit(1);

      if (!grant) {
        return {
          isError: true,
          content: [{ type: "text", text: `Grant not found for slug: ${slug}` }],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                slug: grant.slug,
                title: grant.title,
                funderName: grant.funderName,
                category: grant.category,
                summary: grant.summary,
                descriptionMd: grant.descriptionMd,
                eligibilityMd: grant.eligibilityMd,
                careerStages: grant.careerStages,
                disciplines: grant.disciplines,
                eligibleRegions: grant.eligibleRegions,
                applicantNationalities: grant.applicantNationalities,
                amountMin: grant.amountMin,
                amountMax: grant.amountMax,
                currencyCode: grant.currencyCode,
                deadlineAt: grant.deadlineAt?.toISOString() ?? null,
                deadlineType: grant.deadlineType,
                officialUrl: grant.officialUrl,
                applicationUrl: grant.applicationUrl,
                license: grant.license,
                attributionUrl: grant.attributionUrl,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "list_facets",
    {
      description:
        "List available filter values (regions, categories, disciplines, career stages, funder types) with counts of active opportunities.",
      inputSchema: z.object({}),
    },
    async () => {
      const facets = await getSearchBackend().getFacets();
      return {
        content: [{ type: "text", text: JSON.stringify(facets, null, 2) }],
      };
    },
  );

  server.registerTool(
    "match_profile",
    {
      description:
        "Match a researcher's career stage, disciplines, country/citizenship, and research focus against active grants and return ranked fit explanations.",
      inputSchema: z.object({
        careerStage: z.string().optional(),
        disciplines: z.array(z.string()).default([]),
        country: z.string().optional(),
        citizenship: z.string().optional(),
        summary: z.string().min(5),
        limit: z.number().int().min(1).max(15).optional().default(5),
      }),
    },
    async (profile) => {
      const db = getDb();
      const activeGrants = await db
        .select()
        .from(grants)
        .where(inArray(grants.status, ["active", "expiring_soon"]))
        .limit(150);

      const matches = await Promise.all(
        activeGrants.map(async (g) => {
          const fit = await scoreProfileAgainstGrant(profile, {
            id: g.id,
            title: g.title,
            careerStages: g.careerStages,
            disciplines: g.disciplines,
            eligibleRegions: g.eligibleRegions,
            applicantNationalities: g.applicantNationalities,
            eligibilityMd: g.eligibilityMd,
            summary: g.summary,
          });
          return {
            slug: g.slug,
            title: g.title,
            funderName: g.funderName,
            officialUrl: g.officialUrl,
            deadlineAt: g.deadlineAt?.toISOString() ?? null,
            ...fit,
          };
        }),
      );

      matches.sort((a, b) => b.fitScore - a.fitScore);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(matches.slice(0, profile.limit), null, 2),
          },
        ],
      };
    },
  );
});

export const GET = handler;
export const POST = handler;
export const OPTIONS = handler;
