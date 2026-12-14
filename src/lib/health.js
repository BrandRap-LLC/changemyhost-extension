import { cleanMetric, formatBytes } from "./util.js";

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
 * Builds a curl command safe to paste into a shell: the URL is normalized, then single-quoted so
 * "$", backticks and "!" in it stay literal.
 */
export function formatCurlCommand(url) {
  let parsed;
  try {
    parsed = new URL(String(url || "").trim());
  } catch {
    return "";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
  parsed.hash = "";
  parsed.username = "";
  parsed.password = "";
  return `curl -sSIL '${parsed.href.replace(/'/g, "%27")}'`;
}

/**
 * Normalizes live-tab web vitals, resource weight, and the Navigation Timing waterfall.
 * Ratings use Google's published web-vitals thresholds.
 */
export function analyzePerformanceVitals(perf = {}) {
  if (!perf || typeof perf !== "object") return null;

  const dnsMs = cleanMetric(perf.dnsMs);
  const tcpMs = cleanMetric(perf.tcpMs);
  const tlsMs = cleanMetric(perf.tlsMs);
  const waitMs = cleanMetric(perf.waitMs);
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

  // Back-to-back stages, so the bar's segments add up to the full load.
  const stages = [
    ["dns", "DNS", dnsMs],
    ["tcp", "TCP", tcpMs],
    ["tls", "TLS", tlsMs],
    ["ttfb", "Wait", waitMs],
    ["dom", "DOM", ttfbMs !== null && domInteractiveMs !== null ? Math.max(0, domInteractiveMs - ttfbMs) : null],
    ["load", "Load", domInteractiveMs !== null && loadMs !== null ? Math.max(0, loadMs - domInteractiveMs) : null],
  ].filter(([, , ms]) => ms !== null);
  const total = Math.max(1, stages.reduce((sum, [, , ms]) => sum + ms, 0));
  const waterfall = stages.map(([id, label, ms]) => ({ id, label, ms, pct: Math.round((ms / total) * 1000) / 10 }));

  return {
    dnsMs,
    tcpMs,
    tlsMs,
    waitMs,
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
      ttfb: rating(ttfbMs, 800, 1800),
      lcp: rating(lcpMs, 2500, 4000),
      cls: rating(cls, 0.1, 0.25),
    },
    waterfall,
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
  const maxScale = viewportMeta.match(/maximum-scale\s*=\s*([\d.]+)/i);
  const zoomLocked =
    /user-scalable\s*=\s*(?:no|0)(?![\d.])/i.test(viewportMeta) || Boolean(maxScale && Number(maxScale[1]) < 2);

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
  if (zoomLocked) issues.push("Viewport limits pinch-to-zoom.");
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
  /^(?:wordpress_logged_in_|wordpress_sec_|wp-settings-|woocommerce_cart_hash|woocommerce_items_in_cart|wp_woocommerce_session_|phpsessid$|comment_author_)/i;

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
    hostOnly: Boolean(cookie?.hostOnly),
    httpOnly: Boolean(cookie?.httpOnly),
    secure: Boolean(cookie?.secure),
    sameSite: String(cookie?.sameSite || "unspecified"),
    session: Boolean(cookie?.session),
    bypassesCache: CACHE_BYPASS_COOKIE_RE.test(name),
  };
}
