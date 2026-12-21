import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
  customType,
} from "drizzle-orm/pg-core";

// Custom pgvector type for Drizzle ORM
export const vector1536 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "vector(1536)";
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: string): number[] {
    return value
      .replace(/^\[|\]$/g, "")
      .split(",")
      .filter(Boolean)
      .map(Number);
  },
});

export const grantCategoryEnum = pgEnum("grant_category", [
  "research_grant",
  "fellowship",
  "travel_grant",
  "award",
  "scholarship",
  "startup_grant",
]);

export const grantStatusEnum = pgEnum("grant_status", [
  "draft",
  "active",
  "expiring_soon",
  "closed",
  "archived",
]);

export const deadlineTypeEnum = pgEnum("deadline_type", [
  "fixed",
  "rolling",
  "annual_cycle",
  "closed",
  "unknown",
]);

export const institutionTypeEnum = pgEnum("institution_type", [
  "government",
  "foundation",
  "university",
  "international_body",
  "industry",
  "nonprofit",
]);

export const sourceTypeEnum = pgEnum("source_type", [
  "html",
  "rss",
  "pdf",
  "api",
  "json_dump",
]);

export const fetchModeEnum = pgEnum("fetch_mode", ["http", "playwright"]);

export const reviewStatusEnum = pgEnum("review_status", [
  "pending",
  "approved",
  "rejected",
  "auto_published",
]);

export const savedGrantStatusEnum = pgEnum("saved_grant_status", [
  "saved",
  "applying",
  "submitted",
  "awarded",
  "declined",
]);

export const alertCadenceEnum = pgEnum("alert_cadence", ["daily", "weekly"]);

export const planTierEnum = pgEnum("plan_tier", ["free", "pro", "api_lab"]);

export const regions = pgTable("regions", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  currencyCode: text("currency_code").notNull().default("USD"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(100),
});

