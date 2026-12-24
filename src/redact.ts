import type { RedactionHit, RedactionReport } from "./types.js";

interface Pattern {
  kind: string;
  regex: RegExp;
  replacement: string;
}

const PATTERNS: Pattern[] = [
  {
    kind: "private-key",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replacement: "[REDACTED_SECRET]",
  },
  {
    kind: "api-key",
    regex: /\b(?:sk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g,
    replacement: "[REDACTED_SECRET]",
  },
  {
    kind: "bearer-token",
    regex: /\bBearer\s+[A-Za-z0-9._\-+=/]{16,}/gi,
    replacement: "Bearer [REDACTED_SECRET]",
  },
  {
    kind: "assigned-secret",
    regex: /\b(?:api[_-]?key|secret|token|password|passwd|pwd)\b\s*[:=]\s*["']?[^\s"']{4,}/gi,
    replacement: "[REDACTED_SECRET]",
  },
  {
    kind: "email",
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: "[REDACTED_EMAIL]",
  },
  {
    kind: "phone",
    regex: /(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}(?!\w)/g,
    replacement: "[REDACTED_PHONE]",
  },
];

export function redactText(input: string): { text: string; hits: RedactionHit[] } {
  let text = input;
  const counts = new Map<string, number>();

  for (const pattern of PATTERNS) {
    pattern.regex.lastIndex = 0;
    text = text.replace(pattern.regex, () => {
      counts.set(pattern.kind, (counts.get(pattern.kind) ?? 0) + 1);
      return pattern.replacement;
    });
  }

  const hits = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
  return { text, hits };
}

export function mergeHits(groups: RedactionHit[][]): RedactionReport {
  const counts = new Map<string, number>();
  for (const group of groups) {
    for (const hit of group) {
      counts.set(hit.kind, (counts.get(hit.kind) ?? 0) + hit.count);
    }
  }
  const hits = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
  const total = hits.reduce((sum, hit) => sum + hit.count, 0);
  return { hits, total };
}

export function formatRedactionReport(report: RedactionReport): string {
  const lines = [
    "# Redaction report",
    "",
    "RecallFerry redacts obvious secrets and personal identifiers before writing memory files.",
    "This report lists counts only. The original values are not stored here.",
    "",
    `Total redactions: ${report.total}`,
    "",
  ];
  if (report.hits.length === 0) {
    lines.push("No secrets or obvious personal identifiers were found.");
  } else {
    lines.push("| Kind | Count |", "| --- | ---: |");
    for (const hit of report.hits) {
      lines.push(`| ${hit.kind} | ${hit.count} |`);
    }
  }
  lines.push(
    "",
    "Review the preview before writing files. Redaction is best-effort and can miss unusual secret formats.",
    "",
  );
  return lines.join("\n");
}
