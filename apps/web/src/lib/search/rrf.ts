/**
 * Reciprocal Rank Fusion (RRF) combiner used to merge PostgreSQL full-text
 * rankings (`tsvector`) with `pgvector` cosine similarity rankings cleanly.
 */
export function computeRrfScores(
  keywordRankedIds: string[],
  vectorRankedIds: string[],
  k = 60,
): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();

  keywordRankedIds.forEach((id, idx) => {
    const rank = idx + 1;
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank));
  });

  vectorRankedIds.forEach((id, idx) => {
    const rank = idx + 1;
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank));
  });

  return Array.from(scores.entries())
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
}
