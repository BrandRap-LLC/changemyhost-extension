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

const SHARED_HOST_MAIL_RE = /cpanel|godaddy|bluehost|hostgator|siteground|dreamhost|ionos|namecheap|hostinger/i;
const OWN_HOST_MAIL_RE = /own or their web host/i;
const HOST_MAIL_RE = /own or their web host|cpanel|godaddy|bluehost|hostgator|siteground|dreamhost|ionos|namecheap|hostinger/i;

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
 * Extracts a local/staging dev host target (localhost, .local, .test, private IP) for offline local inspection.
 * Returns null for browser-internal protocols or public hosts.
 */
export function extractLocalDevHost(input) {
  if (!input || typeof input !== "string") return null;
  let parsed;
  try {
    parsed = new URL(input.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  const isLocal =
    PRIVATE_HOST_RE.test(host) ||
    /\.(?:local|localhost|internal|lan|test)$/i.test(host) ||
    !host.includes(".");
  if (!isLocal) return null;
  return {
    host,
    label: parsed.host,
    origin: parsed.origin,
  };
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
    reasons.push("Mixed HTTP/HTTPS content");
  }
  for (const issue of liveTabInfo?.tracking?.qaIssues ?? []) {
    score -= issue.points;
    reasons.push(issue.label);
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

function addUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

/**
 * Detects frontend frameworks, CMS platforms, analytics/pixels, and common SaaS integrations
 * from a live page DOM snapshot without fetching any external third-party hosts.
 */
export function detectTechAndPixels(snapshot = {}) {
  const urls = Array.isArray(snapshot?.urls) ? snapshot.urls : [];
  const globals = new Set(Array.isArray(snapshot?.globals) ? snapshot.globals : []);
  const hints = new Set(Array.isArray(snapshot?.htmlHints) ? snapshot.htmlHints : []);
  const gen = String(snapshot?.metaGenerator || "").toLowerCase();
  const joined = urls.join("\n");

  const frameworks = [];
  const analytics = [];
  const services = [];

  if (globals.has("__NEXT_DATA__") || /\/_next\/static\//i.test(joined) || hints.has("next")) addUnique(frameworks, "Next.js");
  if (globals.has("__NUXT__") || /\/_nuxt\//i.test(joined)) addUnique(frameworks, "Nuxt");
  if (/astro/i.test(gen) || /\/_astro\//i.test(joined) || hints.has("astro")) addUnique(frameworks, "Astro");
  if (globals.has("__remixContext")) addUnique(frameworks, "Remix");
  if (globals.has("React") || hints.has("react") || frameworks.includes("Next.js") || frameworks.includes("Remix")) addUnique(frameworks, "React");
  if (globals.has("Vue") || hints.has("vue") || frameworks.includes("Nuxt")) addUnique(frameworks, "Vue");
  if (hints.has("svelte") || /svelte/i.test(joined)) addUnique(frameworks, "Svelte");
  if (hints.has("ng") || globals.has("ng")) addUnique(frameworks, "Angular");
  if (/wordpress/i.test(gen) || /\/wp-content\//i.test(joined) || /\/wp-includes\//i.test(joined)) addUnique(frameworks, "WordPress");
  if (/woocommerce/i.test(gen) || /\/wp-content\/plugins\/woocommerce\//i.test(joined) || hints.has("woocommerce")) addUnique(frameworks, "WooCommerce");
  if (/\/wp-content\/plugins\/elementor\//i.test(joined) || hints.has("elementor")) addUnique(frameworks, "Elementor");
  if (/\/themes\/Divi\//i.test(joined)) addUnique(frameworks, "Divi");
  if (/\/wp-content\/plugins\/wp-rocket\//i.test(joined) || /wp-rocket/i.test(joined)) addUnique(frameworks, "WP Rocket");
  if (/yoast/i.test(gen) || /yoast/i.test(joined)) addUnique(frameworks, "Yoast SEO");
  if (/rank-math/i.test(gen) || /rank-math/i.test(joined)) addUnique(frameworks, "Rank Math");
  if (/litespeed/i.test(joined)) addUnique(frameworks, "LiteSpeed Cache");
  if (globals.has("Shopify") || /cdn\.shopify\.com/i.test(joined)) addUnique(frameworks, "Shopify");
  if (/webflow/i.test(gen) || hints.has("webflow") || /website-files\.com/i.test(joined)) addUnique(frameworks, "Webflow");
  if (/wix\.com/i.test(gen) || /static\.wixstatic\.com/i.test(joined)) addUnique(frameworks, "Wix");
  if (/squarespace/i.test(gen) || /squarespace\.com/i.test(joined)) addUnique(frameworks, "Squarespace");
  if (hints.has("tailwind") || /tailwind/i.test(joined)) addUnique(frameworks, "Tailwind CSS");
  if (hints.has("bootstrap") || /bootstrap(\.min)?\.(css|js)/i.test(joined)) addUnique(frameworks, "Bootstrap");
  if (globals.has("Alpine") || hints.has("alpine") || /alpinejs/i.test(joined)) addUnique(frameworks, "Alpine.js");
  if (globals.has("htmx") || hints.has("htmx") || /htmx\.org/i.test(joined)) addUnique(frameworks, "HTMX");
  if (globals.has("gsap") || /gsap(\.min)?\.js/i.test(joined)) addUnique(frameworks, "GSAP");
  if (globals.has("jQuery") || /jquery([.-]\d|\b)/i.test(joined)) addUnique(frameworks, "jQuery");
  if (/fonts\.googleapis\.com/i.test(joined)) addUnique(frameworks, "Google Fonts");
  if (/use\.typekit\.net/i.test(joined)) addUnique(frameworks, "Adobe Fonts");
  if (/fontawesome|font-awesome|kit\.fontawesome\.com/i.test(joined)) addUnique(frameworks, "Font Awesome");

  const gtmMatch = joined.match(/GTM-[A-Z0-9]{4,10}/);
  if (gtmMatch || /googletagmanager\.com\/gtm\.js/i.test(joined) || globals.has("google_tag_manager")) {
    addUnique(analytics, gtmMatch ? `Google Tag Manager (${gtmMatch[0]})` : "Google Tag Manager");
  }
  const ga4Match = joined.match(/\bG-[A-Z0-9]{6,12}\b/);
  if (ga4Match || /googletagmanager\.com\/gtag\/js|google-analytics\.com/i.test(joined)) {
    addUnique(analytics, ga4Match ? `GA4 (${ga4Match[0]})` : "GA4");
  }
  if (/connect\.facebook\.net\/.*fbevents\.js/i.test(joined) || globals.has("fbq")) addUnique(analytics, "Meta Pixel");
  if (/posthog\.com|i\.posthog\.com/i.test(joined) || globals.has("posthog")) addUnique(analytics, "PostHog");
  if (/plausible\.io\/js\//i.test(joined) || globals.has("plausible")) addUnique(analytics, "Plausible");
  if (/cdn\.usefathom\.com/i.test(joined) || globals.has("fathom")) addUnique(analytics, "Fathom");
  if (/static\.hotjar\.com/i.test(joined) || globals.has("hj")) addUnique(analytics, "Hotjar");
  if (/clarity\.ms\/tag\//i.test(joined) || globals.has("clarity")) addUnique(analytics, "Microsoft Clarity");
  if (/static\.cloudflareinsights\.com/i.test(joined)) addUnique(analytics, "Cloudflare Insights");
  if (/cdn\.segment\.com/i.test(joined) || globals.has("analytics")) addUnique(analytics, "Segment");
  if (/cdn\.mxpnl\.com|mixpanel/i.test(joined) || globals.has("mixpanel")) addUnique(analytics, "Mixpanel");

  if (/js\.stripe\.com/i.test(joined) || globals.has("Stripe")) addUnique(services, "Stripe");
  if (/challenges\.cloudflare\.com\/turnstile/i.test(joined) || globals.has("turnstile")) addUnique(services, "Cloudflare Turnstile");
  if (/google\.com\/recaptcha|gstatic\.com\/recaptcha/i.test(joined) || globals.has("grecaptcha")) addUnique(services, "reCAPTCHA");
  if (/js\.hs-scripts\.com|hsforms\.net/i.test(joined)) addUnique(services, "HubSpot");
  if (/widget\.intercom\.io/i.test(joined) || globals.has("Intercom")) addUnique(services, "Intercom");
  if (/static\.klaviyo\.com/i.test(joined) || globals.has("klaviyo")) addUnique(services, "Klaviyo");
  if (/browser\.sentry-cdn\.com|sentry\.io/i.test(joined) || globals.has("__SENTRY__")) addUnique(services, "Sentry");
  if (/client\.crisp\.chat/i.test(joined) || globals.has("$crisp")) addUnique(services, "Crisp");
  if (/static\.zdassets\.com|zendesk/i.test(joined) || globals.has("zE")) addUnique(services, "Zendesk");
  if (/chimpstatic\.com|list-manage\.com/i.test(joined)) addUnique(services, "Mailchimp");
  if (/embed\.typeform\.com/i.test(joined)) addUnique(services, "Typeform");
  if (/assets\.calendly\.com/i.test(joined) || globals.has("Calendly")) addUnique(services, "Calendly");
  if (/app\.cal\.com|cal\.com\/embed/i.test(joined) || globals.has("Cal")) addUnique(services, "Cal.com");

  return { frameworks, analytics, services };
}

function robotsBlocksAll(text) {
  if (!text || typeof text !== "string") return false;
  let inStar = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const ua = line.match(/^user-agent\s*:\s*(.+)$/i);
    if (ua) {
      inStar = ua[1].trim() === "*";
      continue;
    }
    if (inStar && /^disallow\s*:\s*\/\s*$/i.test(line)) {
      return true;
    }
  }
  return false;
}

function normalizeUrlTarget(raw) {
  if (!raw || typeof raw !== "string") return "";
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${host}${path}`;
  } catch {
    return "";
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

  const robotsMeta = String(snapshot?.robots || "").toLowerCase();
  if (robotsMeta.includes("noindex")) {
    guardrails.push({ id: "indexability", label: "Indexability", status: "risk", detail: "Meta robots has noindex" });
    criticalTraps.push("Meta robots contains noindex — search engines cannot index this page.");
  } else if (robotsMeta.includes("nofollow")) {
    guardrails.push({ id: "indexability", label: "Indexability", status: "warn", detail: "Meta robots has nofollow" });
  } else {
    guardrails.push({ id: "indexability", label: "Indexability", status: "ok", detail: "Indexable" });
  }

  const robotsStatus = siteFiles?.robotsTxt?.status;
  const robotsText = siteFiles?.robotsTxt?.text || "";
  if (robotsStatus === 200 && robotsBlocksAll(robotsText)) {
    guardrails.push({ id: "robots-txt", label: "robots.txt", status: "risk", detail: "Blocks all (Disallow: /)" });
    criticalTraps.push("robots.txt blocks all crawlers (User-agent: * / Disallow: /) — remove before launch.");
  } else if (robotsStatus === 200) {
    guardrails.push({ id: "robots-txt", label: "robots.txt", status: "ok", detail: "200 OK" });
  } else {
    guardrails.push({ id: "robots-txt", label: "robots.txt", status: "warn", detail: robotsStatus ? `HTTP ${robotsStatus}` : "Unavailable" });
  }

  const pageNorm = normalizeUrlTarget(snapshot?.url);
  const canonRaw = String(snapshot?.canonical || "").trim();
  const canonNorm = canonRaw ? normalizeUrlTarget(canonRaw) : "";
  if (!canonRaw) {
    guardrails.push({ id: "canonical", label: "Canonical", status: "warn", detail: "Missing canonical link" });
  } else if (pageNorm && canonNorm && pageNorm !== canonNorm) {
    guardrails.push({ id: "canonical", label: "Canonical", status: "warn", detail: "Points to different URL" });
  } else {
    guardrails.push({ id: "canonical", label: "Canonical", status: "ok", detail: "Self-referencing" });
  }

  const sitemapStatus = siteFiles?.sitemapXml?.status;
  guardrails.push({
    id: "sitemap-xml",
    label: "sitemap.xml",
    status: sitemapStatus === 200 ? "ok" : "warn",
    detail: sitemapStatus === 200 ? "200 OK" : `Missing (${sitemapStatus || "n/a"})`,
  });

  const llmsStatus = siteFiles?.llmsTxt?.status;
  guardrails.push({
    id: "llms-txt",
    label: "llms.txt",
    status: llmsStatus === 200 ? "ok" : "warn",
    detail: llmsStatus === 200 ? "200 OK" : "Not found",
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

function collectMatches(text, regex, out) {
  if (!text) return;
  for (const m of text.match(regex) || []) addUnique(out, m);
}

function collectCaptureMatches(text, regex, out) {
  if (!text) return;
  const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) addUnique(out, m[1]);
  }
}

function isStandardGoogleTrackingHost(hostname) {
  const h = (hostname || "").toLowerCase();
  return (
    h === "googletagmanager.com" ||
    h.endsWith(".googletagmanager.com") ||
    h === "google-analytics.com" ||
    h.endsWith(".google-analytics.com") ||
    h === "googleadservices.com" ||
    h.endsWith(".googleadservices.com")
  );
}

const CONSENT_SIGNALS = ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"];

/**
 * Parses MAIN-world tracking signals: Google tag IDs, sGTM endpoints, paid pixels,
 * CMPs, window.dataLayer events, Consent Mode v2 state, and tracking QA issues.
 */
export function analyzeTracking(input = {}) {
  const urls = Array.isArray(input.urls) ? input.urls : [];
  const resourceUrls = Array.isArray(input.resourceUrls) ? input.resourceUrls : [];
  const gtmScriptUrls = Array.isArray(input.gtmScriptUrls) ? input.gtmScriptUrls : [];
  const inlineText = typeof input.inlineText === "string" ? input.inlineText : "";
  const dataLayer = Array.isArray(input.dataLayer) ? input.dataLayer : [];
  const runtime = input.runtime && typeof input.runtime === "object" ? input.runtime : {};

  const allUrls = [...urls, ...resourceUrls, ...gtmScriptUrls].filter((u) => typeof u === "string");
  const urlText = allUrls.join("\n");
  const combinedText = `${urlText}\n${inlineText}`;

  const gtmIds = [];
  for (const id of runtime.gtmIds || []) if (/^GTM-[A-Z0-9]{4,12}$/.test(id)) addUnique(gtmIds, id);
  collectMatches(combinedText, /\bGTM-[A-Z0-9]{4,12}\b/g, gtmIds);

  let gtmLoadCount = 0;
  for (const src of gtmScriptUrls) {
    if (typeof src === "string" && /gtm\.js\?id=GTM-/i.test(src)) gtmLoadCount += 1;
  }
  if (!gtmScriptUrls.length) {
    const seenRes = new Set();
    for (const u of allUrls) {
      if (/gtm\.js\?id=GTM-/i.test(u) && !seenRes.has(u)) {
        seenRes.add(u);
        gtmLoadCount += 1;
      }
    }
  }

  const sgtmHosts = [];
  for (const u of [...gtmScriptUrls, ...resourceUrls, ...urls]) {
    if (typeof u !== "string" || !/gtm\.js\?id=GTM-|\/g\/collect\b/i.test(u)) continue;
    try {
      const host = new URL(u).hostname.toLowerCase();
      if (host && !isStandardGoogleTrackingHost(host)) addUnique(sgtmHosts, host);
    } catch {
      // Ignore malformed URLs.
    }
  }

  const ga4Ids = [];
  const googleAdsIds = [];
  const floodlightIds = [];
  for (const id of runtime.gtmIds || []) {
    if (/^G-[A-Z0-9]{6,12}$/.test(id)) addUnique(ga4Ids, id);
    else if (/^AW-\d{6,12}$/.test(id)) addUnique(googleAdsIds, id);
    else if (/^DC-\d{5,12}$/.test(id)) addUnique(floodlightIds, id);
  }
  collectMatches(combinedText, /\bG-[A-Z0-9]{6,12}\b/g, ga4Ids);
  collectMatches(combinedText, /\bAW-\d{6,12}\b/g, googleAdsIds);
  collectMatches(combinedText, /\bDC-\d{5,12}\b/g, floodlightIds);

  const legacyUaIds = [];
  collectMatches(combinedText, /\bUA-\d{4,12}-\d{1,4}\b/g, legacyUaIds);

  const metaPixelIds = [];
  for (const id of runtime.metaPixelIds || []) if (/^\d{10,20}$/.test(String(id))) addUnique(metaPixelIds, String(id));
  collectCaptureMatches(urlText, /facebook\.com\/tr\/?\?[^#\n]*?\bid=(\d{10,20})/i, metaPixelIds);
  collectCaptureMatches(inlineText, /fbq\s*\(\s*['"]init['"]\s*,\s*['"](\d{10,20})['"]/i, metaPixelIds);

  const tiktokIds = [];
  for (const id of runtime.tiktokIds || []) if (id) addUnique(tiktokIds, String(id));
  collectCaptureMatches(urlText, /analytics\.tiktok\.com\/[^#\n]*?[?&]sdkid=([A-Z0-9]{10,30})/i, tiktokIds);
  collectCaptureMatches(inlineText, /ttq\.load\s*\(\s*['"]([A-Z0-9]{10,30})['"]/i, tiktokIds);

  const linkedinIds = [];
  for (const id of runtime.linkedinIds || []) if (/^\d{4,12}$/.test(String(id))) addUnique(linkedinIds, String(id));
  collectCaptureMatches(urlText, /px\.ads\.linkedin\.com\/[^#\n]*?[?&]pid=(\d{4,12})/i, linkedinIds);
  collectCaptureMatches(inlineText, /_linkedin_partner_id\s*=\s*['"]?(\d{4,12})['"]?/i, linkedinIds);

  const bingIds = [];
  for (const id of runtime.bingIds || []) if (/^\d{6,12}$/.test(String(id))) addUnique(bingIds, String(id));
  collectCaptureMatches(urlText, /bat\.bing\.com\/[^#\n]*?[?&]ti=(\d{6,12})/i, bingIds);

  const pinterestIds = [];
  for (const id of runtime.pinterestIds || []) if (/^\d{8,16}$/.test(String(id))) addUnique(pinterestIds, String(id));
  collectCaptureMatches(urlText, /ct\.pinterest\.com\/[^#\n]*?[?&]tid=(\d{8,16})/i, pinterestIds);
  collectCaptureMatches(inlineText, /pintrk\s*\(\s*['"]load['"]\s*,\s*['"](\d{8,16})['"]/i, pinterestIds);

  const redditIds = [];
  for (const id of runtime.redditIds || []) if (id) addUnique(redditIds, String(id));
  collectCaptureMatches(urlText, /alb\.reddit\.com\/[^#\n]*?[?&]id=(t2_[a-z0-9]+|[a-z0-9_-]{6,32})/i, redditIds);
  collectCaptureMatches(inlineText, /rdt\s*\(\s*['"]init['"]\s*,\s*['"]([a-z0-9_-]{6,32})['"]/i, redditIds);

  const snapchatIds = [];
  for (const id of runtime.snapchatIds || []) if (id) addUnique(snapchatIds, String(id));
  collectCaptureMatches(inlineText, /snaptr\s*\(\s*['"]init['"]\s*,\s*['"]([a-f0-9-]{8,40})['"]/i, snapchatIds);

  const xIds = [];
  for (const id of runtime.xIds || []) if (id) addUnique(xIds, String(id));
  collectCaptureMatches(urlText, /analytics\.twitter\.com\/[^#\n]*?[?&]txn_id=([a-z0-9]{4,16})|t\.co\/i\/adsct\?[^#\n]*?txn_id=([a-z0-9]{4,16})/i, xIds);
  collectCaptureMatches(inlineText, /twq\s*\(\s*['"](?:init|config)['"]\s*,\s*['"]([a-z0-9]{4,16})['"]/i, xIds);

  const cmps = [];
  for (const c of runtime.cmps || []) addUnique(cmps, c);
  if (/cdn\.cookielaw\.org|optanon/i.test(urlText)) addUnique(cmps, "OneTrust");
  if (/consent\.cookiebot\.com/i.test(urlText)) addUnique(cmps, "Cookiebot");
  if (/cdn-cookieyes\.com/i.test(urlText)) addUnique(cmps, "CookieYes");
  if (/complianz/i.test(urlText)) addUnique(cmps, "Complianz");
  if (/app\.termly\.io/i.test(urlText)) addUnique(cmps, "Termly");
  if (/usercentrics\.eu/i.test(urlText)) addUnique(cmps, "Usercentrics");
  if (/static\.axept\.io/i.test(urlText)) addUnique(cmps, "Axeptio");
  if (/cmp\.osano\.com/i.test(urlText)) addUnique(cmps, "Osano");
  if (/klaro/i.test(urlText)) addUnique(cmps, "Klaro");

  const events = [];
  const consentState = {
    ad_storage: null,
    analytics_storage: null,
    ad_user_data: null,
    ad_personalization: null,
  };
  for (const item of dataLayer) {
    if (!item || typeof item !== "object") continue;
    if (Array.isArray(item)) {
      if (item[0] === "consent" && (item[1] === "default" || item[1] === "update") && item[2] && typeof item[2] === "object") {
        for (const sig of CONSENT_SIGNALS) {
          if (item[2][sig] === "granted" || item[2][sig] === "denied") consentState[sig] = item[2][sig];
        }
      }
      continue;
    }
    if (typeof item.event === "string" && item.event.trim() && events.length < 25) {
      addUnique(events, item.event.trim());
    }
    if (item["0"] === "consent" && (item["1"] === "default" || item["1"] === "update") && item["2"] && typeof item["2"] === "object") {
      for (const sig of CONSENT_SIGNALS) {
        if (item["2"][sig] === "granted" || item["2"][sig] === "denied") consentState[sig] = item["2"][sig];
      }
    } else {
      for (const sig of CONSENT_SIGNALS) {
        if (item[sig] === "granted" || item[sig] === "denied") consentState[sig] = item[sig];
      }
    }
  }

  const detectedConsent = CONSENT_SIGNALS.some((s) => consentState[s] !== null);
  const v2Complete = CONSENT_SIGNALS.every((s) => consentState[s] !== null);
  const consentMode = { ...consentState, detected: detectedConsent, v2Complete };

  const qaIssues = [];
  if (legacyUaIds.length > 0) {
    qaIssues.push({
      id: "legacy-ua",
      label: "Legacy UA tag",
      points: 5,
      text: `Legacy Universal Analytics (${legacyUaIds.join(", ")}) is still firing — sunset by Google.`,
    });
  }
  if (gtmIds.length > 1 || (gtmIds.length >= 1 && gtmLoadCount > gtmIds.length)) {
    qaIssues.push({
      id: "duplicate-gtm",
      label: "Duplicate GTM",
      points: 5,
      text: `Duplicate GTM container load (${gtmIds.join(", ")}) — risks double-counted events.`,
    });
  }
  if ((gtmIds.length > 0 || ga4Ids.length > 0 || googleAdsIds.length > 0) && !v2Complete) {
    qaIssues.push({
      id: "missing-consent-v2",
      label: "Missing Consent Mode v2",
      points: 5,
      text: "Google tags detected without full Consent Mode v2 (missing ad_user_data / ad_personalization).",
    });
  }
  if (gtmIds.length > 0 && dataLayer.length === 0) {
    qaIssues.push({
      id: "empty-datalayer",
      label: "Empty dataLayer",
      points: 5,
      text: "GTM container loaded but window.dataLayer is empty or blocked.",
    });
  }

  return {
    gtmIds,
    gtmLoadCount,
    sgtmHosts,
    ga4Ids,
    googleAdsIds,
    floodlightIds,
    legacyUaIds,
    metaPixelIds,
    tiktokIds,
    linkedinIds,
    bingIds,
    pinterestIds,
    redditIds,
    snapchatIds,
    xIds,
    cmps,
    dataLayerCount: dataLayer.length,
    events,
    consentMode,
    qaIssues,
    dataLayerPreview: dataLayer.slice(0, 100),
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
      text: `Horizontal overflow detected (+${liveTabInfo.responsive.overflowPx}px) — check Mobile & Responsive card.`,
    });
  }
  for (const issue of liveTabInfo?.tracking?.qaIssues ?? []) {
    alerts.push({ id: "tracking-qa", tone: "warn", text: issue.text });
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
  const stack = liveTabInfo?.stack;
  if (stack) {
    const allTech = [...stack.frameworks, ...stack.analytics, ...stack.services];
    if (allTech.length) {
      lines.push(`| Tech & pixels | ${allTech.length} detected | ${allTech.join(", ").replace(/\|/g, "\\|")} |`);
    }
  }
  const trackText = trackingSummaryText(liveTabInfo?.tracking);
  if (trackText) {
    lines.push(`| GTM & tracking | ${liveTabInfo.tracking.gtmIds.length} GTM · ${liveTabInfo.tracking.dataLayerCount} dataLayer | ${trackText.replace(/\|/g, "\\|")} |`);
  }
  const audit = liveTabInfo?.audit;
  if (audit) {
    const okCount = audit.guardrails.filter((g) => g.status === "ok").length;
    const issues = audit.guardrails
      .filter((g) => g.status !== "ok")
      .map((g) => `${g.label}: ${g.detail}`)
      .join(" · ");
    lines.push(`| Launch guardrails | ${okCount}/${audit.guardrails.length} passed | ${(issues || "All checks passed").replace(/\|/g, "\\|")} |`);
    if (audit.schemaTypes.length) {
      lines.push(`| JSON-LD schema | ${audit.schemaTypes.length} types | ${audit.schemaTypes.join(", ").replace(/\|/g, "\\|")} |`);
    }
  }
  const alerts = computeRiskAlerts(report, new Date(), liveTabInfo);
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

const CACHE_HEADERS = [
  ["cf-cache-status", "Cloudflare"],
  ["x-vercel-cache", "Vercel"],
  ["x-litespeed-cache", "LiteSpeed"],
  ["x-kinsta-cache", "Kinsta"],
  ["x-cache", "Edge/CDN"],
  ["x-proxy-cache", "Proxy"],
  ["x-fastcgi-cache", "FastCGI"],
];

const IMPORTANT_HEADERS = [
  "server",
  "x-powered-by",
  "cf-cache-status",
  "x-cache",
  "x-vercel-cache",
  "x-litespeed-cache",
  "x-kinsta-cache",
  "cache-control",
  "content-encoding",
  "strict-transport-security",
  "content-security-policy",
  "x-robots-tag",
];

/**
 * Normalizes live HTTP response headers and detects CDN/cache HIT or MISS status.
 */
export function parseResponseHeaders(rawHeaders = {}) {
  const entries = [];
  if (rawHeaders && typeof rawHeaders === "object") {
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (!k || v === undefined || v === null) continue;
      entries.push([String(k).toLowerCase(), String(v)]);
    }
  }
  entries.sort((a, b) => a[0].localeCompare(b[0]));
  const map = new Map(entries);

  let cacheStatus = null;
  for (const [hdr, provider] of CACHE_HEADERS) {
    const val = map.get(hdr);
    if (val) {
      cacheStatus = {
        header: `${provider} (${hdr})`,
        value: val,
        hit: /\bhit\b/i.test(val),
      };
      break;
    }
  }

  const highlights = [];
  for (const key of IMPORTANT_HEADERS) {
    const val = map.get(key);
    if (val) highlights.push([key, val.length > 80 ? `${val.slice(0, 80)}…` : val]);
  }

  return { cacheStatus, highlights, all: entries };
}

/**
 * Analyzes SERP preview, H1-H6 heading hierarchy, links, images, and reading metrics.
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
  let nofollow = 0;
  const links = Array.isArray(snapshot?.links) ? snapshot.links : [];
  for (const l of links) {
    const rel = String(l?.rel || "").toLowerCase();
    if (rel.includes("nofollow") || rel.includes("sponsored") || rel.includes("ugc")) nofollow += 1;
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
  let missingDimensions = 0;
  for (const img of images) {
    if (img?.alt === null || img?.alt === undefined || String(img.alt).trim() === "") missingAlt += 1;
    if (!img?.width || !img?.height) missingDimensions += 1;
  }

  const wordCount = Math.max(0, Number(snapshot?.wordCount ?? 0));
  const readingMinutes = wordCount > 0 ? Math.max(1, Math.round(wordCount / 225)) : 0;

  return {
    serp: {
      title: String(snapshot?.title || "").trim() || "(Missing title)",
      description: String(snapshot?.description || "").trim() || "(Missing meta description)",
      url: String(snapshot?.url || "").trim(),
    },
    counts,
    outline: headings.slice(0, 40),
    skippedLevels,
    links: { total: internal + external, internal, external, nofollow },
    images: { total: images.length, missingAlt, missingDimensions },
    wordCount,
    readingMinutes,
  };
}

/**
 * Converts CSS rgb()/rgba() or #hex colors into normalized 6-char hex; returns "" for transparent.
 */
export function rgbToHex(color) {
  if (!color || typeof color !== "string") return "";
  const trimmed = color.trim().toLowerCase();
  if (trimmed === "transparent") return "";
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  const m = trimmed.match(/^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);
  if (!m) return "";
  if (m[4] !== undefined && Number(m[4]) === 0) return "";
  const hex = [m[1], m[2], m[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}

/**
 * Deduplicates primary font families by role and normalizes top hex color swatches.
 */
export function analyzeTypographyAndColors(design = {}) {
  const fonts = [];
  const seenFont = new Set();
  for (const f of Array.isArray(design?.fonts) ? design.fonts : []) {
    const primary = String(f?.family || "").split(",")[0].replace(/["']/g, "").trim();
    if (!primary) continue;
    const role = String(f?.role || "Text");
    const size = String(f?.size || "");
    const weight = String(f?.weight || "");
    const key = `${role}:${primary}:${size}`;
    if (seenFont.has(key)) continue;
    seenFont.add(key);
    fonts.push({ role, family: primary, size, weight });
    if (fonts.length >= 6) break;
  }

  const colors = [];
  for (const raw of Array.isArray(design?.colors) ? design.colors : []) {
    const hex = rgbToHex(raw);
    if (hex) addUnique(colors, hex);
    if (colors.length >= 10) break;
  }

  return { fonts, colors };
}

/**
 * Builds a single-line safe curl command for inspecting headers and redirects from terminal.
 */
export function formatCurlCommand(url) {
  const clean = String(url || "").replace(/[\r\n"`$\\]/g, "").trim();
  if (!clean) return "";
  return `curl -ILs "${clean}"`;
}

const RENEWAL_SHOCK_HOSTS = [
  { id: "ionos", name: "IONOS", match: ["ionos", "1&1"], intro: 1.0, renewal: 12.0, addons: 8 },
  { id: "siteground", name: "SiteGround", match: ["siteground"], intro: 2.99, renewal: 17.99, addons: 0 },
  { id: "bluehost", name: "Bluehost", match: ["bluehost"], intro: 2.95, renewal: 11.99, addons: 12 },
  { id: "dreamhost", name: "DreamHost", match: ["dreamhost"], intro: 2.95, renewal: 10.99, addons: 6 },
  { id: "hostinger", name: "Hostinger", match: ["hostinger"], intro: 3.99, renewal: 13.99, addons: 0 },
  { id: "hostgator", name: "HostGator", match: ["hostgator"], intro: 3.75, renewal: 11.99, addons: 12 },
  { id: "namecheap", name: "Namecheap", match: ["namecheap"], intro: 2.98, renewal: 6.48, addons: 8 },
  { id: "godaddy", name: "GoDaddy", match: ["godaddy"], intro: 6.99, renewal: 11.99, addons: 15 },
  { id: "wp-engine", name: "WP Engine", match: ["wp engine", "wpengine"], intro: 20.0, renewal: 30.0, addons: 15 },
  { id: "network-solutions", name: "Network Solutions", match: ["network solutions", "networksolutions"], intro: null, renewal: null, addons: 0 },
];

/**
 * Extracts unique valid public hostnames from open browser tab URLs and builds a Bulk Agency Scanner link.
 */
export function buildBulkAuditUrl(tabUrls, max = 25) {
  const cap = Math.max(1, Number(max) || 25);
  const domains = [];
  const seen = new Set();

  for (const raw of Array.isArray(tabUrls) ? tabUrls : []) {
    const host = extractHostname(raw);
    if (!host) continue;
    const key = host.replace(/^www\./, "");
    if (seen.has(key)) continue;
    seen.add(key);
    domains.push(host);
    if (domains.length >= cap) break;
  }

  const totalUnique = new Set(
    (Array.isArray(tabUrls) ? tabUrls : [])
      .map((u) => extractHostname(u))
      .filter(Boolean)
      .map((h) => h.replace(/^www\./, "")),
  ).size;

  if (!domains.length) {
    return { url: null, domains: [], truncated: false };
  }

  return {
    url: `https://changemyhost.com/tools/bulk-audit/?sites=${encodeURIComponent(domains.join(","))}`,
    domains,
    truncated: totalUnique > cap,
  };
}

function cleanMetric(val, round = true) {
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

/**
 * Normalizes active-tab Core Web Vitals, resource weight, and Navigation Timing waterfall.
 */
export function analyzePerformanceVitals(perf = {}) {
  if (!perf || typeof perf !== "object") return null;

  const dnsMs = cleanMetric(perf.dnsMs);
  const tcpMs = cleanMetric(perf.tcpMs);
  const tlsMs = cleanMetric(perf.tlsMs);
  const ttfbMs = cleanMetric(perf.ttfbMs);
  const domInteractiveMs = cleanMetric(perf.domInteractiveMs);
  const loadMs = cleanMetric(perf.loadMs);
  const lcpMs = cleanMetric(perf.lcpMs);
  const cls = cleanMetric(perf.cls, false);
  const requestCount = cleanMetric(perf.requestCount);
  const totalTransferBytes = cleanMetric(perf.totalTransferBytes);
  const protocol = typeof perf.protocol === "string" ? perf.protocol.trim() : "";

  if (
    dnsMs === null &&
    tcpMs === null &&
    tlsMs === null &&
    ttfbMs === null &&
    domInteractiveMs === null &&
    loadMs === null &&
    lcpMs === null &&
    cls === null
  ) {
    return null;
  }

  const rating = (val, goodMax, warnMax) => {
    if (val === null) return "none";
    if (val <= goodMax) return "good";
    if (val <= warnMax) return "warn";
    return "poor";
  };

  const totalBase = Math.max(1, loadMs || domInteractiveMs || ttfbMs || 1);
  const stageInputs = [
    ["dns", "DNS", dnsMs],
    ["tcp", "TCP", tcpMs],
    ["tls", "TLS", tlsMs],
    ["ttfb", "TTFB", ttfbMs],
    ["dom", "DOM", domInteractiveMs],
    ["load", "Load", loadMs],
  ];

  const waterfall = stageInputs
    .filter(([, , ms]) => ms !== null && ms >= 0)
    .map(([id, label, ms]) => ({
      id,
      label,
      ms,
      pct: Math.min(100, Math.max(ms > 0 ? 4 : 0, Math.round((ms / totalBase) * 100))),
    }));

  return {
    dnsMs,
    tcpMs,
    tlsMs,
    ttfbMs,
    domInteractiveMs,
    loadMs,
    lcpMs,
    cls,
    requestCount,
    totalTransferBytes,
    transferLabel: formatBytes(totalTransferBytes),
    protocol,
    ratings: {
      ttfb: rating(ttfbMs, 200, 500),
      lcp: rating(lcpMs, 2500, 4000),
      cls: rating(cls, 0.1, 0.25),
    },
    waterfall,
  };
}

/**
 * Captures a compact local Before/After migration snapshot for a domain.
 */
export function buildMigrationSnapshot(report, liveTabInfo = null, now = new Date()) {
  if (!report?.domain) return null;
  const gradeInfo = computeSiteGrade(report, liveTabInfo, now);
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
    liveLcpMs: liveTabInfo?.vitals?.lcpMs ?? null,
  };
}

function authTransition(prev, curr) {
  if (prev === false && curr === true) return "fixed";
  if (prev === true && curr === false) return "regressed";
  if (curr === true) return "preserved";
  return "missing";
}

/**
 * Compares pinned Before vs live After snapshot for migration verification.
 */
export function computeMigrationDiff(before, after) {
  if (!before || !after) return null;

  const scoreDelta = Number(after.score ?? 0) - Number(before.score ?? 0);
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
  const scoreSign = diff.scoreDelta > 0 ? `+${diff.scoreDelta}` : `${diff.scoreDelta}`;
  const ttfbBefore = before.ttfbMs !== null ? `${before.ttfbMs} ms` : "—";
  const ttfbAfter = after.ttfbMs !== null ? `${after.ttfbMs} ms` : "—";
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
    `| Grade & Score | ${diff.gradeFrom} (${before.score}/100) | ${diff.gradeTo} (${after.score}/100) | ${scoreSign} pts |`,
    `| Web host | ${diff.hostFrom} | ${diff.hostTo} | ${diff.hostChanged ? "Moved" : "Same"} |`,
    `| Server IP | ${diff.ipFrom || "—"} | ${diff.ipTo || "—"} | ${diff.ipChanged ? "Cutover ✓" : "Same"} |`,
    `| TTFB speed | ${ttfbBefore} | ${ttfbAfter} | ${ttfbDelta} |`,
    `| SPF | ${before.spf ? "✓" : "✗"} | ${after.spf ? "✓" : "✗"} | ${diff.spfStatus} |`,
    `| DMARC | ${before.dmarc ? "✓" : "✗"} | ${after.dmarc ? "✓" : "✗"} | ${diff.dmarcStatus} |`,
    "",
    `Full audit: ${shareReportUrl(after.domain || before.domain)}`,
  ];
  return lines.join("\n");
}

/**
 * Surfaces a contextual, dismissible migration/renewal-shock opportunity only when triggered by host or slow/C–F signals.
 */
export function computeRenewalOpportunity(report, gradeInfo) {
  if (!report?.domain) return null;
  const hostName = report.host?.name || "";
  const lowerHost = hostName.toLowerCase();
  const domainLower = report.domain.toLowerCase();

  if (domainLower === "changemyhost.com" || lowerHost.includes("changemyhost") || lowerHost.includes("change my host")) {
    return null;
  }

  const shock = hostName
    ? RENEWAL_SHOCK_HOSTS.find((h) => h.match.some((tok) => lowerHost.includes(tok)))
    : null;
  const score = typeof gradeInfo?.score === "number" ? gradeInfo.score : 100;
  const ttfbMs = typeof report.speed?.ms === "number" ? report.speed.ms : 0;

  if (!shock && score >= 80 && ttfbMs <= 500) {
    return null;
  }

  const migration = hostMigrationFor(hostName);
  const ctaUrl = `https://changemyhost.com/contact/?website=${encodeURIComponent(report.domain)}&from=extension`;

  if (shock && shock.intro !== null && shock.renewal !== null) {
    const hikePct = Math.round(((shock.renewal - shock.intro) / shock.intro) * 100);
    const addonNote = shock.addons > 0 ? ` + $${shock.addons}/mo backup/security add-ons` : "";
    return {
      badge: `${shock.name} · +${hikePct}% renewal hike`,
      headline: `Watch out for ${shock.name} renewal pricing`,
      detail: `Intro $${shock.intro.toFixed(2)}/mo jumps to $${shock.renewal.toFixed(2)}/mo${addonNote}.${score < 80 || ttfbMs > 500 ? ` Site also scored ${gradeInfo.grade} (${score}/100, ${ttfbMs} ms TTFB).` : " Flat $49/mo managed cloud moves include $0 zero-downtime migration."}`,
      ctaLabel: "Get $0 moving plan →",
      ctaUrl,
      migrationUrl: migration?.url || null,
    };
  }

  if (shock) {
    return {
      badge: `${shock.name} · High renewal host`,
      headline: `Switch off ${shock.name} with $0 migration fee`,
      detail: `We pre-audit MX/SPF/DMARC, stage and test everything first, and cut over DNS with zero downtime.`,
      ctaLabel: "Get $0 moving plan →",
      ctaUrl,
      migrationUrl: migration?.url || null,
    };
  }

  return {
    badge: `Grade ${gradeInfo?.grade || "C"} · ${ttfbMs > 500 ? `${ttfbMs} ms TTFB` : `${score}/100`}`,
    headline: "Faster hosting & hardening can raise this score",
    detail: `Flat $49/mo managed cloud hosting ($35/mo agency wholesale) with edge caching, DMARC setup & $0 zero-downtime migration.`,
    ctaLabel: "Get $0 moving plan →",
    ctaUrl,
    migrationUrl: migration?.url || null,
  };
}

export const QA_PERSONAS = [
  { firstName: "Alex", lastName: "Morgan", company: "Northstar Digital", phone: "(949) 555-0194", street: "100 Spectrum Center Dr", city: "Irvine", state: "CA", zip: "92618" },
  { firstName: "Jordan", lastName: "Patel", company: "Pacific Peak Media", phone: "(415) 555-0142", street: "450 Mission St", city: "San Francisco", state: "CA", zip: "94105" },
  { firstName: "Taylor", lastName: "Brooks", company: "Summit Ridge Studio", phone: "(206) 555-0183", street: "1201 Third Ave", city: "Seattle", state: "WA", zip: "98101" },
  { firstName: "Casey", lastName: "Rivera", company: "Harborline Labs", phone: "(512) 555-0167", street: "600 Congress Ave", city: "Austin", state: "TX", zip: "78701" },
  { firstName: "Morgan", lastName: "Chen", company: "Brightleaf Collective", phone: "(303) 555-0129", street: "1600 Broadway", city: "Denver", state: "CO", zip: "80202" },
  { firstName: "Riley", lastName: "Foster", company: "Redwood Web Co", phone: "(312) 555-0175", street: "233 S Wacker Dr", city: "Chicago", state: "IL", zip: "60606" },
];

/**
 * Generates a realistic QA form-fill profile using optional {{domain}}, {{ts}}, and {{rand}} email template tokens.
 */
export function generateQaFormProfile(domain = "example.com", emailPattern = "", now = new Date(), options = {}) {
  const cleanDomain = String(domain || "example.com")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .replace(/^www\./, "") || "example.com";

  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const ts = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  const randomize = Boolean(options?.randomize);
  const seed = typeof options?.seed === "number" ? Math.abs(options.seed) : Math.floor(Math.random() * 100000);
  const persona = randomize ? QA_PERSONAS[seed % QA_PERSONAS.length] : QA_PERSONAS[0];
  const rand = String((seed % 8999) + 1000);

  let email = (String(emailPattern || "").trim() || "qa+{{domain}}@example.com")
    .replaceAll("{{domain}}", cleanDomain)
    .replaceAll("{{ts}}", ts)
    .replaceAll("{{rand}}", rand);

  if (randomize && !String(emailPattern || "").includes("{{rand}}") && !String(emailPattern || "").includes("{{ts}}")) {
    const at = email.indexOf("@");
    if (at > 0) {
      email = `${email.slice(0, at)}-${rand}${email.slice(at)}`;
    }
  }

  return {
    firstName: persona.firstName,
    lastName: persona.lastName,
    fullName: `${persona.firstName} ${persona.lastName}`,
    email,
    phone: persona.phone,
    company: persona.company,
    website: `https://${cleanDomain}`,
    street: persona.street,
    city: persona.city,
    state: persona.state,
    zip: persona.zip,
    country: "United States",
    subject: "Website migration QA test",
    message: "Automated QA form check — please confirm form delivery and autoresponder.",
    date: d.toISOString().slice(0, 10),
    number: "5",
    password: "QaTest!2026#9",
  };
}

const SKIP_FIELD_TYPES = new Set([
  "hidden",
  "submit",
  "button",
  "reset",
  "image",
  "file",
  "search",
]);

const SENSITIVE_OR_BOT_RE =
  /captcha|turnstile|recaptcha|hcaptcha|honeypot|hp_field|credit.?card|card.?num|cvv|cvc|cc-number|cc-csc|cc-exp|ssn|social.?security/i;

/**
 * Classifies a DOM form field to determine which QA value type should be filled (or "skip").
 */
export function classifyFormField(meta = {}, options = {}) {
  if (!meta || typeof meta !== "object") return "skip";
  if (meta.hidden || meta.disabled || meta.readonly || meta.ariaHidden || meta.offsetHidden) return "skip";

  const tag = String(meta.tag || "").toUpperCase();
  const type = String(meta.type || "text").toLowerCase().trim();
  if (SKIP_FIELD_TYPES.has(type)) return "skip";
  if (type === "password") return options?.fillPasswords ? "password" : "skip";
  if (String(meta.role || "").toLowerCase() === "searchbox") return "skip";

  const bag = [
    meta.name,
    meta.id,
    meta.autocomplete,
    meta.placeholder,
    meta.label,
    meta.ariaLabel,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (SENSITIVE_OR_BOT_RE.test(bag)) return "skip";
  if (/^(?:q|s|search|query)$/i.test(String(meta.name || "").trim()) || /\bsearch\b/i.test(String(meta.placeholder || ""))) {
    return "skip";
  }
  if (tag === "SELECT") return "select";
  if (type === "radio") return "radio";
  if (type === "checkbox") return "checkbox";
  if (tag === "TEXTAREA") return "message";
  if (type === "email" || /\bemail\b|e-mail/i.test(bag)) return "email";
  if (type === "tel" || /phone|\btel\b|mobile|cell/i.test(bag)) return "phone";
  if (type === "url" || /website|\burl\b|domain|homepage/i.test(bag)) return "website";
  if (type === "date") return "date";
  if (type === "number") return "number";
  if (/first.?name|fname|given-name/i.test(bag)) return "firstName";
  if (/last.?name|lname|family-name|surname/i.test(bag)) return "lastName";
  if (/full.?name|your.?name|^name$|contact.?name/i.test(bag)) return "fullName";
  if (/company|organization|\borg\b|business|agency/i.test(bag)) return "company";
  if (/zip|postal/i.test(bag)) return "zip";
  if (/city|town/i.test(bag)) return "city";
  if (/state|province|region/i.test(bag)) return "state";
  if (/country/i.test(bag)) return "country";
  if (/address|street/i.test(bag)) return "street";
  if (/subject|topic/i.test(bag)) return "subject";
  if (/message|comment|notes|details|inquiry/i.test(bag)) return "message";
  return "text";
}

/**
 * Self-contained page function injected via scripting.executeScript across all frames to fill visible QA forms.
 */
export function fillFormsInPage(prof, opts = {}) {
  const checkConsent = opts?.checkConsent !== false;
  const fillPasswords = Boolean(opts?.fillPasswords);
  const showToast = Boolean(opts?.showToast);
  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "search"]);
  const SKIP_RE =
    /captcha|turnstile|recaptcha|hcaptcha|honeypot|hp_field|credit.?card|card.?num|cvv|cvc|cc-number|cc-csc|cc-exp|ssn|social.?security/i;

  const labelTextFor = (el) => {
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl?.textContent) return lbl.textContent.trim();
    }
    return el.closest("label")?.textContent?.trim() || "";
  };

  const isVisibleField = (el) => {
    if (el.disabled || el.readOnly) return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0" || st.pointerEvents === "none") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    if (el.offsetParent === null && st.position !== "fixed") return false;
    return true;
  };

  const kindOf = (el) => {
    if (!isVisibleField(el)) return "skip";
    const type = String(el.type || "text").toLowerCase().trim();
    if (SKIP_TYPES.has(type)) return "skip";
    if (type === "password") return fillPasswords ? "password" : "skip";
    if ((el.getAttribute("role") || "").toLowerCase() === "searchbox") return "skip";

    const bag = [
      el.name,
      el.id,
      el.getAttribute("autocomplete"),
      el.getAttribute("placeholder"),
      el.getAttribute("aria-label"),
      labelTextFor(el),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (SKIP_RE.test(bag)) return "skip";
    if (/^(?:q|s|search|query)$/i.test((el.name || "").trim()) || /\bsearch\b/i.test(el.getAttribute("placeholder") || "")) {
      return "skip";
    }
    if (el.tagName === "SELECT") return "select";
    if (type === "radio") return "radio";
    if (type === "checkbox") return "checkbox";
    if (el.tagName === "TEXTAREA") return "message";
    if (type === "email" || /\bemail\b|e-mail/i.test(bag)) return "email";
    if (type === "tel" || /phone|\btel\b|mobile|cell/i.test(bag)) return "phone";
    if (type === "url" || /website|\burl\b|domain|homepage/i.test(bag)) return "website";
    if (type === "date") return "date";
    if (type === "number") return "number";
    if (/first.?name|fname|given-name/i.test(bag)) return "firstName";
    if (/last.?name|lname|family-name|surname/i.test(bag)) return "lastName";
    if (/full.?name|your.?name|^name$|contact.?name/i.test(bag)) return "fullName";
    if (/company|organization|\borg\b|business|agency/i.test(bag)) return "company";
    if (/zip|postal/i.test(bag)) return "zip";
    if (/city|town/i.test(bag)) return "city";
    if (/state|province|region/i.test(bag)) return "state";
    if (/country/i.test(bag)) return "country";
    if (/address|street/i.test(bag)) return "street";
    if (/subject|topic/i.test(bag)) return "subject";
    if (/message|comment|notes|details|inquiry/i.test(bag)) return "message";
    return "text";
  };

  const setNativeVal = (el, val) => {
    const proto =
      el.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : el.tagName === "SELECT"
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc?.set) desc.set.call(el, val);
    else el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  };

  const setNativeChecked = (el, checkedVal) => {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked");
    if (desc?.set) desc.set.call(el, checkedVal);
    else el.checked = checkedVal;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  let filled = 0;
  const radioHandled = new Set();
  for (const el of document.querySelectorAll("input, textarea, select")) {
    const k = kindOf(el);
    if (k === "skip") continue;

    if (k === "select") {
      const optsList = Array.from(el.options || []);
      const pick = optsList.find((o, i) => i > 0 && !o.disabled && o.value) || optsList.find((o) => !o.disabled && o.value);
      if (pick) {
        setNativeVal(el, pick.value);
        filled += 1;
      }
    } else if (k === "radio") {
      const rName = el.name || el.id || String(filled);
      if (!radioHandled.has(rName)) {
        radioHandled.add(rName);
        setNativeChecked(el, true);
        filled += 1;
      }
    } else if (k === "checkbox") {
      if (checkConsent || el.required) {
        setNativeChecked(el, true);
        filled += 1;
      }
    } else {
      const val = prof?.[k] || "QA Test Input";
      setNativeVal(el, val);
      filled += 1;
    }
  }

  if (showToast && window === window.top && document.body) {
    document.getElementById("__cmh_qa_toast__")?.remove();
    const toast = document.createElement("div");
    toast.id = "__cmh_qa_toast__";
    toast.style.cssText =
      "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#5b21b6;color:#fff;border:2px solid #111827;border-radius:999px;padding:8px 14px;font:700 12.5px/1.3 -apple-system,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.28);";
    toast.textContent = filled > 0 ? `Change My Host: Filled ${filled} fields ✓` : "Change My Host: No visible form fields found";
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  }
  return filled;
}

/**
 * Self-contained page function injected via scripting.executeScript across all frames to clear filled QA fields.
 */
export function clearFormsInPage(opts = {}) {
  const showToast = Boolean(opts?.showToast);
  let cleared = 0;
  for (const el of document.querySelectorAll("input, textarea, select")) {
    if (el.disabled || el.readOnly) continue;
    const type = String(el.type || "text").toLowerCase();
    if (["hidden", "submit", "button", "reset", "image", "file"].includes(type)) continue;
    if (type === "checkbox" || type === "radio") {
      if (el.checked) {
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked");
        if (desc?.set) desc.set.call(el, false);
        else el.checked = false;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        cleared += 1;
      }
    } else if (el.tagName === "SELECT") {
      if (el.selectedIndex > 0) {
        el.selectedIndex = 0;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        cleared += 1;
      }
    } else if (el.value) {
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      if (desc?.set) desc.set.call(el, "");
      else el.value = "";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      cleared += 1;
    }
  }
  if (showToast && window === window.top && document.body) {
    document.getElementById("__cmh_qa_toast__")?.remove();
    const toast = document.createElement("div");
    toast.id = "__cmh_qa_toast__";
    toast.style.cssText =
      "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#111827;color:#fff;border:2px solid #fde047;border-radius:999px;padding:8px 14px;font:700 12.5px/1.3 -apple-system,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.28);";
    toast.textContent = cleared > 0 ? `Change My Host: Cleared ${cleared} fields ✓` : "Change My Host: No filled fields to clear";
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  }
  return cleared;
}

/**
 * Self-contained page function injected into an active frame to fill the focused editable field only.
 */
export function fillSingleFieldInPage(prof, opts = {}) {
  const checkConsent = opts?.checkConsent !== false;
  const fillPasswords = Boolean(opts?.fillPasswords);
  const showToast = Boolean(opts?.showToast);
  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "search"]);

  let target = document.activeElement;
  if (!(target instanceof Element) || !target.matches("input, textarea, select")) {
    target = document.querySelector("input:focus, textarea:focus, select:focus");
  }
  if (!(target instanceof Element) || !target.matches("input, textarea, select")) {
    return { filled: false, fieldType: "none" };
  }
  if (target.disabled || target.readOnly) {
    return { filled: false, fieldType: "disabled" };
  }

  const type = String(target.type || "text").toLowerCase().trim();
  if (SKIP_TYPES.has(type)) return { filled: false, fieldType: "skip" };
  if (type === "password" && !fillPasswords) return { filled: false, fieldType: "password-skipped" };

  let labelText = "";
  if (target.id) {
    const lbl = document.querySelector(`label[for="${CSS.escape(target.id)}"]`);
    if (lbl?.textContent) labelText = lbl.textContent.trim();
  }
  if (!labelText) labelText = target.closest("label")?.textContent?.trim() || "";

  const bag = [
    target.name,
    target.id,
    target.getAttribute("autocomplete"),
    target.getAttribute("placeholder"),
    target.getAttribute("aria-label"),
    labelText,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  let fieldType = "text";
  if (type === "password") fieldType = "password";
  else if (target.tagName === "SELECT") fieldType = "select";
  else if (type === "radio") fieldType = "radio";
  else if (type === "checkbox") fieldType = "checkbox";
  else if (target.tagName === "TEXTAREA") fieldType = "message";
  else if (type === "email" || /\bemail\b|e-mail/i.test(bag)) fieldType = "email";
  else if (type === "tel" || /phone|\btel\b|mobile|cell/i.test(bag)) fieldType = "phone";
  else if (type === "url" || /website|\burl\b|domain|homepage/i.test(bag)) fieldType = "website";
  else if (type === "date") fieldType = "date";
  else if (type === "number") fieldType = "number";
  else if (/first.?name|fname|given-name/i.test(bag)) fieldType = "firstName";
  else if (/last.?name|lname|family-name|surname/i.test(bag)) fieldType = "lastName";
  else if (/full.?name|your.?name|^name$|contact.?name/i.test(bag)) fieldType = "fullName";
  else if (/company|organization|\borg\b|business|agency/i.test(bag)) fieldType = "company";
  else if (/zip|postal/i.test(bag)) fieldType = "zip";
  else if (/city|town/i.test(bag)) fieldType = "city";
  else if (/state|province|region/i.test(bag)) fieldType = "state";
  else if (/country/i.test(bag)) fieldType = "country";
  else if (/address|street/i.test(bag)) fieldType = "street";
  else if (/subject|topic/i.test(bag)) fieldType = "subject";
  else if (/message|comment|notes|details|inquiry/i.test(bag)) fieldType = "message";

  const setNativeVal = (el, val) => {
    const proto =
      el.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : el.tagName === "SELECT"
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc?.set) desc.set.call(el, val);
    else el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  };

  let didFill = false;
  if (fieldType === "select") {
    const optsList = Array.from(target.options || []);
    const pick = optsList.find((o, i) => i > 0 && !o.disabled && o.value) || optsList.find((o) => !o.disabled && o.value);
    if (pick) {
      setNativeVal(target, pick.value);
      didFill = true;
    }
  } else if (fieldType === "radio" || fieldType === "checkbox") {
    if (fieldType === "radio" || checkConsent || target.required || !target.checked) {
      const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked");
      if (desc?.set) desc.set.call(target, true);
      else target.checked = true;
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
      didFill = true;
    }
  } else {
    setNativeVal(target, prof?.[fieldType] || "QA Test Input");
    didFill = true;
  }

  if (didFill) {
    const prevOutline = target.style.outline;
    target.style.outline = "2px solid #10b981";
    setTimeout(() => {
      target.style.outline = prevOutline;
    }, 1100);
  }

  if (showToast && document.body) {
    document.getElementById("__cmh_qa_toast__")?.remove();
    const toast = document.createElement("div");
    toast.id = "__cmh_qa_toast__";
    toast.style.cssText =
      "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#5b21b6;color:#fff;border:2px solid #111827;border-radius:999px;padding:8px 14px;font:700 12.5px/1.3 -apple-system,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,0.28);";
    toast.textContent = didFill ? `Change My Host: Filled ${fieldType} field ✓` : "Change My Host: Click inside an editable field first";
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  }
  return { filled: didFill, fieldType };
}

function robotsRuleMatches(pattern, targetPath) {
  if (!pattern) return false;
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\\\$/g, "$")
    .replace(/\*/g, ".*");
  const endsAnchor = escaped.endsWith("$");
  const body = endsAnchor ? escaped.slice(0, -1) : escaped;
  const regex = new RegExp(`^${body}${endsAnchor ? "$" : ""}`);
  return regex.test(targetPath);
}

/**
 * Evaluates robots.txt Allow/Disallow rules for a specific URL path using RFC 9309 longest match.
 */
export function evaluateRobotsTxtForPath(robotsText = "", urlPath = "/") {
  const pathClean = String(urlPath || "/").startsWith("/") ? String(urlPath || "/") : `/${urlPath}`;
  if (!robotsText || typeof robotsText !== "string") {
    return { allowed: true, matchedRule: null, agent: null };
  }

  const lines = robotsText.split(/\r?\n/);
  const groups = { googlebot: [], "*": [] };
  let activeAgents = [];

  for (const rawLine of lines) {
    const clean = rawLine.split("#")[0].trim();
    if (!clean) continue;
    const colon = clean.indexOf(":");
    if (colon === -1) continue;
    const directive = clean.slice(0, colon).trim().toLowerCase();
    const value = clean.slice(colon + 1).trim();

    if (directive === "user-agent") {
      const ua = value.toLowerCase();
      if (!activeAgents.length || activeAgents.some((a) => groups[a].length > 0)) {
        activeAgents = [];
      }
      if (ua === "googlebot" || ua === "*") {
        activeAgents.push(ua);
      }
    } else if ((directive === "allow" || directive === "disallow") && activeAgents.length) {
      if (!value) continue;
      for (const ua of activeAgents) {
        groups[ua].push({ type: directive, path: value });
      }
    }
  }

  const selectedAgent = groups.googlebot.length ? "googlebot" : groups["*"].length ? "*" : null;
  if (!selectedAgent) return { allowed: true, matchedRule: null, agent: null };

  let best = null;
  for (const rule of groups[selectedAgent]) {
    if (!robotsRuleMatches(rule.path, pathClean)) continue;
    const specificity = rule.path.replace(/\*|\$/g, "").length;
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

function normalizeCanonicalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const u = new URL(rawUrl.trim());
    u.hash = "";
    const p = u.pathname === "/" ? "/" : u.pathname.replace(/\/+$/, "");
    return `${u.origin.toLowerCase()}${p}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * Computes full indexability status across Meta Robots, HTTP X-Robots-Tag, robots.txt path rules, and Canonical.
 */
export function analyzeIndexability(snapshot = {}, robotsTxt = {}, liveHeaders = null) {
  const metaRobots = String(snapshot?.robots || "").trim();
  const metaGooglebot = String(snapshot?.googlebot || "").trim();
  const combinedMeta = [metaRobots, metaGooglebot].filter(Boolean).join(", ");
  const metaBlocked = /\bnoindex\b|\bnone\b/i.test(combinedMeta);

  const headerEntries = Array.isArray(liveHeaders?.all) ? liveHeaders.all : [];
  const xRobotsTag = headerEntries
    .filter(([k]) => String(k).toLowerCase() === "x-robots-tag")
    .map(([, v]) => String(v).trim())
    .join(", ");
  const headerBlocked = /\bnoindex\b|\bnone\b/i.test(xRobotsTag);

  let pageUrl = String(snapshot?.url || "").trim();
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
    robotsTxt?.status === 200 && robotsTxt?.text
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

  let summary = "Page allows search indexing and matches canonical expectations.";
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
        robotsTxt?.status === 200
          ? robotsEval.allowed
            ? robotsEval.matchedRule
              ? `Allowed (${robotsEval.matchedRule})`
              : `Allowed (${pagePath})`
            : `Blocked (${robotsEval.matchedRule})`
          : "No robots.txt (allowed)",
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
      googleUrlIndex: `https://www.google.com/search?q=${encodeURIComponent(`site:${pageUrl || `https://${cleanDomain}/`}`)}`,
      googleDomainIndex: `https://www.google.com/search?q=${encodeURIComponent(`site:${cleanDomain}`)}`,
      richResults: `https://search.google.com/test/rich-results?url=${encodeURIComponent(pageUrl || `https://${cleanDomain}/`)}`,
      wayback: `https://web.archive.org/web/*/${pageUrl || `https://${cleanDomain}/`}`,
      robotsTxtUrl: `${pageOrigin}/robots.txt`,
      sitemapXmlUrl: `${pageOrigin}/sitemap.xml`,
    },
  };
}

/**
 * Evaluates active-tab responsive breakpoint, viewport meta tag, horizontal overflow, font size, and tap targets.
 */
export function analyzeMobileReadiness(responsive = {}) {
  if (!responsive || typeof responsive !== "object") return null;
  const innerWidth = cleanMetric(responsive.innerWidth);
  const innerHeight = cleanMetric(responsive.innerHeight);
  const scrollWidth = cleanMetric(responsive.scrollWidth);
  if (!innerWidth) return null;

  const dpr = cleanMetric(responsive.dpr, false) ?? 1;
  const viewportMeta = String(responsive.viewportMeta || "").trim();
  const hasViewport = /width\s*=\s*device-width/i.test(viewportMeta);
  const zoomLocked =
    /user-scalable\s*=\s*(no|0)/i.test(viewportMeta) ||
    /maximum-scale\s*=\s*1(\.0+)?\b/i.test(viewportMeta);

  const overflowPx = scrollWidth ? Math.max(0, scrollWidth - innerWidth) : 0;
  const bodyFontPx = cleanMetric(responsive.bodyFontPx, false);
  const bodyFontOk = bodyFontPx === null || bodyFontPx >= 14;
  const smallTapTargets = Math.max(0, cleanMetric(responsive.smallTapTargets) ?? 0);
  const overflowSelectors =
    overflowPx > 2 && Array.isArray(responsive.overflowSelectors)
      ? responsive.overflowSelectors.slice(0, 5)
      : [];

  let breakpoint = "xs";
  if (innerWidth >= 1536) breakpoint = "2xl";
  else if (innerWidth >= 1280) breakpoint = "xl";
  else if (innerWidth >= 1024) breakpoint = "lg";
  else if (innerWidth >= 768) breakpoint = "md";
  else if (innerWidth >= 640) breakpoint = "sm";

  const issues = [];
  if (!hasViewport) issues.push("Missing width=device-width viewport meta tag.");
  if (overflowPx > 2) issues.push(`Horizontal overflow (+${overflowPx}px wider than viewport).`);
  if (zoomLocked) issues.push("Viewport disables pinch-to-zoom (user-scalable=no).");
  if (!bodyFontOk) issues.push(`Small body font (${bodyFontPx}px < 14px).`);
  if (smallTapTargets > 0) issues.push(`${smallTapTargets} small tap target${smallTapTargets === 1 ? "" : "s"} (<36px).`);

  let status = "ok";
  if (!hasViewport || overflowPx > 2) status = "risk";
  else if (zoomLocked || !bodyFontOk || smallTapTargets > 0) status = "warn";

  return {
    innerWidth,
    innerHeight,
    dpr,
    breakpoint,
    viewportMeta,
    hasViewport,
    zoomLocked,
    overflowPx,
    overflowSelectors,
    bodyFontPx,
    bodyFontOk,
    smallTapTargets,
    status,
    issues,
  };
}

/**
 * Audits active-tab images for heavy payloads (>300 KB), legacy formats, and missing lazy-loading.
 */
export function analyzeMediaAssets(images = [], resourceBytesByUrl = {}) {
  const list = Array.isArray(images) ? images : [];
  const bytesMap = resourceBytesByUrl && typeof resourceBytesByUrl === "object" ? resourceBytesByUrl : {};
  let totalImageBytes = 0;
  const heavyImages = [];
  let legacyFormatCount = 0;
  let missingLazyCount = 0;

  list.forEach((img, idx) => {
    const src = String(img?.src || "").trim();
    const bytes = Number(bytesMap[src] || 0);
    if (bytes > 0) totalImageBytes += bytes;

    if (idx >= 2 && String(img?.loading || "").toLowerCase() !== "lazy") {
      missingLazyCount += 1;
    }
    if (/\.(jpe?g|png|gif)(\?|$)/i.test(src) && bytes > 102_400) {
      legacyFormatCount += 1;
    }
    if (bytes > 307_200) {
      let name = src;
      try {
        name = new URL(src).pathname.split("/").pop() || src;
      } catch {
        // Keep raw URL/filename fallback.
      }
      heavyImages.push({
        src,
        name: name.slice(0, 48),
        bytes,
        sizeLabel: formatBytes(bytes),
      });
    }
  });

  heavyImages.sort((a, b) => b.bytes - a.bytes);
  return {
    total: list.length,
    totalImageBytes,
    totalImageLabel: totalImageBytes > 0 ? formatBytes(totalImageBytes) : "—",
    heavyImages: heavyImages.slice(0, 5),
    legacyFormatCount,
    missingLazyCount,
  };
}

const CACHE_BYPASS_COOKIE_RE =
  /^(?:wordpress_logged_in_|wp-settings-|woocommerce_cart_hash|woocommerce_items_in_cart|wp_woocommerce_session_|phpsessid$|comment_author_)/i;

/**
 * Classifies a browser cookie for security flags and WordPress/WooCommerce CDN cache-bypass behavior.
 */
export function classifyCookie(cookie = {}) {
  const name = String(cookie?.name || "").trim();
  const domain = String(cookie?.domain || "").trim();
  const path = String(cookie?.path || "/").trim() || "/";
  return {
    name,
    domain,
    path,
    httpOnly: Boolean(cookie?.httpOnly),
    secure: Boolean(cookie?.secure),
    sameSite: String(cookie?.sameSite || "unspecified"),
    session: Boolean(cookie?.session),
    bypassesCache: CACHE_BYPASS_COOKIE_RE.test(name),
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
  if (!raw || !/<(?:sitemapindex|urlset|loc)\b/i.test(raw)) {
    return { kind: "unknown", count: 0, samples: [], containsCurrentUrl: currentUrl ? false : null };
  }

  const isIndex = /<\s*(?:[a-z0-9_-]+:)?sitemapindex\b/i.test(raw);
  const isUrlset = /<\s*(?:[a-z0-9_-]+:)?urlset\b/i.test(raw);
  const kind = isIndex ? "index" : isUrlset ? "urlset" : "unknown";

  const locs = [];
  const locRe = /<\s*(?:[a-z0-9_-]+:)?loc\b[^>]*>([\s\S]*?)<\/\s*(?:[a-z0-9_-]+:)?loc\s*>/gi;
  let match;
  while ((match = locRe.exec(raw)) !== null) {
    const val = match[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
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
    samples: locs.slice(0, 5),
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
  const escCsv = (val) => {
    const s = String(val ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  if (format === "csv") {
    const rows = ["status,url,text"];
    for (const item of list) {
      rows.push([escCsv(item?.status ?? ""), escCsv(item?.url ?? ""), escCsv(item?.text ?? "")].join(","));
    }
    return rows.join("\n");
  }

  const header = domain ? `# Link Audit: ${domain}` : "# Link Audit";
  const lines = [header, "", "| Status | URL | Link Text |", "| --- | --- | --- |"];
  for (const item of list) {
    const cleanText = String(item?.text || "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
    const cleanUrl = String(item?.url || "").replace(/\|/g, "\\|").trim();
    lines.push(`| ${item?.status ?? "ERR"} | \`${cleanUrl}\` | ${cleanText || "—"} |`);
  }
  return lines.join("\n");
}
