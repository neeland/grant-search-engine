-- GrantAtlas Initial Schema (PostgreSQL 16 + pgvector + pg_trgm)
-- Idempotent migration safe to run both on Docker init and via `npm run db:migrate`.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Immutable helper for generated tsvector columns on TEXT[] fields
CREATE OR REPLACE FUNCTION immutable_array_to_string_space(arr TEXT[])
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT array_to_string(COALESCE(arr, '{}'::TEXT[]), ' ');
$$;

-- Enums
DO $$ BEGIN
  CREATE TYPE grant_category AS ENUM (
    'research_grant', 'fellowship', 'travel_grant', 'award', 'scholarship', 'startup_grant'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE grant_status AS ENUM (
    'draft', 'active', 'expiring_soon', 'closed', 'archived'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE deadline_type AS ENUM (
    'fixed', 'rolling', 'annual_cycle', 'closed', 'unknown'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE institution_type AS ENUM (
    'government', 'foundation', 'university', 'international_body', 'industry', 'nonprofit'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE source_type AS ENUM (
    'html', 'rss', 'pdf', 'api', 'json_dump'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE fetch_mode AS ENUM (
    'http', 'playwright'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE review_status AS ENUM (
    'pending', 'approved', 'rejected', 'auto_published'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE saved_grant_status AS ENUM (
    'saved', 'applying', 'submitted', 'awarded', 'declined'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE alert_cadence AS ENUM (
    'daily', 'weekly'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE plan_tier AS ENUM (
    'free', 'pro', 'api_lab'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Regions
CREATE TABLE IF NOT EXISTS regions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100
);

-- Funders
CREATE TABLE IF NOT EXISTS funders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT,
  institution_type institution_type NOT NULL DEFAULT 'foundation',
  country_code TEXT NOT NULL DEFAULT 'GLOBAL',
  region_code TEXT NOT NULL REFERENCES regions(code),
  website_url TEXT NOT NULL,
  description TEXT,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Grants
CREATE TABLE IF NOT EXISTS grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  description_md TEXT NOT NULL,
  eligibility_md TEXT,
  funder_id UUID NOT NULL REFERENCES funders(id) ON DELETE RESTRICT,
  funder_name TEXT NOT NULL,
  category grant_category NOT NULL,
  career_stages TEXT[] NOT NULL DEFAULT '{}',
  disciplines TEXT[] NOT NULL DEFAULT '{}',
  eligible_regions TEXT[] NOT NULL DEFAULT '{}',
  host_countries TEXT[] NOT NULL DEFAULT '{}',
  applicant_nationalities TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  amount_min NUMERIC(14, 2),
  amount_max NUMERIC(14, 2),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  amount_usd_approx NUMERIC(14, 2),
  deadline_at TIMESTAMPTZ,
  deadline_type deadline_type NOT NULL DEFAULT 'fixed',
  deadline_timezone TEXT NOT NULL DEFAULT 'UTC',
  official_url TEXT NOT NULL,
  application_url TEXT,
  status grant_status NOT NULL DEFAULT 'active',
  license TEXT NOT NULL DEFAULT 'public_official',
  attribution_url TEXT,
  attribution_note TEXT,
  content_sha256 TEXT,
  embedding vector(1536),
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(funder_name, '') || ' ' || immutable_array_to_string_space(tags)), 'B') ||
    setweight(to_tsvector('english', coalesce(summary, '') || ' ' || immutable_array_to_string_space(disciplines)), 'C') ||
    setweight(to_tsvector('english', coalesce(eligibility_md, '') || ' ' || coalesce(description_md, '')), 'D')
  ) STORED,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast faceted + hybrid search
CREATE INDEX IF NOT EXISTS grants_status_deadline_idx ON grants (status, deadline_at);
CREATE INDEX IF NOT EXISTS grants_category_idx ON grants (category);
CREATE INDEX IF NOT EXISTS grants_funder_idx ON grants (funder_id);
CREATE INDEX IF NOT EXISTS grants_search_vector_gin_idx ON grants USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS grants_title_trgm_idx ON grants USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS grants_disciplines_gin_idx ON grants USING GIN (disciplines);
CREATE INDEX IF NOT EXISTS grants_career_stages_gin_idx ON grants USING GIN (career_stages);
CREATE INDEX IF NOT EXISTS grants_eligible_regions_gin_idx ON grants USING GIN (eligible_regions);
CREATE INDEX IF NOT EXISTS grants_embedding_hnsw_idx ON grants USING hnsw (embedding vector_cosine_ops);

-- Ingestion & Curation
CREATE TABLE IF NOT EXISTS grant_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  funder_id UUID REFERENCES funders(id) ON DELETE SET NULL,
  source_type source_type NOT NULL DEFAULT 'html',
  region_code TEXT NOT NULL REFERENCES regions(code),
  fetch_mode fetch_mode NOT NULL DEFAULT 'http',
  schedule_cron TEXT NOT NULL DEFAULT '0 3 * * *',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  etag TEXT,
  last_modified TEXT,
  content_sha256 TEXT,
  last_fetched_at TIMESTAMPTZ,
  health_status TEXT NOT NULL DEFAULT 'healthy',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  license TEXT NOT NULL DEFAULT 'public_official',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS grant_ingest_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES grant_sources(id) ON DELETE SET NULL,
  region_code TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  pages_fetched INTEGER NOT NULL DEFAULT 0,
  pages_changed INTEGER NOT NULL DEFAULT 0,
  candidates_created INTEGER NOT NULL DEFAULT 0,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10, 4) DEFAULT 0,
  error_summary TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS grant_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES grant_sources(id) ON DELETE SET NULL,
  ingest_run_id UUID REFERENCES grant_ingest_runs(id) ON DELETE SET NULL,
  origin TEXT NOT NULL DEFAULT 'scraper',
  source_url TEXT NOT NULL,
  snapshot_uri TEXT,
  extracted_json JSONB NOT NULL,
  diff_json JSONB,
  matched_grant_id UUID REFERENCES grants(id) ON DELETE SET NULL,
  confidence_score DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  review_status review_status NOT NULL DEFAULT 'pending',
  review_notes TEXT,
  submitted_by_email TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS grant_candidates_status_idx ON grant_candidates (review_status, created_at);

-- Better Auth core tables
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at TIMESTAMPTZ,
  refresh_token_expires_at TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- SaaS User Feature Tables
CREATE TABLE IF NOT EXISTS researcher_profiles (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  career_stage TEXT,
  disciplines TEXT[] NOT NULL DEFAULT '{}',
  institution_name TEXT,
  institution_country TEXT,
  citizenship_country TEXT,
  research_summary TEXT,
  embedding vector(1536),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  grant_id UUID NOT NULL REFERENCES grants(id) ON DELETE CASCADE,
  status saved_grant_status NOT NULL DEFAULT 'saved',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS saved_grants_user_grant_uidx ON saved_grants (user_id, grant_id);

CREATE TABLE IF NOT EXISTS saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  query_text TEXT NOT NULL DEFAULT '',
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cadence alert_cadence NOT NULL DEFAULT 'weekly',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  saved_search_id UUID REFERENCES saved_searches(id) ON DELETE CASCADE,
  grant_id UUID REFERENCES grants(id) ON DELETE CASCADE,
  alert_key TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS alert_deliveries_key_uidx ON alert_deliveries (user_id, alert_key);

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  plan_tier plan_tier NOT NULL DEFAULT 'free',
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  stripe_price_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  plan_tier plan_tier NOT NULL DEFAULT 'free',
  scopes TEXT[] NOT NULL DEFAULT ARRAY['read']::TEXT[],
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_key TEXT NOT NULL,
  feature TEXT NOT NULL,
  window_key TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS usage_counters_uidx ON usage_counters (subject_key, feature, window_key);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
