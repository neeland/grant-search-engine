# Fly.io + Neon Postgres (Lean Stage 1 Alternative)

If you want to launch Stage 1 at ~$10–$30/mo before moving to full GCP Cloud Run + Cloud SQL:

1. Create a **Neon Postgres** project (enable `vector` and `pg_trgm` extensions; use the **pooled** connection string).
2. Create a **Upstash Redis** database (free tier supports sliding-window rate limits).
3. Launch on Fly.io from the repo root:

```bash
fly launch --config infra/fly/fly.toml --no-deploy
fly secrets set \
  DATABASE_URL="postgresql://...neon.tech/grants?sslmode=require" \
  REDIS_URL="rediss://..." \
  BETTER_AUTH_SECRET="$(openssl rand -base64 32)" \
  BETTER_AUTH_URL="https://grantatlas-web.fly.dev" \
  NEXT_PUBLIC_APP_URL="https://grantatlas-web.fly.dev" \
  RESEND_API_KEY="re_..." \
  ADMIN_EMAILS="admin@example.org"
fly deploy --config infra/fly/fly.toml
```

4. Run scheduled Python worker jobs (`ingest`, `alerts`, `build-dump`) via GitHub Actions cron or Fly Scheduled Machines using `services/worker/Dockerfile`.
