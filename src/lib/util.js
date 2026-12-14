export function addUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

export function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * One RFC 4180 CSV cell. Link text and host names come from other people's sites, so cells a
 * spreadsheet would run as a formula get a leading apostrophe.
 */
export function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One Markdown table cell: a single line with pipes and backslashes escaped. */
export function mdCell(v) {
  return String(v ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanMetric(val, round = true) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return round ? Math.round(num) : Math.round(num * 1000) / 1000;
}

export function formatBytes(bytes) {
  const n = cleanMetric(bytes, true);
  if (n === null) return "";
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
