const HOST_MIGRATIONS = [
  { slug: "godaddy", name: "GoDaddy", match: ["godaddy"] },
  { slug: "bluehost", name: "Bluehost", match: ["bluehost"] },
  { slug: "hostgator", name: "HostGator", match: ["hostgator"] },
  { slug: "siteground", name: "SiteGround", match: ["siteground"] },
  { slug: "wp-engine", name: "WP Engine", match: ["wp engine", "wpengine"] },
  { slug: "dreamhost", name: "DreamHost", match: ["dreamhost"] },
  { slug: "hostinger", name: "Hostinger", match: ["hostinger"] },
  { slug: "ionos", name: "IONOS", match: ["ionos", "1&1"] },
  { slug: "namecheap", name: "Namecheap", match: ["namecheap"] },
  { slug: "flywheel", name: "Flywheel", match: ["flywheel"] },
  { slug: "a2-hosting", name: "A2 Hosting", match: ["a2 hosting", "a2hosting"] },
  { slug: "inmotion", name: "InMotion Hosting", match: ["inmotion"] },
  { slug: "network-solutions", name: "Network Solutions", match: ["network solutions", "networksolutions"] },
];

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?)/i;

const HOST_MAIL_RE =
  /own or their web host|cpanel|godaddy|bluehost|hostgator|siteground|dreamhost|ionos|namecheap|hostinger/i;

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

/**
 * Builds a shareable public lookup URL for the inspected domain.
 */
export function shareReportUrl(domain) {
  return `https://changemyhost.com/tools/who-hosts-my-website/?site=${encodeURIComponent(
    domain || "",
  )}`;
}

/**
 * External diagnostic links for deeper checks.
 */
export function externalToolLinks(domain) {
  const safe = encodeURIComponent(domain || "");
  return {
    compare: `https://changemyhost.com/tools/compare-sites/?a=${safe}`,
    pagespeed: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://${domain || ""}`)}`,
    mxtoolbox: `https://mxtoolbox.com/SuperTool.aspx?action=mx%3a${safe}&run=toolpage`,
  };
}

/**
 * Extracts WordPress theme, unique plugin slugs, and mixed-content count from live-tab asset URLs.
 */
export function parseWpAssetsFromUrls(urls, pageProtocol = "") {
  if (!Array.isArray(urls)) return { wpTheme: null, wpPlugins: [], mixedContentCount: 0 };
  let wpTheme = null;
  const plugins = new Set();
  const isHttpsPage = pageProtocol === "https:";
  let mixedContentCount = 0;

  for (const raw of urls) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (isHttpsPage && /^http:\/\//i.test(trimmed)) {
      mixedContentCount += 1;
    }
    if (!wpTheme) {
      const tm = trimmed.match(/\/wp-content\/themes\/([a-z0-9_-]+)/i);
      if (tm?.[1]) wpTheme = tm[1];
    }
    const pm = trimmed.match(/\/wp-content\/plugins\/([a-z0-9_-]+)/i);
    if (pm?.[1] && plugins.size < 12) {
      plugins.add(pm[1]);
    }
  }

  return { wpTheme, wpPlugins: [...plugins], mixedContentCount };
}

/**
 * Computes transparent A–F site health grade and weighted deductions.
 */
