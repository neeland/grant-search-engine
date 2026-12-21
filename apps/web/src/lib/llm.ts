import { getEnv } from "./env";

export async function generateEmbedding(text: string): Promise<number[] | null> {
  const env = getEnv();
  if (!env.LLM_API_KEY || !text.trim()) {
    return null;
  }

  try {
    const res = await fetch(`${env.LLM_BASE_URL.replace(/\/$/, "")}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.EMBEDDING_MODEL,
        input: text.slice(0, 6000),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      console.warn(`[llm] Embedding API returned ${res.status}`);
      return null;
    }
    const json = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
    const vec = json.data?.[0]?.embedding;
    return Array.isArray(vec) && vec.length === 1536 ? vec : null;
  } catch (err) {
    console.warn("[llm] Embedding call failed, falling back to lexical search:", err);
    return null;
  }
}

export interface MatchExplanation {
  grantId: string;
  fitScore: number;
  reasons: string[];
  gaps: string[];
}

export async function scoreProfileAgainstGrant(
  profile: {
    careerStage?: string | null;
    disciplines: string[];
    country?: string | null;
    citizenship?: string | null;
    summary: string;
  },
  grant: {
    id: string;
    title: string;
    careerStages: string[];
    disciplines: string[];
    eligibleRegions: string[];
    applicantNationalities: string[];
    eligibilityMd?: string | null;
    summary: string;
  },
): Promise<MatchExplanation> {
  // Deterministic baseline scoring works offline & guarantees auditable fit factors
  let score = 40;
  const reasons: string[] = [];
  const gaps: string[] = [];

  if (profile.careerStage) {
    if (grant.careerStages.includes(profile.careerStage)) {
      score += 20;
      reasons.push(`Matches career stage: ${profile.careerStage.replace(/_/g, " ")}`);
    } else if (grant.careerStages.length > 0) {
      score -= 10;
      gaps.push(
        `Targeted at ${grant.careerStages.map((s) => s.replace(/_/g, " ")).join(", ")}`,
      );
    }
  }

  const disciplineHits = profile.disciplines.filter((d) => grant.disciplines.includes(d));
  if (disciplineHits.length > 0) {
    score += Math.min(25, disciplineHits.length * 12);
    reasons.push(`Discipline overlap: ${disciplineHits.join(", ").replace(/_/g, " ")}`);
  } else if (profile.disciplines.length > 0 && grant.disciplines.length > 0) {
    gaps.push("Limited direct discipline tag overlap — verify interdisciplinary scope");
  }

  const country = (profile.citizenship || profile.country || "").toUpperCase();
  if (country) {
    if (
      grant.applicantNationalities.includes("GLOBAL") ||
      grant.eligibleRegions.includes("GLOBAL") ||
      grant.applicantNationalities.includes(country) ||
      grant.eligibleRegions.includes(country)
    ) {
      score += 15;
      reasons.push(`Region/nationality appears eligible (${country})`);
    } else {
      score -= 15;
      gaps.push(
        `Eligible regions listed: ${grant.eligibleRegions.join(", ") || "check portal"}`,
      );
    }
  }

  // Keyword overlap from free-text research summary
  const summaryTokens = new Set(
    profile.summary
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4),
  );
  const haystack = `${grant.title} ${grant.summary} ${grant.eligibilityMd ?? ""}`.toLowerCase();
  let keywordHits = 0;
  for (const tok of summaryTokens) {
    if (haystack.includes(tok)) keywordHits += 1;
  }
  if (keywordHits > 0) {
    score += Math.min(15, keywordHits * 3);
    reasons.push(`${keywordHits} topical keyword match(es) with your research summary`);
  }

  return {
    grantId: grant.id,
    fitScore: Math.max(5, Math.min(99, score)),
    reasons: reasons.length > 0 ? reasons : ["Relevant active opportunity — review call text"],
    gaps,
  };
}
