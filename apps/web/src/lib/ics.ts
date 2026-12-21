function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function toIcsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildGrantIcs(params: {
  slug: string;
  title: string;
  funderName: string;
  summary: string;
  officialUrl: string;
  deadlineAt: Date;
}): string {
  const start = toIcsDate(params.deadlineAt);
  const end = toIcsDate(new Date(params.deadlineAt.getTime() + 60 * 60 * 1000));
  const now = toIcsDate(new Date());

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GrantAtlas//Research Grants Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${params.slug}@grantatlas.app`,
    `DTSTAMP:${now}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(`Deadline: ${params.title}`)}`,
    `DESCRIPTION:${escapeIcsText(`${params.funderName}\\n\\n${params.summary}\\n\\nOfficial portal: ${params.officialUrl}`)}`,
    `URL:${params.officialUrl}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
