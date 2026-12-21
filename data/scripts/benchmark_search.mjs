/**
 * Quick P50/P95 latency benchmark for /api/v1/grants search endpoints.
 * Usage: APP_URL=http://localhost:3000 node data/scripts/benchmark_search.mjs
 */
const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const queries = [
  "/api/v1/grants?q=climate+postdoc",
  "/api/v1/grants?q=ANRF&region=IN",
  "/api/v1/grants?category=fellowship&sort=deadline_asc",
  "/api/v1/grants?deadline=rolling",
  "/api/v1/facets",
];

async function run() {
  const samples = [];
  for (let round = 0; round < 10; round += 1) {
    for (const path of queries) {
      const start = performance.now();
      const res = await fetch(`${base}${path}`);
      if (!res.ok) {
        throw new Error(`${path} returned ${res.status}`);
      }
      await res.arrayBuffer();
      samples.push(performance.now() - start);
    }
  }
  samples.sort((a, b) => a - b);
  const p50 = samples[Math.floor(samples.length * 0.5)];
  const p95 = samples[Math.floor(samples.length * 0.95)];
  console.log(
    `Benchmark completed (${samples.length} requests): P50=${p50.toFixed(1)}ms P95=${p95.toFixed(1)}ms`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
