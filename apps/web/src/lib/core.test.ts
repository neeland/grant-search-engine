import { describe, expect, it } from "vitest";
import { computeRrfScores, parseSearchQueryFromUrl } from "./search";
import {
  canCreateAnotherAlert,
  canSaveAnotherGrant,
  hasQuotaRemaining,
} from "./entitlements";
import { formatCurrencyAmount, formatDeadline, isSafeHttpUrl, renderSafeMarkdown, slugify } from "./format";
import { buildGrantIcs } from "./ics";
import { checkMemoryRateLimit } from "./rate-limit";
import { scoreProfileAgainstGrant } from "./llm";

describe("hybrid search RRF combiner", () => {
  it("boosts items appearing in both keyword and vector result lists", () => {
    const scores = computeRrfScores(["a", "b", "c"], ["c", "d", "a"]);
    expect(scores[0]?.id).toBe("a");
    expect(scores[1]?.id).toBe("c");
    expect(scores.length).toBe(4);
  });

  it("parses repeated and comma-separated URL filter params", () => {
    const sp = new URLSearchParams("q=climate&region=IN,GLOBAL&category=fellowship&page=2");
    const parsed = parseSearchQueryFromUrl(sp);
    expect(parsed.q).toBe("climate");
    expect(parsed.regions).toEqual(["IN", "GLOBAL"]);
    expect(parsed.categories).toEqual(["fellowship"]);
    expect(parsed.page).toBe(2);
  });
});

describe("entitlements gating", () => {
  it("enforces save limits and daily alert restrictions", () => {
    expect(canSaveAnotherGrant("free", 24)).toBe(true);
    expect(canSaveAnotherGrant("free", 25)).toBe(false);
    expect(canSaveAnotherGrant("pro", 500)).toBe(true);

    expect(canCreateAnotherAlert("free", 0, "daily").allowed).toBe(false);
    expect(canCreateAnotherAlert("free", 1, "weekly").allowed).toBe(false);
    expect(canCreateAnotherAlert("pro", 5, "daily").allowed).toBe(true);

    expect(hasQuotaRemaining(3, 2)).toBe(true);
    expect(hasQuotaRemaining(3, 3)).toBe(false);
    expect(hasQuotaRemaining(null, 999)).toBe(true);
  });
});

describe("formatting & security helpers", () => {
  it("formats currency, slugs, URLs, and escapes HTML in markdown", () => {
    expect(formatCurrencyAmount(1000, 5000, "USD")).toContain("1,000");
    expect(slugify("DBT/Wellcome Trust — India Alliance!")).toBe(
      "dbt-wellcome-trust-india-alliance",
    );
    expect(isSafeHttpUrl("https://indiagrants.org")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);

    const rendered = renderSafeMarkdown("<script>alert(1)</script> **Bold**");
    expect(rendered).not.toContain("<script>");
    expect(rendered).toContain("&lt;script&gt;");
    expect(rendered).toContain("<strong>Bold</strong>");
  });

  it("handles rolling and urgent deadlines", () => {
    expect(formatDeadline(null, "rolling").label).toBe("Rolling deadline");
    const soon = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    expect(formatDeadline(soon, "fixed").urgent).toBe(true);
  });
});

describe("calendar ICS & rate limiting & matcher", () => {
  it("generates valid RFC 5545 calendar invite", () => {
    const ics = buildGrantIcs({
      slug: "test-grant",
      title: "Test Fellowship",
      funderName: "ANRF",
      summary: "Conference travel support",
      officialUrl: "https://anrfonline.in",
      deadlineAt: new Date("2027-03-01T12:00:00.000Z"),
    });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Deadline: Test Fellowship");
    expect(ics).toContain("DTSTART:20270301T120000Z");
  });

  it("enforces sliding-window memory rate limit", () => {
    const key = `test-rl-${Math.random()}`;
    expect(checkMemoryRateLimit(key, 2, 1000, 1000).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, 2, 1000, 1100).allowed).toBe(true);
    expect(checkMemoryRateLimit(key, 2, 1000, 1200).allowed).toBe(false);
    // Window expires
    expect(checkMemoryRateLimit(key, 2, 1000, 2500).allowed).toBe(true);
  });

  it("scores matching researcher profile higher than mismatched grant", async () => {
    const match = await scoreProfileAgainstGrant(
      {
        careerStage: "postdoc",
        disciplines: ["climate_energy", "public_health"],
        citizenship: "IN",
        summary: "climate driven infectious disease adaptation",
      },
      {
        id: "g1",
        title: "Climate Impacts & Health Research Award",
        careerStages: ["postdoc"],
        disciplines: ["climate_energy", "public_health"],
        eligibleRegions: ["GLOBAL", "IN"],
        applicantNationalities: ["GLOBAL"],
        summary: "Research quantifying climate-driven health risks and adaptation.",
      },
    );
    expect(match.fitScore).toBeGreaterThanOrEqual(80);
    expect(match.reasons.length).toBeGreaterThan(0);
  });
});
