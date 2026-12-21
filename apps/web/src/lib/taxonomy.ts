export const GRANT_CATEGORIES = [
  { value: "research_grant", label: "Research Grant" },
  { value: "fellowship", label: "Fellowship" },
  { value: "travel_grant", label: "Travel Grant" },
  { value: "award", label: "Award / Prize" },
  { value: "scholarship", label: "Scholarship" },
  { value: "startup_grant", label: "Startup / Ignition" },
] as const;

export const CAREER_STAGES = [
  { value: "undergraduate", label: "Undergraduate" },
  { value: "masters", label: "Master's" },
  { value: "phd", label: "PhD / Doctoral" },
  { value: "postdoc", label: "Postdoc" },
  { value: "early_career", label: "Early Career" },
  { value: "mid_career", label: "Mid-Career" },
  { value: "faculty", label: "Faculty / PI" },
  { value: "senior", label: "Senior Investigator" },
  { value: "founder", label: "Founder / Spinout" },
] as const;

export const DISCIPLINES = [
  { value: "natural_sciences", label: "Natural Sciences" },
  { value: "biology", label: "Biology & Life Sciences" },
  { value: "chemistry", label: "Chemistry" },
  { value: "mathematics", label: "Mathematics" },
  { value: "engineering", label: "Engineering" },
  { value: "computer_science", label: "Computer Science & AI" },
  { value: "medical_health", label: "Medical & Health Sciences" },
  { value: "public_health", label: "Public Health" },
  { value: "agriculture", label: "Agriculture & Food" },
  { value: "climate_energy", label: "Climate & Energy" },
  { value: "social_sciences", label: "Social Sciences" },
  { value: "economics", label: "Economics" },
  { value: "public_policy", label: "Public Policy" },
  { value: "humanities", label: "Humanities & History" },
] as const;

export const INSTITUTION_TYPES = [
  { value: "government", label: "Government Agency" },
  { value: "foundation", label: "Foundation / Trust" },
  { value: "university", label: "University" },
  { value: "international_body", label: "International Body" },
  { value: "industry", label: "Industry" },
  { value: "nonprofit", label: "Society / Nonprofit" },
] as const;

export const OPEN_LICENSES = new Set(["public_official", "CC0", "CC-BY-4.0", "CC-BY-SA-4.0"]);

export const CATEGORY_LABEL_MAP = new Map<string, string>(
  GRANT_CATEGORIES.map((c) => [c.value, c.label]),
);
export const CAREER_LABEL_MAP = new Map<string, string>(
  CAREER_STAGES.map((c) => [c.value, c.label]),
);
export const DISCIPLINE_LABEL_MAP = new Map<string, string>(
  DISCIPLINES.map((d) => [d.value, d.label]),
);
export const INSTITUTION_LABEL_MAP = new Map<string, string>(
  INSTITUTION_TYPES.map((i) => [i.value, i.label]),
);

export function categoryLabel(value: string): string {
  return CATEGORY_LABEL_MAP.get(value) ?? value.replace(/_/g, " ");
}

export function careerLabel(value: string): string {
  return CAREER_LABEL_MAP.get(value) ?? value.replace(/_/g, " ");
}

export function disciplineLabel(value: string): string {
  return DISCIPLINE_LABEL_MAP.get(value) ?? value.replace(/_/g, " ");
}

export function institutionLabel(value: string): string {
  return INSTITUTION_LABEL_MAP.get(value) ?? value.replace(/_/g, " ");
}