export function computeSiteGrade(report, liveTabInfo = null, now = new Date()) {
  if (!report || typeof report !== "object") {
    return { grade: "B", score: 80, color: "#2563eb", label: "Good", reasons: [] };
  }

  let score = 100;
  const reasons = [];

  if (report.speed?.https === false) {
    score -= 35;
    reasons.push("No HTTPS");
  } else if (report.speed?.https === true && report.speed?.redirectsToHttps === false) {
    score -= 10;
    reasons.push("HTTP doesn't redirect to HTTPS");
  }

  if (typeof report.speed?.ms === "number") {
    if (report.speed.ms > 800) {
      score -= 20;
      reasons.push("Slow server TTFB");
    } else if (report.speed.ms > 450) {
      score -= 10;
      reasons.push("Moderate server TTFB");
    }
  }

  const hdrs = report.security?.headers;
  if (hdrs) {
    if (!hdrs.hsts) {
      score -= 8;
      reasons.push("Missing HSTS header");
    }
    if (!hdrs.csp) {
      score -= 5;
      reasons.push("Missing CSP header");
    }
    if (!hdrs.xFrameOptions) {
      score -= 4;
      reasons.push("Missing X-Frame-Options");
    }
    if (!hdrs.xContentTypeOptions) {
      score -= 4;
      reasons.push("Missing X-Content-Type-Options");
    }
  }

  const emailName = report.email?.name || "";
  const hasEmail = Boolean(emailName) && emailName !== "No email on this domain";
  if (hasEmail) {
    if (HOST_MAIL_RE.test(emailName)) {
      score -= 8;
      reasons.push("Email hosted on web server");
    }
    if (report.emailAuth?.dmarc === false) {
      score -= 8;
      reasons.push("Missing DMARC");
    }
    if (report.emailAuth?.spf === false) {
      score -= 7;
      reasons.push("Missing SPF");
    }
  }

  if (report.registrar?.expires) {
    const exp = new Date(report.registrar.expires);
    if (!Number.isNaN(exp.getTime())) {
      const days = Math.ceil((exp.getTime() - now.getTime()) / 86_400_000);
      if (days <= 30) {
        score -= 10;
        reasons.push("Domain expires soon");
      }
    }
  }

  if (report.security?.wpExposed?.usersApi) {
    score -= 10;
    reasons.push("WordPress users API exposed");
  }
  if (report.security?.wpExposed?.xmlrpc) {
    score -= 5;
    reasons.push("WordPress xmlrpc.php open");
  }
  if ((liveTabInfo?.mixedContentCount ?? 0) > 0) {
    score -= 10;
    reasons.push("Mixed HTTP/HTTPS content");
  }

  score = Math.max(0, Math.min(100, score));

  if (score >= 90) return { grade: "A", score, color: "#059669", label: "Strong", reasons };
  if (score >= 75) return { grade: "B", score, color: "#2563eb", label: "Good", reasons };
  if (score >= 60) return { grade: "C", score, color: "#d97706", label: "Needs work", reasons };
  if (score >= 45) return { grade: "D", score, color: "#ea580c", label: "At risk", reasons };
  return { grade: "F", score, color: "#dc2626", label: "Critical", reasons };
}

/**
 * Tailors primary extension CTA label to the site's A–F grade.
 */
export function gradeCtaCopy(gradeInfo, domain) {
  const safeDomain = domain || "this site";
  const grade = gradeInfo?.grade;
  if (grade === "D" || grade === "F") {
    return `Grade ${grade} — Move ${safeDomain} to faster hosting`;
  }
  if (grade === "C") {
    return `Grade C — Speed up & harden ${safeDomain}`;
  }
  return `Get a free moving plan for ${safeDomain}`;
}

/**
 * Normalizes security headers, redirect hops, and WP/mixed-content exposures for the Security tab.
 */
export function buildSecurityChecks(report, liveTabInfo = null) {
  const hdrs = report?.security?.headers || {};
  const hasHeaders = Boolean(report?.security?.headers);
  const headerDefs = [
    ["hsts", "HSTS"],
    ["csp", "CSP"],
    ["xFrameOptions", "X-Frame-Options"],
    ["xContentTypeOptions", "nosniff"],
    ["referrerPolicy", "Referrer-Policy"],
    ["permissionsPolicy", "Permissions-Policy"],
  ];

  const headers = hasHeaders
    ? headerDefs.map(([key, label]) => ({
        key,
        label,
        ok: Boolean(hdrs[key]),
      }))
    : [];

  const exposures = [];
  if (report?.security?.wpExposed) {
    exposures.push({
      id: "wp-xmlrpc",
      label: "WordPress xmlrpc.php",
      ok: !report.security.wpExposed.xmlrpc,
      detail: report.security.wpExposed.xmlrpc
        ? "Open (brute-force target)"
        : "Blocked or disabled",
    });
    exposures.push({
      id: "wp-users",
      label: "WP Users REST API",
      ok: !report.security.wpExposed.usersApi,
      detail: report.security.wpExposed.usersApi
        ? "Exposes usernames publicly"
        : "Protected",
    });
  }
  if (liveTabInfo && typeof liveTabInfo.mixedContentCount === "number") {
    exposures.push({
      id: "mixed-content",
      label: "HTTPS page assets",
      ok: liveTabInfo.mixedContentCount === 0,
      detail:
        liveTabInfo.mixedContentCount > 0
          ? `${liveTabInfo.mixedContentCount} insecure http:// asset${liveTabInfo.mixedContentCount === 1 ? "" : "s"}`
          : "All scanned assets load safely",
    });
  }

  return {
    redirects: Array.isArray(report?.security?.redirects) ? report.security.redirects : [],
    headers,
    exposures,
  };
}

