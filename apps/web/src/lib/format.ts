export function formatCurrencyAmount(
  min?: string | number | null,
  max?: string | number | null,
  currencyCode = "USD",
): string {
  const minNum = min != null && min !== "" ? Number(min) : null;
  const maxNum = max != null && max !== "" ? Number(max) : null;
  if (minNum === null && maxNum === null) return "Amount varies";

  const fmt = (n: number) => {
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currencyCode,
        notation: n >= 100_000 ? "compact" : "standard",
        maximumFractionDigits: n >= 100_000 ? 1 : 0,
      }).format(n);
    } catch {
      return `${currencyCode} ${n.toLocaleString("en-US")}`;
    }
  };

  if (minNum !== null && maxNum !== null && minNum !== maxNum) {
    return `${fmt(minNum)} – ${fmt(maxNum)}`;
  }
  return fmt(maxNum ?? minNum ?? 0);
}

export function formatDeadline(
  deadlineAt?: Date | string | null,
  deadlineType = "fixed",
): { label: string; urgent: boolean; daysLeft: number | null } {
  if (deadlineType === "rolling") {
    return { label: "Rolling deadline", urgent: false, daysLeft: null };
  }
  if (deadlineType === "closed") {
    return { label: "Closed", urgent: false, daysLeft: null };
  }
  if (!deadlineAt) {
    return {
      label: deadlineType === "annual_cycle" ? "Annual cycle (TBA)" : "Check official portal",
      urgent: false,
      daysLeft: null,
    };
  }
  const date = typeof deadlineAt === "string" ? new Date(deadlineAt) : deadlineAt;
  if (Number.isNaN(date.getTime())) {
    return { label: "Date TBA", urgent: false, daysLeft: null };
  }
  const daysLeft = Math.ceil((date.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  const formatted = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);

  if (daysLeft < 0) return { label: `Closed ${formatted}`, urgent: false, daysLeft };
  if (daysLeft <= 21) {
    return { label: `${formatted} (${daysLeft}d left)`, urgent: true, daysLeft };
  }
  return { label: formatted, urgent: false, daysLeft };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Minimal, XSS-safe Markdown-to-HTML paragraphs/bullets formatter
 * for curated grant descriptions (escapes all raw HTML before formatting).
 */
export function renderSafeMarkdown(md: string): string {
  const escaped = escapeHtml(md);
  const blocks = escaped.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim());
      if (lines.every((l) => l.startsWith("- ") || l.startsWith("* "))) {
        const items = lines
          .map((l) => `<li>${applyInline(l.slice(2))}</li>`)
          .join("");
        return `<ul class="list-disc pl-5 space-y-1">${items}</ul>`;
      }
      if (lines.length > 1 && lines[0]?.startsWith("**") && lines[0]?.endsWith("**")) {
        const heading = `<h4 class="font-semibold text-stone-900 mt-3 mb-1">${lines[0].slice(2, -2)}</h4>`;
        const rest = lines
          .slice(1)
          .map((l) => (l.startsWith("- ") ? `<li>${applyInline(l.slice(2))}</li>` : `<p>${applyInline(l)}</p>`))
          .join("");
        if (lines.slice(1).some((l) => l.startsWith("- "))) {
          return `${heading}<ul class="list-disc pl-5 space-y-1">${rest}</ul>`;
        }
        return `${heading}${rest}`;
      }
      return `<p>${applyInline(lines.join(" "))}</p>`;
    })
    .join("");
}

function applyInline(line: string): string {
  return line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}
