import { csvCell, formatDate, mdCell } from "./util.js";
import { shareReportUrl } from "./hosts.js";

const str = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const strList = (v, max = 20) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, max) : []);
const bool = (v) => (typeof v === "boolean" ? v : undefined);
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);

function finding(v) {
  const name = str(obj(v)?.name);
  if (!name) return undefined;
  return { ...v, name, confidence: str(v.confidence), evidence: strList(v.evidence) };
}

/**
 * Why a report cannot be graded, or "" when it can. Same rules as the website's src/lib/site-grade.ts.
 * `state` is missing from older answers, so the HTTP status decides then.
 */
function notGradedReason(src) {
  const status = num(obj(src.http)?.status) ?? 0;
  if ((status >= 520 && status <= 527) || status === 530 || src.reachable !== true) return "unreachable";
  if (src.state === "unreachable" || src.state === "blocked" || src.state === "error") return src.state;
  if ([401, 403, 407, 429, 451].includes(status)) return "blocked";
  if (status >= 400) return "error";
  const unchecked = strList(src.unchecked);
  const email = str(obj(src.email)?.name);
  const hasEmail = Boolean(email) && email !== "No email on this domain";
  return unchecked.includes("email") || (hasEmail && unchecked.includes("emailAuth")) ? "incomplete" : "";
}

/**
 * Validates a /api/lookup response and drops anything malformed, so one bad field cannot break the
 * popup. Returns null when the payload is not a report at all.
 */
export function normalizeReport(raw) {
  const src = obj(raw);
  const domain = str(src?.domain, 253).toLowerCase();
  if (!domain) return null;

  const notGraded = notGradedReason(src);
  const report = { domain, site: str(src.site, 2000), reachable: notGraded !== "unreachable" };
  if (notGraded) report.notGraded = notGraded;
  // Speed and headers of a block or error page describe that page, not the site.
  const sawSite = !notGraded || notGraded === "incomplete";
  for (const key of ["host", "cdn", "dns", "email", "build"]) {
    const f = finding(src[key]);
    if (f) report[key] = f;
  }
  if (report.dns) report.dns.nameservers = strList(report.dns.nameservers);
  if (report.build) {
    report.build.version = str(report.build.version, 40);
    report.build.addons = strList(report.build.addons);
  }
  if (str(src.hiddenBehind)) report.hiddenBehind = str(src.hiddenBehind);
  if (str(obj(src.registrar)?.name)) {
    report.registrar = { name: str(src.registrar.name), expires: str(src.registrar.expires, 40) };
  }
  const auth = obj(src.emailAuth);
  if (auth) report.emailAuth = { spf: bool(auth.spf), dmarc: bool(auth.dmarc) };
  const speed = sawSite && obj(src.speed);
  if (speed) {
    report.speed = {
      ms: num(speed.ms),
      https: bool(speed.https),
      redirectsToHttps: bool(speed.redirectsToHttps),
    };
  }
  if (str(obj(src.server)?.ip)) {
    report.server = { ip: str(src.server.ip, 64), network: str(src.server.network) };
  }
  const security = sawSite && obj(src.security);
  if (security) {
    const exposed = obj(security.wpExposed);
    report.security = {
      redirects: (Array.isArray(security.redirects) ? security.redirects : [])
        .filter((hop) => str(obj(hop)?.url))
        .slice(0, 20)
        .map((hop) => ({ url: str(hop.url, 2000), status: num(hop.status) ?? 0, ms: num(hop.ms) ?? 0 })),
      headers: obj(security.headers) ?? undefined,
      wpExposed: exposed
        ? { xmlrpc: exposed.xmlrpc === true, usersApi: exposed.usersApi === true }
        : undefined,
    };
  }
  return report;
}

const SHARED_HOST_MAIL_RE = /cpanel|godaddy|bluehost|hostgator|siteground|dreamhost|ionos|namecheap|hostinger/i;
const OWN_HOST_MAIL_RE = /own or their web host/i;
const HOST_MAIL_RE = /own or their web host|cpanel|godaddy|bluehost|hostgator|siteground|dreamhost|ionos|namecheap|hostinger/i;