/**
 * Computes actionable pre-migration risk alerts from a lookup report.
 */
export function computeRiskAlerts(report, now = new Date()) {
  if (!report || typeof report !== "object") return [];
  const alerts = [];
  const emailName = report.email?.name || "";
  const hasEmail = Boolean(emailName) && emailName !== "No email on this domain";

  if (hasEmail && HOST_MAIL_RE.test(emailName)) {
    alerts.push({
      id: "email-on-host",
      tone: "warn",
      text: "Email lives on the web host — migrate or back up mail before canceling hosting.",
    });
  }

  if (hasEmail && report.emailAuth) {
    const { spf, dmarc } = report.emailAuth;
    if (!spf && !dmarc) {
      alerts.push({
        id: "email-auth",
        tone: "info",
        text: "Missing SPF & DMARC — email deliverability risk.",
      });
    } else if (!dmarc) {
      alerts.push({
        id: "email-auth",
        tone: "info",
        text: "Missing DMARC record — email deliverability risk.",
      });
    } else if (!spf) {
      alerts.push({
        id: "email-auth",
        tone: "info",
        text: "Missing SPF record — email deliverability risk.",
      });
    }
  }

  if (report.registrar?.expires) {
    const exp = new Date(report.registrar.expires);
    if (!Number.isNaN(exp.getTime())) {
      const days = Math.ceil((exp.getTime() - now.getTime()) / 86_400_000);
      if (days <= 0) {
        alerts.push({
          id: "domain-expiry",
          tone: "warn",
          text: "Domain registration expired — renew at registrar before moving DNS.",
        });
      } else if (days <= 60) {
        alerts.push({
          id: "domain-expiry",
          tone: "warn",
          text: `Domain expires in ${days} day${days === 1 ? "" : "s"} — renew before migration.`,
        });
      }
    }
  }

  if (report.speed) {
    if (report.speed.ms > 600) {
      alerts.push({
        id: "slow-ttfb",
        tone: "warn",
        text: `Slow TTFB (${report.speed.ms.toLocaleString()} ms) — likely shared hosting throttling.`,
      });
    }
    if (report.speed.https === false) {
      alerts.push({
        id: "no-https",
        tone: "warn",
        text: "Site has no valid HTTPS.",
      });
    } else if (report.speed.redirectsToHttps === false) {
      alerts.push({
        id: "no-https-redirect",
        tone: "warn",
        text: "HTTP does not redirect to HTTPS.",
      });
    }
  }

  return alerts;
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
export function buildRows(report, liveTabInfo = null) {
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

  if (liveTabInfo && (liveTabInfo.wpTheme || liveTabInfo.wpPlugins?.length)) {
    const parts = [];
    if (liveTabInfo.wpTheme) parts.push(`Theme: ${liveTabInfo.wpTheme}`);
    if (liveTabInfo.wpPlugins?.length) {
      const shown = liveTabInfo.wpPlugins.slice(0, 6);
      const extra = liveTabInfo.wpPlugins.length - shown.length;
      const list = extra > 0 ? `${shown.join(", ")} (+${extra} more)` : shown.join(", ");
      parts.push(`Plugins: ${list}`);
    }
    rows.push({
      id: "wp-live",
      label: "WP stack",
      value: parts.join(" · "),
      detail: "Detected from live tab assets",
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
    const detailParts = [];
    if (report.email.evidence?.length) detailParts.push(report.email.evidence.join(" · "));
    if (report.emailAuth && report.email.name !== "No email on this domain") {
      detailParts.push(
        `SPF ${report.emailAuth.spf ? "✓" : "✗"} · DMARC ${report.emailAuth.dmarc ? "✓" : "✗"}`,
      );
    }
    rows.push({
      id: "email",
      label: "Email (MX)",
      value: maybeName(report.email),
      detail: detailParts.join(" · "),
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
export function formatPlainTextReport(report, liveTabInfo = null) {
  if (!report?.domain) return "";
  const grade = computeSiteGrade(report, liveTabInfo);
  const lines = [
    `Site Inspector Report — ${report.domain}`,
    `Grade: ${grade.grade} (${grade.score}/100 · ${grade.label})`,
  ];
  for (const row of buildRows(report, liveTabInfo)) {
    const suffix = row.badge ? ` (${row.badge})` : "";
    lines.push(`${row.label}: ${row.value}${suffix}`);
  }
  const sec = buildSecurityChecks(report, liveTabInfo);
  if (sec.headers.length) {
    const passed = sec.headers.filter((h) => h.ok).length;
    lines.push(`Security headers: ${passed}/${sec.headers.length} enabled`);
  }
  const alerts = computeRiskAlerts(report);
  if (alerts.length) {
    lines.push("");
    lines.push("Pre-migration checks:");
    for (const a of alerts) lines.push(`- ${a.text}`);
  }
  lines.push("");
  lines.push(`Shareable report: ${shareReportUrl(report.domain)}`);
  return lines.join("\n");
}

/**
 * Formats a lookup report as Markdown for agency client emails / docs.
 */
export function formatMarkdownReport(report, liveTabInfo = null) {
  if (!report?.domain) return "";
  const grade = computeSiteGrade(report, liveTabInfo);
  const lines = [
    `## Site Audit — ${report.domain} (Grade ${grade.grade} · ${grade.score}/100)`,
    "",
    "| Check | Result | Notes |",
    "| --- | --- | --- |",
  ];
  for (const row of buildRows(report, liveTabInfo)) {
    const val = row.badge ? `${row.value} (${row.badge})` : row.value;
    const note = (row.detail || "").replace(/\|/g, "\\|");
    lines.push(`| ${row.label} | ${val.replace(/\|/g, "\\|")} | ${note} |`);
  }
  const sec = buildSecurityChecks(report, liveTabInfo);
  if (sec.headers.length) {
    const summary = sec.headers.map((h) => `${h.label} ${h.ok ? "✓" : "✗"}`).join(" · ");
    lines.push(`| Security headers | ${sec.headers.filter((h) => h.ok).length}/${sec.headers.length} | ${summary} |`);
  }
  const alerts = computeRiskAlerts(report);
  if (alerts.length) {
    lines.push("", "### Pre-migration flags");
    for (const a of alerts) lines.push(`- ${a.text}`);
  }
  lines.push("", `[View live report](${shareReportUrl(report.domain)})`);
  return lines.join("\n");
}

/**
 * Updates bounded inspection history (deduped by domain, newest first).
 */
export function upsertHistory(history, report, max = 20) {
  if (!report?.domain) return Array.isArray(history) ? history : [];
  const entry = {
    domain: report.domain,
    host: report.host?.name || (report.hiddenBehind ? `Behind ${report.hiddenBehind}` : ""),
    builtWith: report.build?.name || "",
    cdn: report.cdn?.name || "",
    dns: report.dns?.name || "",
    email: report.email?.name || "",
    ttfbMs: report.speed?.ms ?? "",
    https: report.speed ? (report.speed.https ? "yes" : "no") : "",
    checkedAt: new Date().toISOString(),
  };
  const next = [
    entry,
    ...(Array.isArray(history) ? history : []).filter(
      (item) => item?.domain?.toLowerCase() !== report.domain.toLowerCase(),
    ),
  ];
  return next.slice(0, max);
}

function csvCell(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Formats inspection history as RFC 4180 CSV.
 */
export function formatHistoryCsv(history) {
  const header = [
    "domain",
    "host",
    "built_with",
    "cdn",
    "dns",
    "email",
    "ttfb_ms",
    "https",
    "checked_at",
  ].join(",");
  const rows = (Array.isArray(history) ? history : []).map((item) =>
    [
      item.domain,
      item.host,
      item.builtWith,
      item.cdn,
      item.dns,
      item.email,
      item.ttfbMs,
      item.https,
      item.checkedAt,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header, ...rows].join("\n");
}