export const funders = pgTable("funders", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  shortName: text("short_name"),
  institutionType: institutionTypeEnum("institution_type").notNull().default("foundation"),
  countryCode: text("country_code").notNull().default("GLOBAL"),
  regionCode: text("region_code")
    .notNull()
    .references(() => regions.code),
  websiteUrl: text("website_url").notNull(),
  description: text("description"),
  verified: boolean("verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const grants = pgTable(
  "grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    descriptionMd: text("description_md").notNull(),
    eligibilityMd: text("eligibility_md"),
    funderId: uuid("funder_id")
      .notNull()
      .references(() => funders.id, { onDelete: "restrict" }),
    funderName: text("funder_name").notNull(),
    category: grantCategoryEnum("category").notNull(),
    careerStages: text("career_stages").array().notNull().default([]),
    disciplines: text("disciplines").array().notNull().default([]),
    eligibleRegions: text("eligible_regions").array().notNull().default([]),
    hostCountries: text("host_countries").array().notNull().default([]),
    applicantNationalities: text("applicant_nationalities").array().notNull().default([]),
    tags: text("tags").array().notNull().default([]),
    amountMin: numeric("amount_min", { precision: 14, scale: 2 }),
    amountMax: numeric("amount_max", { precision: 14, scale: 2 }),
    currencyCode: text("currency_code").notNull().default("USD"),
    amountUsdApprox: numeric("amount_usd_approx", { precision: 14, scale: 2 }),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    deadlineType: deadlineTypeEnum("deadline_type").notNull().default("fixed"),
    deadlineTimezone: text("deadline_timezone").notNull().default("UTC"),
    officialUrl: text("official_url").notNull(),
    applicationUrl: text("application_url"),
    status: grantStatusEnum("status").notNull().default("active"),
    license: text("license").notNull().default("public_official"),
    attributionUrl: text("attribution_url"),
    attributionNote: text("attribution_note"),
    contentSha256: text("content_sha256"),
    embedding: vector1536("embedding"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("grants_status_deadline_idx").on(t.status, t.deadlineAt),
    index("grants_category_idx").on(t.category),
    index("grants_funder_idx").on(t.funderId),
  ],
);

export const grantSources = pgTable("grant_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  funderId: uuid("funder_id").references(() => funders.id, { onDelete: "set null" }),
  sourceType: sourceTypeEnum("source_type").notNull().default("html"),
  regionCode: text("region_code")
    .notNull()
    .references(() => regions.code),
  fetchMode: fetchModeEnum("fetch_mode").notNull().default("http"),
  scheduleCron: text("schedule_cron").notNull().default("0 3 * * *"),
  enabled: boolean("enabled").notNull().default(true),
  etag: text("etag"),
  lastModified: text("last_modified"),
  contentSha256: text("content_sha256"),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
  healthStatus: text("health_status").notNull().default("healthy"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  lastError: text("last_error"),
  license: text("license").notNull().default("public_official"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const grantIngestRuns = pgTable("grant_ingest_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  sourceId: uuid("source_id").references(() => grantSources.id, { onDelete: "set null" }),
  regionCode: text("region_code"),
  status: text("status").notNull().default("running"),
  pagesFetched: integer("pages_fetched").notNull().default(0),
  pagesChanged: integer("pages_changed").notNull().default(0),
  candidatesCreated: integer("candidates_created").notNull().default(0),
  tokensUsed: integer("tokens_used").notNull().default(0),
  estimatedCostUsd: numeric("estimated_cost_usd", { precision: 10, scale: 4 }).default("0"),
  errorSummary: text("error_summary"),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const grantCandidates = pgTable(
  "grant_candidates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id").references(() => grantSources.id, { onDelete: "set null" }),
    ingestRunId: uuid("ingest_run_id").references(() => grantIngestRuns.id, { onDelete: "set null" }),
    origin: text("origin").notNull().default("scraper"),
    sourceUrl: text("source_url").notNull(),
    snapshotUri: text("snapshot_uri"),
    extractedJson: jsonb("extracted_json").notNull(),
    diffJson: jsonb("diff_json"),
    matchedGrantId: uuid("matched_grant_id").references(() => grants.id, { onDelete: "set null" }),
    confidenceScore: doublePrecision("confidence_score").notNull().default(0.5),
    reviewStatus: reviewStatusEnum("review_status").notNull().default("pending"),
    reviewNotes: text("review_notes"),
    submittedByEmail: text("submitted_by_email"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("grant_candidates_status_idx").on(t.reviewStatus, t.createdAt)],
);

// --- Better Auth core tables ---
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

// --- SaaS User Feature Tables ---
export const researcherProfiles = pgTable("researcher_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  careerStage: text("career_stage"),
  disciplines: text("disciplines").array().notNull().default([]),
  institutionName: text("institution_name"),
  institutionCountry: text("institution_country"),
  citizenshipCountry: text("citizenship_country"),
  researchSummary: text("research_summary"),
  embedding: vector1536("embedding"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const savedGrants = pgTable(
  "saved_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    grantId: uuid("grant_id")
      .notNull()
      .references(() => grants.id, { onDelete: "cascade" }),
    status: savedGrantStatusEnum("status").notNull().default("saved"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("saved_grants_user_grant_uidx").on(t.userId, t.grantId)],
);

export const savedSearches = pgTable("saved_searches", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  queryText: text("query_text").notNull().default(""),
  filtersJson: jsonb("filters_json").notNull().default({}),
  cadence: alertCadenceEnum("cadence").notNull().default("weekly"),
  enabled: boolean("enabled").notNull().default(true),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const alertDeliveries = pgTable(
  "alert_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    savedSearchId: uuid("saved_search_id").references(() => savedSearches.id, {
      onDelete: "cascade",
    }),
    grantId: uuid("grant_id").references(() => grants.id, { onDelete: "cascade" }),
    alertKey: text("alert_key").notNull(),
    channel: text("channel").notNull().default("email"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("alert_deliveries_key_uidx").on(t.userId, t.alertKey)],
);

export const subscriptions = pgTable("subscriptions", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  planTier: planTierEnum("plan_tier").notNull().default("free"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  stripePriceId: text("stripe_price_id"),
  status: text("status").notNull().default("active"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  planTier: planTierEnum("plan_tier").notNull().default("free"),
  scopes: text("scopes").array().notNull().default(["read"]),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const usageCounters = pgTable(
  "usage_counters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectKey: text("subject_key").notNull(),
    feature: text("feature").notNull(),
    windowKey: text("window_key").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("usage_counters_uidx").on(t.subjectKey, t.feature, t.windowKey)],
);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
