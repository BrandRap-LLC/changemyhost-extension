const HOST_MIGRATIONS = [
  { slug: "godaddy", name: "GoDaddy", match: ["godaddy"] },
  { slug: "bluehost", name: "Bluehost", match: ["bluehost"] },
  { slug: "hostgator", name: "HostGator", match: ["hostgator"] },
  { slug: "siteground", name: "SiteGround", match: ["siteground"] },
  { slug: "wp-engine", name: "WP Engine", match: ["wp engine", "wpengine"] },
];

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?)/i;

/**
 * Extracts a clean public hostname from a tab URL or user input.
 * Returns null for browser-internal pages, localhost, or private IPs.
 */
export function extractHostname(input) {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || !host.includes(".") || PRIVATE_HOST_RE.test(host)) {
    return null;
  }

  return host;
}

/**
 * Matches a detected host name to a Change My Host migration guide.
 */
export function hostMigrationFor(hostName) {
  if (!hostName || typeof hostName !== "string") return null;
  const lower = hostName.toLowerCase();
  const hit = HOST_MIGRATIONS.find((item) =>
    item.match.some((token) => lower.includes(token)),
  );
  if (!hit) return null;
  return {
    name: hit.name,
    url: `https://changemyhost.com/migration/${hit.slug}/`,
  };
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function maybeName(finding) {
  if (!finding?.name) return "";
  return finding.confidence === "likely"
    ? `Probably ${finding.name}`
    : finding.name;
}

/**
 * Formats a /api/lookup JSON response into ordered popup display rows.
 */
export function buildRows(report) {
  if (!report || typeof report !== "object") return [];
  const rows = [];

  if (report.host) {
    rows.push({
      id: "host",
      label: "Web host",
      value: maybeName(report.host),
      detail: report.host.evidence?.join(" · ") || "",
      highlight: true,
    });
  } else if (report.hiddenBehind) {
    rows.push({
      id: "host",
      label: "Web host",
      value: `Hidden behind ${report.hiddenBehind}`,
      detail: "Edge firewall masks the origin server IP.",
      highlight: true,
    });
  }

  if (report.build) {
    const ver = report.build.version ? ` ${report.build.version}` : "";
    const addons = report.build.addons?.length
      ? ` + ${report.build.addons.join(", ")}`
      : "";
    rows.push({
      id: "build",
      label: "Built with",
      value: `${report.build.name}${ver}${addons}`,
      detail: report.build.evidence?.join(" · ") || "",
    });
  }

  if (report.cdn && report.cdn.name !== report.host?.name) {
    rows.push({
      id: "cdn",
      label: "CDN / WAF",
      value: report.cdn.name,
      detail: report.cdn.evidence?.join(" · ") || "",
    });
  }

  if (report.dns) {
    const ns = report.dns.nameservers ?? [];
    const nsDetail =
      ns.length > 3
        ? `${ns.slice(0, 3).join(", ")} (+${ns.length - 3} more)`
        : ns.join(", ");
    rows.push({
      id: "dns",
      label: "DNS",
      value: maybeName(report.dns),
      detail: nsDetail,
    });
  }

  if (report.email) {
    rows.push({
      id: "email",
      label: "Email (MX)",
      value: maybeName(report.email),
      detail: report.email.evidence?.join(" · ") || "",
    });
  }

  if (report.registrar) {
    const exp = formatDate(report.registrar.expires);
    rows.push({
      id: "registrar",
      label: "Registrar",
      value: exp
        ? `${report.registrar.name} (renews ${exp})`
        : report.registrar.name,
      detail: "",
    });
  }

  if (report.speed) {
    const ms = report.speed.ms;
    let speedTone = "fast";
    let speedTag = "Fast";
    if (ms > 800) {
      speedTone = "slow";
      speedTag = "Slow";
    } else if (ms > 350) {
      speedTone = "ok";
      speedTag = "Moderate";
    }
    rows.push({
      id: "speed",
      label: "TTFB speed",
      value: `${ms.toLocaleString()} ms`,
      badge: speedTag,
      tone: speedTone,
      detail: "",
    });
    let httpsDetail = "";
    if (report.speed.redirectsToHttps === true) {
      httpsDetail = "Redirects HTTP \u2192 HTTPS";
    } else if (report.speed.redirectsToHttps === false) {
      httpsDetail = "HTTP does not redirect to HTTPS";
    }
    rows.push({
      id: "https",
      label: "SSL / HTTPS",
      value: report.speed.https ? "Valid HTTPS" : "No HTTPS detected",
      badge: report.speed.https ? "Secure" : "Insecure",
      tone: report.speed.https ? "fast" : "slow",
      detail: httpsDetail,
    });
  }

  if (report.server?.ip) {
    rows.push({
      id: "server",
      label: "Server IP",
      value: report.server.network
        ? `${report.server.ip} (${report.server.network})`
        : report.server.ip,
      detail: "",
    });
  }

  return rows;
}

/**
 * Formats a /api/lookup JSON response into clean plain text for clipboard copy.
 */
export function formatPlainTextReport(report) {
  if (!report?.domain) return "";
  const lines = [`Site Inspector Report — ${report.domain}`];
  for (const row of buildRows(report)) {
    const suffix = row.badge ? ` (${row.badge})` : "";
    lines.push(`${row.label}: ${row.value}${suffix}`);
  }
  lines.push("");
  lines.push("Checked via Change My Host — https://changemyhost.com/tools/");
  return lines.join("\n");
}
