import { PostgresHybridSearchBackend } from "./postgres";
import type { SearchBackend } from "./types";

let backend: SearchBackend | null = null;

/**
 * Swap search implementation here (e.g., Typesense / Meilisearch) at Stage 3
 * without changing any REST API, MCP, or UI code.
 */
export function getSearchBackend(): SearchBackend {
  if (!backend) {
    backend = new PostgresHybridSearchBackend();
  }
  return backend;
}

export * from "./types";
export * from "./rrf";
