/**
 * Minimal Streamable HTTP MCP smoke-test script (JSON-RPC over POST /api/mcp).
 * Usage: APP_URL=http://localhost:3000 node data/scripts/test_mcp.mjs
 */
const url = `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/mcp`;

async function rpc(method, params, id) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  console.log(`[MCP] ${method} -> HTTP ${res.status}`);
  console.log(await res.text());
}

async function main() {
  await rpc("tools/list", {}, 1);
  await rpc("tools/call", { name: "list_facets", arguments: {} }, 2);
  await rpc(
    "tools/call",
    { name: "search_grants", arguments: { query: "fellowship", limit: 3 } },
    3,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