/**
 * Computes the transparent A–F site health grade and its deductions. The API-based part must stay in
 * step with gradeReport() in the website's src/lib/site-grade.ts; live-tab deductions are extra.
 */
export function computeSiteGrade(report, liveTabInfo = null, now = new Date()) {
  // With no web response there is nothing to score. A perfect 100 for a dead site would be wrong.
  if (!report || typeof report !== "object" || report.isLocal || report.notGraded || (!report.speed && !report.security)) {
    return { grade: null, score: null, color: "#4b5563", label: "Not graded", reasons: [] };
  }

  let score = 100;
  const reasons = [];

  if (report.speed?.https === false) {
    score -= 35;
    reasons.push("No HTTPS (-35)");
  } else if (report.speed?.https === true && report.speed?.redirectsToHttps === false) {
    score -= 12;
    reasons.push("HTTP doesn't redirect to HTTPS (-12)");
  }

  if (typeof report.speed?.ms === "number") {
    if (report.speed.ms > 1000) {
      score -= 20;
      reasons.push("Slow server TTFB (-20)");
    } else if (report.speed.ms > 600) {
      score -= 8;
      reasons.push("Moderate server TTFB (-8)");
    }
  }

  const hdrs = report.security?.headers;
  if (hdrs) {
    if (!hdrs.hsts) {
      score -= 6;
      reasons.push("Missing HSTS header (-6)");
    }
    if (!hdrs.csp) {
      score -= 3;
      reasons.push("Missing CSP header (-3)");
    }
    if (!hdrs.xFrameOptions && !hdrs.csp) {
      score -= 2;
      reasons.push("Missing X-Frame-Options (-2)");
    }
    if (!hdrs.xContentTypeOptions) {
      score -= 3;
      reasons.push("Missing X-Content-Type-Options (-3)");
    }
  }

  const emailName = report.email?.name || "";
  const hasEmail = Boolean(emailName) && emailName !== "No email on this domain";
  if (hasEmail) {
    const sharedMail = SHARED_HOST_MAIL_RE.test(emailName);
    const unauthOwnMail =
      OWN_HOST_MAIL_RE.test(emailName) && (report.emailAuth?.spf === false || report.emailAuth?.dmarc === false);
    if (sharedMail || unauthOwnMail) {
      score -= 6;
      reasons.push("Email hosted on web server (-6)");
    }
    if (report.emailAuth?.dmarc === false) {
      score -= 8;
      reasons.push("Missing DMARC (-8)");
    }
    if (report.emailAuth?.spf === false) {
      score -= 7;
      reasons.push("Missing SPF (-7)");
    }
  }

  if (report.registrar?.expires) {
    const exp = new Date(report.registrar.expires);
    if (!Number.isNaN(exp.getTime())) {
      const days = Math.ceil((exp.getTime() - now.getTime()) / 86_400_000);
      if (days <= 30) {
        score -= 10;
        reasons.push("Domain expires soon (-10)");
      }
    }
  }

  if (report.security?.wpExposed?.usersApi) {
    score -= 4;
    reasons.push("WordPress users API exposed (-4)");
  }
  if (report.security?.wpExposed?.xmlrpc) {
    score -= 3;
    reasons.push("WordPress xmlrpc.php open (-3)");
  }
  if ((liveTabInfo?.mixedContentCount ?? 0) > 0) {
    score -= 10;
    reasons.push("Mixed HTTP/HTTPS content (-10)");
  }
  for (const issue of liveTabInfo?.tracking?.qaIssues ?? []) {
    score -= issue.points;
    reasons.push(`${issue.label} (-${issue.points})`);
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
export function computeRiskAlerts(report, now = new Date(), liveTabInfo = null) {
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
    const spf = report.emailAuth.spf !== false;
    const dmarc = report.emailAuth.dmarc !== false;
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
        text: `Slow TTFB (${report.speed.ms.toLocaleString("en-US")} ms) — the server is slow to respond.`,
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

  for (const text of liveTabInfo?.audit?.criticalTraps ?? []) {
    alerts.push({ id: "launch-trap", tone: "warn", text });
  }
  if (
    liveTabInfo?.indexability?.status === "blocked" &&
    !(liveTabInfo?.audit?.criticalTraps?.length)
  ) {
    alerts.push({
      id: "indexability-blocked",
      tone: "warn",
      text: liveTabInfo.indexability.summary,
    });
  }
  if (liveTabInfo?.responsive?.overflowPx > 2) {
    alerts.push({
      id: "responsive-overflow",
      tone: "warn",
      text: `Horizontal overflow detected (+${liveTabInfo.responsive.overflowPx}px) — see Advanced → Page.`,
    });
  }
  for (const issue of liveTabInfo?.tracking?.qaIssues ?? []) {
    alerts.push({ id: "tracking-qa", tone: "warn", text: issue.text });
  }

  return alerts;
}

function authMark(value) {
  return value === true ? "✓" : value === false ? "✗" : "?";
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
        `SPF ${authMark(report.emailAuth.spf)} · DMARC ${authMark(report.emailAuth.dmarc)}`,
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

  const ms = report.speed?.ms;
  if (typeof ms === "number") {
    const [tone, badge] = ms > 1000 ? ["slow", "Slow"] : ms > 600 ? ["ok", "Moderate"] : ["fast", "Fast"];
    rows.push({ id: "speed", label: "TTFB speed", value: `${ms.toLocaleString("en-US")} ms`, badge, tone, detail: "" });
  }
  if (typeof report.speed?.https === "boolean") {
    const { https, redirectsToHttps } = report.speed;
    rows.push({
      id: "https",
      label: "SSL / HTTPS",
      value: https ? "Valid HTTPS" : "No valid HTTPS",
      badge: https ? "Secure" : "Insecure",
      tone: https ? "fast" : "slow",
      detail:
        redirectsToHttps === true
          ? "Redirects HTTP \u2192 HTTPS"
          : redirectsToHttps === false
            ? "HTTP does not redirect to HTTPS"
            : "",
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

function trackingSummaryText(tracking) {
  if (!tracking) return "";
  const ids = [
    ...tracking.gtmIds,
    ...tracking.sgtmHosts.map((h) => `sGTM:${h}`),
    ...tracking.ga4Ids,
    ...tracking.googleAdsIds,
    ...tracking.floodlightIds,
    ...tracking.legacyUaIds,
    ...tracking.metaPixelIds.map((id) => `Meta:${id}`),
    ...tracking.tiktokIds.map((id) => `TikTok:${id}`),
    ...tracking.linkedinIds.map((id) => `LinkedIn:${id}`),
    ...tracking.bingIds.map((id) => `Bing:${id}`),
    ...tracking.pinterestIds.map((id) => `Pinterest:${id}`),
    ...tracking.redditIds.map((id) => `Reddit:${id}`),
    ...tracking.snapchatIds.map((id) => `Snap:${id}`),
    ...tracking.xIds.map((id) => `X:${id}`),
  ];
  const extras = [];
  if (tracking.cmps.length) extras.push(`CMP: ${tracking.cmps.join(", ")}`);
  if (tracking.consentMode.detected) extras.push(tracking.consentMode.v2Complete ? "Consent v2 ✓" : "Consent partial");
  if (tracking.dataLayerCount > 0) extras.push(`dataLayer (${tracking.dataLayerCount})`);
  if (!ids.length && !extras.length) return "";
  return [...ids, ...extras].join(" · ");
}

/**
 * Formats a /api/lookup JSON response into clean plain text for clipboard copy.
 */
export function formatPlainTextReport(report, liveTabInfo = null) {
  if (!report?.domain) return "";
  const grade = computeSiteGrade(report, liveTabInfo);
  const lines = [
    `Site Inspector Report — ${report.domain}`,
    grade.grade ? `Grade: ${grade.grade} (${grade.score}/100 · ${grade.label})` : `Grade: ${grade.label}`,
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
  const stack = liveTabInfo?.stack;
  if (stack) {
    const allTech = [...stack.frameworks, ...stack.analytics, ...stack.services];
    if (allTech.length) lines.push(`Tech & pixels: ${allTech.join(", ")}`);
  }
  const trackText = trackingSummaryText(liveTabInfo?.tracking);
  if (trackText) lines.push(`GTM & tracking: ${trackText}`);
  const audit = liveTabInfo?.audit;
  if (audit) {
    const okCount = audit.guardrails.filter((g) => g.status === "ok").length;
    lines.push(`Launch guardrails: ${okCount}/${audit.guardrails.length} passed`);
    if (audit.schemaTypes.length) lines.push(`JSON-LD schema: ${audit.schemaTypes.join(", ")}`);
  }
  const alerts = computeRiskAlerts(report, new Date(), liveTabInfo);
  if (alerts.length) {
    lines.push("");
    lines.push("Pre-migration checks:");
    for (const a of alerts) lines.push(`- ${a.text}`);
  }
  if (!report.isLocal) lines.push("", `Shareable report: ${shareReportUrl(report.domain)}`);
  return lines.join("\n");
}

/**
 * Formats a lookup report as Markdown for agency client emails / docs.
 */
export function formatMarkdownReport(report, liveTabInfo = null) {
  if (!report?.domain) return "";
  const grade = computeSiteGrade(report, liveTabInfo);
  const lines = [
    `## Site Audit — ${report.domain} (${grade.grade ? `Grade ${grade.grade} · ${grade.score}/100` : grade.label})`,
    "",
    "| Check | Result | Notes |",
    "| --- | --- | --- |",
  ];
  for (const row of buildRows(report, liveTabInfo)) {
    const val = row.badge ? `${row.value} (${row.badge})` : row.value;
    lines.push(`| ${row.label} | ${mdCell(val)} | ${mdCell(row.detail)} |`);
  }
  const sec = buildSecurityChecks(report, liveTabInfo);
  if (sec.headers.length) {
    const summary = sec.headers.map((h) => `${h.label} ${h.ok ? "✓" : "✗"}`).join(" · ");
    lines.push(`| Security headers | ${sec.headers.filter((h) => h.ok).length}/${sec.headers.length} | ${summary} |`);
  }
  const stack = liveTabInfo?.stack;
  if (stack) {
    const allTech = [...stack.frameworks, ...stack.analytics, ...stack.services];
    if (allTech.length) {
      lines.push(`| Tech & pixels | ${allTech.length} detected | ${mdCell(allTech.join(", "))} |`);
    }
  }
  const trackText = trackingSummaryText(liveTabInfo?.tracking);
  if (trackText) {
    lines.push(`| GTM & tracking | ${liveTabInfo.tracking.gtmIds.length} GTM · ${liveTabInfo.tracking.dataLayerCount} dataLayer | ${mdCell(trackText)} |`);
  }
  const audit = liveTabInfo?.audit;
  if (audit) {
    const okCount = audit.guardrails.filter((g) => g.status === "ok").length;
    const issues = audit.guardrails
      .filter((g) => g.status !== "ok")
      .map((g) => `${g.label}: ${g.detail}`)
      .join(" · ");
    lines.push(`| Launch guardrails | ${okCount}/${audit.guardrails.length} passed | ${mdCell(issues || "All checks passed")} |`);
    if (audit.schemaTypes.length) {
      lines.push(`| JSON-LD schema | ${audit.schemaTypes.length} types | ${mdCell(audit.schemaTypes.join(", "))} |`);
    }
  }
  const alerts = computeRiskAlerts(report, new Date(), liveTabInfo);
  if (alerts.length) {
    lines.push("", "### Pre-migration flags");
    for (const a of alerts) lines.push(`- ${a.text}`);
  }
  if (!report.isLocal) lines.push("", `[View live report](${shareReportUrl(report.domain)})`);
  return lines.join("\n");
}

/** Keeps only usable entries from stored history. */
export function cleanHistory(history) {
  return (Array.isArray(history) ? history : []).filter(
    (item) => item && typeof item === "object" && typeof item.domain === "string" && item.domain,
  );
}

/**
 * Updates bounded inspection history (deduped by domain, newest first).
 */
export function upsertHistory(history, report, max = 20) {
  if (!report?.domain) return cleanHistory(history);
  const entry = {
    domain: report.domain,
    host: report.host?.name || (report.hiddenBehind ? `Behind ${report.hiddenBehind}` : ""),
    builtWith: report.build?.name || "",
    cdn: report.cdn?.name || "",
    dns: report.dns?.name || "",
    email: report.email?.name || "",
    ttfbMs: report.speed?.ms ?? "",
    https: typeof report.speed?.https === "boolean" ? (report.speed.https ? "yes" : "no") : "",
    checkedAt: new Date().toISOString(),
  };
  const next = [
    entry,
    ...cleanHistory(history).filter(
      (item) => item.domain.toLowerCase() !== report.domain.toLowerCase(),
    ),
  ];
  return next.slice(0, max);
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
  const rows = cleanHistory(history).map((item) =>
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

/**
 * Captures a compact local Before/After migration snapshot for a domain.
 */
export function buildMigrationSnapshot(report, now = new Date()) {
  if (!report?.domain) return null;
  // Graded on the lookup alone: live-tab findings depend on which page was open, so including them
  // would make Before and After incomparable.
  const gradeInfo = computeSiteGrade(report, null, now);
  return {
    domain: report.domain,
    savedAt: now.toISOString(),
    host: report.host?.name || (report.hiddenBehind ? `Behind ${report.hiddenBehind}` : "Unknown"),
    ip: report.server?.ip || "",
    cdn: report.cdn?.name || "",
    builtWith: report.build?.name || "",
    grade: gradeInfo.grade,
    score: gradeInfo.score,
    ttfbMs: typeof report.speed?.ms === "number" ? report.speed.ms : null,
    spf: report.emailAuth?.spf ?? null,
    dmarc: report.emailAuth?.dmarc ?? null,
    // Versions up to 1.8 mixed open-page findings into the score, so theirs cannot be compared.
    scoredBy: "lookup",
  };
}

function authTransition(prev, curr) {
  if (prev === false && curr === true) return "fixed";
  if (prev === true && curr === false) return "regressed";
  if (typeof curr !== "boolean") return "unknown";
  return curr ? "preserved" : "missing";
}

/** Keeps only usable pinned snapshots, keyed by domain. */
export function cleanSnapshots(raw) {
  return Object.fromEntries(
    Object.entries(obj(raw) ?? {}).filter(([, s]) => obj(s) && typeof s.savedAt === "string"),
  );
}

/**
 * Compares pinned Before vs live After snapshot for migration verification.
 */
export function computeMigrationDiff(before, after) {
  if (!before || !after) return null;

  const isScored = (s) => typeof s.score === "number" && s.scoredBy === "lookup";
  const scoreDelta = isScored(before) && isScored(after) ? after.score - before.score : null;
  const beforeTtfb = typeof before.ttfbMs === "number" ? before.ttfbMs : null;
  const afterTtfb = typeof after.ttfbMs === "number" ? after.ttfbMs : null;
  const ttfbDeltaMs = beforeTtfb !== null && afterTtfb !== null ? afterTtfb - beforeTtfb : null;
  const ttfbPctChange =
    ttfbDeltaMs !== null && beforeTtfb > 0
      ? Math.round((ttfbDeltaMs / beforeTtfb) * 100)
      : null;

  const hostFrom = before.host || "Unknown";
  const hostTo = after.host || "Unknown";
  const hostChanged = hostFrom.toLowerCase() !== hostTo.toLowerCase();

  const ipFrom = before.ip || "";
  const ipTo = after.ip || "";
  const ipChanged = Boolean(ipFrom && ipTo && ipFrom !== ipTo);
  const ipKnown = Boolean(ipFrom && ipTo);

  const spfStatus = authTransition(before.spf, after.spf);
  const dmarcStatus = authTransition(before.dmarc, after.dmarc);

  const hasImprovement =
    scoreDelta > 0 ||
    (ttfbDeltaMs !== null && ttfbDeltaMs < -25) ||
    spfStatus === "fixed" ||
    dmarcStatus === "fixed";
  const hasRegression =
    scoreDelta < 0 ||
    (ttfbDeltaMs !== null && ttfbDeltaMs > 100) ||
    spfStatus === "regressed" ||
    dmarcStatus === "regressed";

  let verdict = "unchanged";
  if (hasImprovement && hasRegression) verdict = "mixed";
  else if (hasImprovement) verdict = "improved";
  else if (hasRegression) verdict = "regressed";
  // No answer from the site now means nothing is known yet, which is not the same as no change.
  if (typeof after.score !== "number") verdict = "unknown";
  else if (verdict === "unchanged" && (hostChanged || ipChanged)) verdict = "moved";

  return {
    scoreDelta,
    gradeFrom: before.grade || "?",
    gradeTo: after.grade || "?",
    ttfbDeltaMs,
    ttfbPctChange,
    hostChanged,
    hostFrom,
    hostTo,
    ipChanged,
    ipKnown,
    ipFrom,
    ipTo,
    spfStatus,
    dmarcStatus,
    verdict,
  };
}

/**
 * Formats a client-ready Migration Proof Markdown summary comparing Before and After states.
 */
export function formatMigrationProofMarkdown(before, after, diff) {
  if (!before || !after || !diff) return "";
  const d1 = formatDate(before.savedAt) || before.savedAt?.slice(0, 10) || "Before";
  const d2 = formatDate(after.savedAt) || after.savedAt?.slice(0, 10) || "After";
  const scoreChange = diff.scoreDelta === null ? "—" : `${diff.scoreDelta > 0 ? "+" : ""}${diff.scoreDelta} pts`;
  const ttfbBefore = typeof before.ttfbMs === "number" ? `${before.ttfbMs} ms` : "—";
  const ttfbAfter = typeof after.ttfbMs === "number" ? `${after.ttfbMs} ms` : "—";
  const ttfbDelta =
    diff.ttfbDeltaMs !== null
      ? `${diff.ttfbDeltaMs > 0 ? "+" : ""}${diff.ttfbDeltaMs} ms${diff.ttfbPctChange !== null ? ` (${diff.ttfbPctChange > 0 ? "+" : ""}${diff.ttfbPctChange}%)` : ""}`
      : "—";

  const lines = [
    `## Migration Proof — ${after.domain || before.domain}`,
    "",
    `Before (${d1}) → After (${d2}) · Verdict: **${diff.verdict.toUpperCase()}**`,
    "",
    "| Metric | Before | After | Delta |",
    "| --- | --- | --- | --- |",
    `| Grade & Score | ${diff.gradeFrom} (${before.score ?? "—"}/100) | ${diff.gradeTo} (${after.score ?? "—"}/100) | ${scoreChange} |`,
    `| Web host | ${mdCell(diff.hostFrom)} | ${mdCell(diff.hostTo)} | ${diff.hostChanged ? "Moved" : "Same"} |`,
    `| Server IP | ${diff.ipFrom || "—"} | ${diff.ipTo || "—"} | ${diff.ipChanged ? "Cutover ✓" : diff.ipKnown ? "Same" : "Unknown"} |`,
    `| TTFB speed | ${ttfbBefore} | ${ttfbAfter} | ${ttfbDelta} |`,
    `| SPF | ${authMark(before.spf)} | ${authMark(after.spf)} | ${diff.spfStatus} |`,
    `| DMARC | ${authMark(before.dmarc)} | ${authMark(after.dmarc)} | ${diff.dmarcStatus} |`,
    "",
    `Full audit: ${shareReportUrl(after.domain || before.domain)}`,
  ];
  return lines.join("\n");
}
