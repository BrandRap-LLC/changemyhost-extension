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

// Names that never resolve on the public internet. They must not reach the lookup API.
const LOCAL_TLD_RE = /(?:^|\.)(?:local|localhost|localdomain|internal|intranet|private|corp|home|lan|home\.arpa|test|example|invalid|onion)$/;
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateIpv4(host) {
  const m = host.match(IPV4_RE);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** Parses http(s) input into { url, host }, or null. */
function parseWebUrl(input, { assumeHttps = false } = {}) {
  if (typeof input !== "string") return null;
  let candidate = input.trim();
  if (!candidate) return null;
  if (assumeHttps && !/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `https://${candidate}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return host ? { url, host } : null;
}

/** True for localhost, private or reserved IPs, IPv6 literals, single-label names and reserved TLDs. */
function isLocalHost(host) {
  return host.startsWith("[") || !host.includes(".") || LOCAL_TLD_RE.test(host) || isPrivateIpv4(host);
}

/**
 * Extracts a public hostname from a tab URL or typed input.
 * Returns null for browser pages and anything local, so private names are never sent to the API.
 */
export function extractHostname(input) {
  const parsed = parseWebUrl(input, { assumeHttps: true });
  return parsed && !isLocalHost(parsed.host) ? parsed.host : null;
}

/**
 * Extracts a local or staging host (localhost, .local, .test, private IP) from a tab URL.
 * These sites are inspected in the browser only.
 */
export function extractLocalDevHost(input) {
  const parsed = parseWebUrl(input);
  if (!parsed || !isLocalHost(parsed.host)) return null;
  return { host: parsed.host, label: parsed.url.host, origin: parsed.url.origin };
}

export function stripWww(host) {
  return String(host || "").toLowerCase().replace(/^www\./, "");
}

/** Match pattern covering a site and its subdomains, for an optional per-site permission request. */
export function siteMatchPattern(host) {
  const clean = stripWww(host);
  if (!clean) return null;
  return IPV4_RE.test(clean) || clean.startsWith("[") || !clean.includes(".")
    ? `*://${clean}/*`
    : `*://*.${clean}/*`;
}

/** True when the browser would send this cookie to the host. */
export function cookieAppliesToHost(cookie, host) {
  const domain = String(cookie?.domain || "").toLowerCase();
  const target = String(host || "").toLowerCase();
  if (!domain || !target) return false;
  const bare = domain.replace(/^\./, "");
  if (bare === target) return true;
  return !cookie.hostOnly && target.endsWith(`.${bare}`);
}

/** URL that cookies.remove() needs to address one cookie. */
export function cookieRemovalUrl(cookie, fallbackHost = "") {
  const host = String(cookie?.domain || fallbackHost).replace(/^\./, "");
  return `${cookie?.secure ? "https" : "http"}://${host}${cookie?.path || "/"}`;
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
  return `https://changemyhost.com/audit/?site=${encodeURIComponent(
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

// Hosts covered by the website's renewal index. Prices stay on the website: they change more often
// than an extension can be reviewed and updated.
const RENEWAL_INDEX_URL = "https://changemyhost.com/tools/hosting-renewal-index/";
const RENEWAL_INDEX_HOSTS = [
  { name: "IONOS", match: ["ionos", "1&1"] },
  { name: "SiteGround", match: ["siteground"] },
  { name: "Bluehost", match: ["bluehost"] },
  { name: "DreamHost", match: ["dreamhost"] },
  { name: "Hostinger", match: ["hostinger"] },
  { name: "HostGator", match: ["hostgator"] },
  { name: "Namecheap", match: ["namecheap"] },
  { name: "GoDaddy", match: ["godaddy"] },
];

/**
 * Extracts unique valid public hostnames from open browser tab URLs and builds a Bulk Agency Scanner link.
 */
export function buildBulkAuditUrl(tabUrls, max = 25) {
  const cap = Math.max(1, Number(max) || 25);
  const unique = new Map();
  for (const raw of Array.isArray(tabUrls) ? tabUrls : []) {
    const host = extractHostname(raw);
    if (host && !unique.has(stripWww(host))) unique.set(stripWww(host), host);
  }
  const domains = [...unique.values()].slice(0, cap);

  if (!domains.length) {
    return { url: null, domains: [], truncated: false };
  }

  return {
    url: `https://changemyhost.com/tools/bulk-audit/?sites=${encodeURIComponent(domains.join(","))}`,
    domains,
    truncated: unique.size > cap,
  };
}

/**
 * Returns one dismissible moving tip when the host is in the renewal index or the site is slow or
 * graded below B. Returns null otherwise.
 */
export function computeRenewalOpportunity(report, gradeInfo) {
  if (!report?.domain || !gradeInfo?.grade) return null;
  const lowerHost = (report.host?.name || "").toLowerCase();
  if (stripWww(report.domain) === "changemyhost.com" || /change ?my ?host/.test(lowerHost)) return null;

  const ctaUrl = quoteUrl(report.domain);
  const known = RENEWAL_INDEX_HOSTS.find((h) => h.match.some((tok) => lowerHost.includes(tok)));
  if (known) {
    return {
      badge: known.name,
      headline: `Check your ${known.name} renewal price`,
      detail: "Intro prices often rise at renewal. Compare current intro and renewal prices before you renew.",
      ctaLabel: "See renewal prices",
      ctaUrl: RENEWAL_INDEX_URL,
    };
  }

  const ttfbMs = typeof report.speed?.ms === "number" ? report.speed.ms : 0;
  if (gradeInfo.score >= 75 && ttfbMs <= 600) return null;
  return {
    badge: ttfbMs > 600 ? `${ttfbMs} ms TTFB` : `Grade ${gradeInfo.grade}`,
    headline: "Better hosting could raise this score",
    detail: "Slow responses and missing security headers are usually fixed at the host.",
    ctaLabel: "Get a free moving plan",
    ctaUrl,
  };
}

export function quoteUrl(domain) {
  return `https://changemyhost.com/contact/?website=${encodeURIComponent(domain || "")}&from=extension`;
}
