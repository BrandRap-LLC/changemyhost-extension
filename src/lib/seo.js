import { addUnique, csvCell, mdCell } from "./util.js";

const TRACKING_PARAM_RE = /^(?:utm_\w+|gclid|gbraid|wbraid|fbclid|msclkid|mc_cid|mc_eid|_ga|_gl)$/i;

function hasDirective(value, names) {
  const tokens = String(value || "").toLowerCase().split(/[\s,:]+/);
  return names.some((name) => tokens.includes(name));
}

/** A 200 that is really an HTML page (common on single-page apps) is not a robots.txt or sitemap. */
function fileFound(file) {
  return file?.status === 200 && !file.isHtml;
}

function fileDetail(file, missing) {
  if (fileFound(file)) return "200 OK";
  if (file?.status === 200) return "Returns a web page, not a file";
  if (!file?.status) return "Could not be checked";
  return file.status === 404 ? missing : `HTTP ${file.status}`;
}

/** Compares URLs the way a search engine would: no hash, trailing slash, or campaign parameters. */
function normalizeCanonicalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const u = new URL(rawUrl.trim());
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAM_RE.test(key)) u.searchParams.delete(key);
    }
    return `${u.origin}${u.pathname.replace(/\/+$/, "") || "/"}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function collectSchemaTypes(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaTypes(item, out);
    return;
  }
  const typeVal = node["@type"];
  if (typeof typeVal === "string") addUnique(out, typeVal);
  else if (Array.isArray(typeVal)) {
    for (const t of typeVal) if (typeof t === "string") addUnique(out, t);
  }
  if (Array.isArray(node["@graph"])) collectSchemaTypes(node["@graph"], out);
}

/**
 * Evaluates SEO/launch guardrails, robots.txt/sitemap/llms.txt files, JSON-LD schema, and OG tags.
 */
export function analyzeSiteAudit(snapshot = {}, siteFiles = {}) {
  const guardrails = [];
  const criticalTraps = [];

  const robotsMeta = [snapshot?.robots, snapshot?.googlebot].filter(Boolean).join(", ");
  if (hasDirective(robotsMeta, ["noindex", "none"])) {
    guardrails.push({ id: "indexability", label: "Indexability", status: "risk", detail: "Meta robots has noindex" });
    criticalTraps.push("Meta robots contains noindex — search engines cannot index this page.");
  } else if (hasDirective(robotsMeta, ["nofollow"])) {
    guardrails.push({ id: "indexability", label: "Indexability", status: "warn", detail: "Meta robots has nofollow" });
  } else {
    guardrails.push({ id: "indexability", label: "Indexability", status: "ok", detail: "Indexable" });
  }

  const robots = siteFiles?.robotsTxt;
  if (fileFound(robots) && !evaluateRobotsTxtForPath(robots.text, "/").allowed) {
    guardrails.push({ id: "robots-txt", label: "robots.txt", status: "risk", detail: "Blocks the home page" });
    criticalTraps.push("robots.txt blocks search engines from the home page — remove the rule before launch.");
  } else {
    guardrails.push({
      id: "robots-txt",
      label: "robots.txt",
      status: fileFound(robots) ? "ok" : "warn",
      detail: fileDetail(robots, "Not found"),
    });
  }

  const canonRaw = String(snapshot?.canonical || "").trim();
  const canonicalOk = canonRaw && normalizeCanonicalUrl(canonRaw) === normalizeCanonicalUrl(snapshot?.url);
  guardrails.push({
    id: "canonical",
    label: "Canonical",
    status: canonicalOk ? "ok" : "warn",
    detail: !canonRaw ? "Missing canonical link" : canonicalOk ? "Self-referencing" : "Points to different URL",
  });

  // A sitemap can live anywhere robots.txt says, so a missing /sitemap.xml is fine then.
  const sitemapListed = fileFound(robots) && /^[ \t]*sitemap[ \t]*:/im.test(robots.text || "");
  guardrails.push({
    id: "sitemap-xml",
    label: "Sitemap",
    status: fileFound(siteFiles?.sitemapXml) || sitemapListed ? "ok" : "warn",
    detail: fileFound(siteFiles?.sitemapXml)
      ? "200 OK"
      : sitemapListed
        ? "Listed in robots.txt"
        : fileDetail(siteFiles?.sitemapXml, "Missing (404)"),
  });

  guardrails.push({
    id: "llms-txt",
    label: "llms.txt",
    status: fileFound(siteFiles?.llmsTxt) ? "ok" : "warn",
    detail: fileFound(siteFiles?.llmsTxt) ? "200 OK" : `${fileDetail(siteFiles?.llmsTxt, "Not found")} (optional)`,
  });

  const titleLen = String(snapshot?.title || "").trim().length;
  guardrails.push({
    id: "title",
    label: "Title tag",
    status: titleLen >= 30 && titleLen <= 65 ? "ok" : "warn",
    detail: titleLen === 0 ? "Missing title" : titleLen >= 30 && titleLen <= 65 ? `${titleLen} chars` : `${titleLen} chars (aim 30–65)`,
  });

  const descLen = String(snapshot?.description || "").trim().length;
  guardrails.push({
    id: "meta-desc",
    label: "Meta description",
    status: descLen >= 70 && descLen <= 160 ? "ok" : "warn",
    detail: descLen === 0 ? "Missing description" : descLen >= 70 && descLen <= 160 ? `${descLen} chars` : `${descLen} chars (aim 70–160)`,
  });

  const h1Count = Number(snapshot?.h1Count ?? 0);
  guardrails.push({
    id: "h1",
    label: "H1 heading",
    status: h1Count === 1 ? "ok" : "warn",
    detail: h1Count === 1 ? "1 H1" : h1Count === 0 ? "Missing H1" : `${h1Count} H1 tags`,
  });

  const schemaTypes = [];
  let invalidJsonLdCount = 0;
  for (const raw of Array.isArray(snapshot?.jsonLdRaw) ? snapshot.jsonLdRaw : []) {
    try {
      collectSchemaTypes(JSON.parse(raw), schemaTypes);
    } catch {
      invalidJsonLdCount += 1;
    }
  }

  return {
    guardrails,
    schemaTypes,
    invalidJsonLdCount,
    social: {
      ogTitle: Boolean(String(snapshot?.ogTitle || "").trim()),
      ogImage: Boolean(String(snapshot?.ogImage || "").trim()),
    },
    criticalTraps,
  };
}

/**
 * Analyzes SERP preview, H1-H6 heading hierarchy, links, and images.
 */
export function analyzePageSeo(snapshot = {}) {
  const headings = Array.isArray(snapshot?.headings) ? snapshot.headings.slice(0, 80) : [];
  const counts = { H1: 0, H2: 0, H3: 0, H4: 0, H5: 0, H6: 0 };
  const skippedLevels = [];
  let prevNum = 0;

  for (const h of headings) {
    const tag = String(h?.tag || "").toUpperCase();
    if (tag in counts) counts[tag] += 1;
    const num = Number(tag.slice(1));
    if (num >= 1 && num <= 6) {
      if (prevNum > 0 && num - prevNum > 1) {
        addUnique(skippedLevels, `H${prevNum} → H${num}`);
      }
      prevNum = num;
    }
  }

  let pageHost = "";
  try {
    pageHost = new URL(snapshot?.url || "").hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    pageHost = "";
  }

  let internal = 0;
  let external = 0;
  const links = Array.isArray(snapshot?.links) ? snapshot.links : [];
  for (const l of links) {
    const href = String(l?.href || "").trim();
    if (!href || href.startsWith("#") || /^javascript:|^mailto:|^tel:/i.test(href)) continue;
    try {
      const targetHost = new URL(href, snapshot?.url || "https://example.com").hostname.toLowerCase().replace(/^www\./, "");
      if (pageHost && targetHost === pageHost) internal += 1;
      else external += 1;
    } catch {
      // Ignore invalid links.
    }
  }

  const images = Array.isArray(snapshot?.images) ? snapshot.images : [];
  let missingAlt = 0;
  for (const img of images) {
    // alt="" is the correct markup for a decorative image, so only an absent attribute counts.
    if (img?.alt === null || img?.alt === undefined) missingAlt += 1;
  }

  const wordCount = Math.max(0, Number(snapshot?.wordCount ?? 0));

  return {
    serp: {
      title: String(snapshot?.title || "").trim() || "(Missing title)",
      description: String(snapshot?.description || "").trim() || "(Missing meta description)",
      url: String(snapshot?.url || "").trim(),
    },
    counts,
    outline: headings.slice(0, 40),
    skippedLevels,
    links: { total: internal + external, internal, external },
    images: { total: images.length, missingAlt },
    wordCount,
  };
}

/**
 * Matches one robots.txt path rule. "*" is any run of characters and a final "$" anchors the end.
 * Scans left to right without a RegExp: rules come from the inspected site, and a hostile pattern
 * could otherwise freeze the popup.
 */
function robotsRuleMatches(pattern, targetPath) {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!targetPath.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  for (let i = 1; i < parts.length; i += 1) {
    const isLast = i === parts.length - 1;
    if (isLast && anchored) {
      return targetPath.length - parts[i].length >= pos && targetPath.endsWith(parts[i]);
    }
    const found = targetPath.indexOf(parts[i], pos);
    if (found === -1) return false;
    pos = found + parts[i].length;
  }
  return !anchored || pos === targetPath.length;
}

/**
 * Evaluates robots.txt Allow/Disallow rules for a specific URL path using RFC 9309 longest match.
 */
export function evaluateRobotsTxtForPath(robotsText = "", urlPath = "/") {
  const pathClean = String(urlPath || "/").startsWith("/") ? String(urlPath || "/") : `/${urlPath}`;
  if (!robotsText || typeof robotsText !== "string") {
    return { allowed: true, matchedRule: null, agent: null };
  }

  // Rules per crawler. Consecutive User-agent lines share the rules that follow; any rule ends the
  // list, including an empty "Disallow:" (which allows everything).
  const groups = new Map();
  let agents = [];
  let collectingAgents = false;
  for (const rawLine of robotsText.split(/\r\n|\r|\n/)) {
    const line = rawLine.split("#")[0];
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (directive === "user-agent") {
      if (!collectingAgents) agents = [];
      collectingAgents = true;
      const agent = value.toLowerCase().split("/")[0].trim();
      agents.push(agent);
      if (!groups.has(agent)) groups.set(agent, []);
    } else if (directive === "allow" || directive === "disallow") {
      collectingAgents = false;
      if (!value) continue;
      for (const agent of agents) groups.get(agent).push({ type: directive, path: value });
    }
  }

  const selectedAgent = groups.has("googlebot") ? "googlebot" : groups.has("*") ? "*" : null;
  if (!selectedAgent) return { allowed: true, matchedRule: null, agent: null };

  let best = null;
  for (const rule of groups.get(selectedAgent)) {
    if (!robotsRuleMatches(rule.path, pathClean)) continue;
    const specificity = rule.path.length;
    if (
      !best ||
      specificity > best.specificity ||
      (specificity === best.specificity && rule.type === "allow")
    ) {
      best = { ...rule, specificity };
    }
  }

  if (!best) return { allowed: true, matchedRule: null, agent: selectedAgent };
  return {
    allowed: best.type !== "disallow",
    matchedRule: `${best.type === "allow" ? "Allow" : "Disallow"}: ${best.path}`,
    agent: selectedAgent,
  };
}

/**
 * True when X-Robots-Tag stops Google indexing. A directive may be scoped to one crawler
 * ("bingbot: noindex"), which then says nothing about Google.
 */
function xRobotsBlocks(headerValue) {
  let agent = "";
  for (const part of String(headerValue || "").toLowerCase().split(",")) {
    const scoped = part.match(/^\s*([a-z][\w-]*)\s*:\s*(.*)$/);
    const isDirective = scoped && /^(?:unavailable_after|max-snippet|max-image-preview|max-video-preview)$/.test(scoped[1]);
    if (scoped && !isDirective) agent = scoped[1];
    const directive = (scoped && !isDirective ? scoped[2] : part).trim();
    if ((!agent || agent === "googlebot") && (directive === "noindex" || directive === "none")) return true;
  }
  return false;
}

/**
 * Computes full indexability status across Meta Robots, HTTP X-Robots-Tag, robots.txt path rules, and Canonical.
 */
export function analyzeIndexability(snapshot = {}, robotsTxt = {}, liveHeaders = null) {
  const metaRobots = String(snapshot?.robots || "").trim();
  const metaGooglebot = String(snapshot?.googlebot || "").trim();
  const combinedMeta = [metaRobots, metaGooglebot].filter(Boolean).join(", ");
  const metaBlocked = hasDirective(combinedMeta, ["noindex", "none"]);

  const headerEntries = Array.isArray(liveHeaders?.all) ? liveHeaders.all : [];
  const xRobotsTag = headerEntries
    .filter(([k]) => String(k).toLowerCase() === "x-robots-tag")
    .map(([, v]) => String(v).trim())
    .join(", ");
  const headerBlocked = xRobotsBlocks(xRobotsTag);

  const pageUrl = String(snapshot?.url || "").trim().split("#")[0];
  let pageOrigin = "https://example.com";
  let pagePath = "/";
  let pageDomain = "";
  try {
    const parsed = new URL(pageUrl || "https://example.com/");
    pageOrigin = parsed.origin;
    pagePath = `${parsed.pathname}${parsed.search}` || "/";
    pageDomain = parsed.hostname;
  } catch {
    pagePath = "/";
  }

  const robotsEval =
    fileFound(robotsTxt) && robotsTxt.text
      ? evaluateRobotsTxtForPath(robotsTxt.text, pagePath)
      : { allowed: true, matchedRule: null, agent: null };

  const canonicalRaw = String(snapshot?.canonical || "").trim();
  const pageNorm = normalizeCanonicalUrl(pageUrl);
  const canonicalNorm = normalizeCanonicalUrl(canonicalRaw);
  const canonicalMatches = !canonicalRaw ? null : pageNorm === canonicalNorm;

  const metaRefresh = String(snapshot?.metaRefresh || "").trim();
  const hreflangCount = Array.isArray(snapshot?.hreflangs) ? snapshot.hreflangs.length : 0;

  let canonicalDetail = !canonicalRaw
    ? "Missing rel=canonical"
    : canonicalMatches
      ? "Self-canonical ✓"
      : canonicalRaw;
  if (canonicalRaw && canonicalMatches === false && pageUrl) {
    try {
      const pu = new URL(pageUrl);
      const cu = new URL(canonicalRaw);
      if (pu.protocol !== cu.protocol || pu.hostname !== cu.hostname) {
        canonicalDetail = `Mismatch (${cu.protocol}//${cu.hostname})`;
      }
    } catch {
      // Keep raw URL string.
    }
  }

  const isBlocked = metaBlocked || headerBlocked || !robotsEval.allowed;
  const status = isBlocked
    ? "blocked"
    : canonicalMatches === false
      ? "canonicalized"
      : "indexable";

  const reasons = [];
  if (metaBlocked) reasons.push(`Meta tag (${combinedMeta})`);
  if (headerBlocked) reasons.push(`HTTP X-Robots-Tag (${xRobotsTag})`);
  if (!robotsEval.allowed) reasons.push(`robots.txt (${robotsEval.matchedRule})`);

  let summary = canonicalRaw
    ? "Search engines can index this page."
    : "Search engines can index this page. Add a canonical link to avoid duplicates.";
  if (status === "blocked") {
    summary = `Blocked from indexing by ${reasons.join(" + ")}.`;
  } else if (status === "canonicalized") {
    summary = `Canonical points to another URL (${canonicalRaw}).`;
  }

  const signals = [
    {
      id: "meta-robots",
      label: "Meta robots",
      value: combinedMeta || "index, follow (default)",
      status: metaBlocked ? "risk" : "ok",
    },
    {
      id: "x-robots-tag",
      label: "HTTP X-Robots-Tag",
      value: xRobotsTag || "Not sent",
      status: headerBlocked ? "risk" : "ok",
    },
    {
      id: "robots-path",
      label: "robots.txt path",
      value:
        fileFound(robotsTxt)
          ? robotsEval.allowed
            ? robotsEval.matchedRule
              ? `Allowed (${robotsEval.matchedRule})`
              : `Allowed (${pagePath})`
            : `Blocked (${robotsEval.matchedRule})`
          : robotsTxt?.status ? "No robots.txt (allowed)" : "Could not be checked",
      status: robotsEval.allowed ? "ok" : "risk",
    },
    {
      id: "canonical",
      label: "Canonical",
      value: canonicalDetail,
      status: !canonicalRaw ? "warn" : canonicalMatches ? "ok" : "warn",
    },
  ];
  if (metaRefresh) {
    signals.push({
      id: "meta-refresh",
      label: "Meta refresh",
      value: metaRefresh.slice(0, 48),
      status: "warn",
    });
  }
  if (hreflangCount > 0) {
    signals.push({
      id: "hreflang",
      label: "Hreflang tags",
      value: `${hreflangCount} alternate locale${hreflangCount === 1 ? "" : "s"}`,
      status: "ok",
    });
  }

  const cleanDomain = pageDomain.replace(/^www\./, "");
  return {
    status,
    badge:
      status === "blocked"
        ? "BLOCKED"
        : status === "canonicalized"
          ? "CANONICALIZED"
          : "INDEXABLE",
    summary,
    signals,
    links: {
      googleUrlIndex: `https://www.google.com/search?q=${encodeURIComponent(`site:${pageUrl.split("?")[0] || `https://${cleanDomain}/`}`)}`,
      googleDomainIndex: `https://www.google.com/search?q=${encodeURIComponent(`site:${cleanDomain}`)}`,
      richResults: `https://search.google.com/test/rich-results?url=${encodeURIComponent(pageUrl || `https://${cleanDomain}/`)}`,
      wayback: `https://web.archive.org/web/*/${pageUrl || `https://${cleanDomain}/`}`,
      robotsTxtUrl: `${pageOrigin}/robots.txt`,
      sitemapXmlUrl: `${pageOrigin}/sitemap.xml`,
    },
  };
}

function normalizeComparableUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return { full: "", pathKey: "" };
  try {
    const u = new URL(rawUrl.trim());
    const pathname = u.pathname === "/" ? "/" : u.pathname.replace(/\/+$/, "");
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return {
      full: `${u.protocol}//${host}${pathname}${u.search}`,
      pathKey: `${host}${pathname}`,
    };
  } catch {
    const cleaned = rawUrl.trim().toLowerCase().replace(/\/+$/, "");
    return { full: cleaned, pathKey: cleaned };
  }
}

/**
 * Parses an XML sitemap (<urlset> or <sitemapindex>), extracts counts & sample URLs, and checks whether currentUrl is listed.
 */
export function parseSitemapXml(xmlText = "", currentUrl = "") {
  const raw = String(xmlText || "").trim();
  if (!/<(?:[\w-]+:)?(?:sitemapindex|urlset|loc)\b/i.test(raw)) {
    return { kind: "unknown", count: 0, containsCurrentUrl: currentUrl ? false : null };
  }

  const isIndex = /<(?:[\w-]+:)?sitemapindex\b/i.test(raw);
  const isUrlset = /<(?:[\w-]+:)?urlset\b/i.test(raw);
  const kind = isIndex ? "index" : isUrlset ? "urlset" : "unknown";

  const locs = [];
  // No lazy "anything until the closing tag" here: on a malformed file that scan is quadratic.
  for (const match of raw.matchAll(/<(?:[\w-]+:)?loc(?:\s[^<>]*)?>\s*(?:<!\[CDATA\[)?([^<]*)/gi)) {
    const val = match[1].replace(/\]\]>$/, "").replace(/&#38;|&#x26;|&amp;/gi, "&").trim();
    if (val) locs.push(val);
  }

  let containsCurrentUrl = null;
  if (currentUrl && kind === "urlset") {
    const target = normalizeComparableUrl(currentUrl);
    containsCurrentUrl = locs.some((loc) => {
      const candidate = normalizeComparableUrl(loc);
      return candidate.full === target.full || candidate.pathKey === target.pathKey;
    });
  } else if (currentUrl && kind === "unknown" && locs.length > 0) {
    const target = normalizeComparableUrl(currentUrl);
    containsCurrentUrl = locs.some((loc) => normalizeComparableUrl(loc).pathKey === target.pathKey);
  }

  return {
    kind,
    count: locs.length,
    containsCurrentUrl,
  };
}

/**
 * Evaluates Open Graph & Twitter/X share metadata for a live social card preview.
 */
export function evaluateSocialPreview(snapshot = {}) {
  const title = String(snapshot?.ogTitle || snapshot?.twitterTitle || snapshot?.title || "").trim();
  const description = String(snapshot?.ogDesc || snapshot?.twitterDesc || snapshot?.description || "").trim();
  const rawImage = String(snapshot?.ogImage || snapshot?.twitterImage || "").trim();
  const card = String(snapshot?.twitterCard || "").trim() || (rawImage ? "summary_large_image" : "summary");

  let domain = "example.com";
  try {
    if (snapshot?.url) domain = new URL(snapshot.url).hostname.replace(/^www\./i, "");
  } catch {
    // Keep fallback domain.
  }

  let image = "";
  if (rawImage) {
    try {
      image = snapshot?.url ? new URL(rawImage, snapshot.url).href : rawImage;
    } catch {
      image = rawImage;
    }
  }

  const warnings = [];
  if (!String(snapshot?.ogTitle || "").trim()) warnings.push("Missing og:title");
  if (!rawImage) warnings.push("Missing og:image");
  if (title.length > 70) warnings.push(`Title long (${title.length} chars > 70)`);
  if (description.length > 160) warnings.push(`Desc long (${description.length} chars > 160)`);

  return {
    domain,
    title: title || "(No share title found)",
    description: description || "No og:description or meta description found.",
    image,
    card,
    warnings,
  };
}

/**
 * Formats checked internal broken or redirected links as Markdown or RFC-4180 CSV.
 */
export function formatBrokenLinksExport(items = [], domain = "", format = "md") {
  const list = Array.isArray(items) ? items : [];
  if (format === "csv") {
    const rows = ["status,url,text"];
    for (const item of list) {
      rows.push([item?.status, item?.url, item?.text].map(csvCell).join(","));
    }
    return rows.join("\n");
  }

  const header = domain ? `# Link Audit: ${domain}` : "# Link Audit";
  const lines = [header, "", "| Status | URL | Link Text |", "| --- | --- | --- |"];
  for (const item of list) {
    const url = mdCell(item?.url).replace(/`/g, "%60");
    lines.push(`| ${item?.status ?? "ERR"} | \`${url}\` | ${mdCell(item?.text) || "—"} |`);
  }
  return lines.join("\n");
}
