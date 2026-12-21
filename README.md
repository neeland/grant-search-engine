# GrantAtlas — Multi-Region Research Grants Search Engine

A full-stack, scalable, freemium SaaS search engine for research grants, fellowships, travel grants, scholarships, and awards — inspired by [indiagrants.org](https://indiagrants.org).

## Architecture

- **`apps/web`** — Next.js App Router (TypeScript, Tailwind CSS v4, Drizzle ORM, Better Auth, Stripe, Resend/SMTP, Redis sliding-window rate limiter).
  - Public faceted + hybrid search UI (`/`, `/grants`, `/grants/[slug]`, `/funders`, `/submit`, `/data`, `/pricing`)
  - Versioned REST API (`/api/v1/grants`, `/facets`, `/funders`, `/dumps/latest`, `/submissions`, `/match`, `/saved`, `/alerts`, `/keys`, `/billing/*`)
  - Streamable HTTP **MCP Server** (`/api/mcp`) exposing `search_grants`, `get_grant`, `list_facets`, and `match_profile`
  - Researcher dashboard (`/dashboard`) & role-gated editorial moderation queue (`/admin/review`)
- **`services/worker`** — Python 3.12 scheduled CLI worker (Cloud Run Jobs / Docker Compose).
  - SSRF-guarded, `robots.txt`-compliant, rate-limited HTTP/RSS/PDF fetcher
  - `ETag` / `Last-Modified` + `SHA-256` change detection (LLM extraction only runs when content changes)
  - OpenAI-compatible structured JSON extractor + Pydantic validation + heuristic offline fallback
  - Canonical URL + fuzzy title deduplication into `grant_candidates` moderation queue
  - Idempotent saved-search email digest sender & open-license ZIP dump builder
- **Database** — PostgreSQL 16 with `pgvector` (HNSW cosine similarity), `tsvector` weighted full-text search (GIN), and `pg_trgm` typo-tolerant fallback, combined via **Reciprocal Rank Fusion (RRF)** behind a swappable `SearchBackend` interface.
- **Infrastructure** — `infra/docker-compose.yml` (local stack), `infra/terraform/` (GCP Cloud Run + Cloud SQL + Cloud Scheduler + GCS + Secret Manager), `infra/fly/fly.toml` (lean Fly.io + Neon alternative), and `.github/workflows/` (CI/CD).

## Local Development

```bash
cp .env.example .env
# 1. Start PostgreSQL (pgvector), Redis, and Mailpit
npm run stack:up

# 2. Install web deps, apply migrations, and seed starter multi-region grants
npm --prefix apps/web install
DATABASE_URL="postgresql://grants:grants_dev_password@localhost:5432/grants" npm run db:migrate
DATABASE_URL="postgresql://grants:grants_dev_password@localhost:5432/grants" npm run db:seed

# 3. Start Next.js web/API/MCP server
npm run dev
```

- Web UI: `http://localhost:3000`
- MCP endpoint: `http://localhost:3000/api/mcp`
- Mailpit inbox (local email alerts): `http://localhost:8025`

### Running the Python Worker

```bash
cd services/worker
uv run --extra dev pytest
uv run grantatlas-worker health
uv run grantatlas-worker ingest --region IN
uv run grantatlas-worker alerts
uv run grantatlas-worker build-dump
```

## Optional CC BY-SA 4.0 Import (`indiagrants.org`)

Imported records retain `license = 'CC-BY-SA-4.0'` and `attribution_url = 'https://indiagrants.org'`, keeping ShareAlike obligations transparent and cleanly separated in open exports:

```bash
DATABASE_URL="..." npm --prefix apps/web run import:indiagrants -- --file /path/to/grants.json --i-acknowledge-cc-by-sa-4
```

## Deployment & Scaling Summary

| Stage | Scale | Stack | Est. Cost |
| --- | --- | --- | --- |
| 0. Local | Dev / QA | Docker Compose (`postgres:16-pgvector`, `redis`, `mailpit`) | $0 |
| 1. Launch | 0–10K MAU | Cloud Run (`min=0, max=5`) + Run Jobs + Cloud SQL `db-f1-micro` (or Fly.io + Neon) | ~$15–$55/mo |
| 2. Growth | 10K–100K MAU | Cloud Run (`min=1, max=20`) + Cloud SQL 2 vCPU/8 GB + PgBouncer + read replica | ~$180–$450/mo |
| 3. Scale | 100K+ MAU | Multi-region Cloud Run + Global LB/WAF + SQL HA + dedicated Typesense/Meilisearch | ~$900–$2,500+/mo |

### Deploying via Terraform (GCP Cloud Run)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# edit project_id, region, domain, image tags
terraform init
terraform plan
terraform apply
```

Populate Secret Manager values out-of-band before shifting traffic: `database-url`, `redis-url`, `better-auth-secret`, `stripe-secret-key`, `stripe-webhook-secret`, `resend-api-key`, and `llm-api-key`.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
cd services/worker && uv run --extra dev pytest && uv run --extra dev ruff check src tests
terraform -chdir=infra/terraform fmt -check -recursive && terraform -chdir=infra/terraform validate
```
