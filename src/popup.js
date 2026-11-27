import {
  analyzePageSeo,
  analyzeSiteAudit,
  analyzeTracking,
  analyzeTypographyAndColors,
  buildRows,
  buildSecurityChecks,
  computeRiskAlerts,
  computeSiteGrade,
  detectTechAndPixels,
  externalToolLinks,
  extractHostname,
  formatCurlCommand,
  formatHistoryCsv,
  formatMarkdownReport,
  formatPlainTextReport,
  gradeCtaCopy,
  hostMigrationFor,
  parseResponseHeaders,
  parseWpAssetsFromUrls,
  shareReportUrl,
  upsertHistory,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const API_BASE = "https://changemyhost.com/api/lookup";
const DNS_PROP_API = "https://changemyhost.com/api/dns-propagation";
const HISTORY_KEY = "cmh_recent_reports";

const form = document.getElementById("lookup-form");
const domainInput = document.getElementById("domain-input");
const submitBtn = document.getElementById("submit-btn");
const statusBox = document.getElementById("status-box");
const skeletonBox = document.getElementById("skeleton-box");
const errorBox = document.getElementById("error-box");
const errorText = document.getElementById("error-text");
const retryBtn = document.getElementById("retry-btn");
const reportSection = document.getElementById("report-section");
const reportDomain = document.getElementById("report-domain");
const gradePill = document.getElementById("grade-pill");
const clearSiteBtn = document.getElementById("clear-site-btn");
const hoverInspectBtn = document.getElementById("hover-inspect-btn");
const copyCurlBtn = document.getElementById("copy-curl-btn");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const panels = {
  overview: document.getElementById("panel-overview"),
  stack: document.getElementById("panel-stack"),
  seo: document.getElementById("panel-seo"),
  security: document.getElementById("panel-security"),
  dns: document.getElementById("panel-dns"),
};
const riskAlerts = document.getElementById("risk-alerts");
const unreachableNote = document.getElementById("unreachable-note");
const reportRows = document.getElementById("report-rows");
const stackTabNote = document.getElementById("stack-tab-note");
const stackChips = document.getElementById("stack-chips");
const copyDataLayerBtn = document.getElementById("copy-datalayer-btn");
const trackingChips = document.getElementById("tracking-chips");
const consentRow = document.getElementById("consent-row");
const datalayerEvents = document.getElementById("datalayer-events");
const trackingQaList = document.getElementById("tracking-qa-list");
const fontsList = document.getElementById("fonts-list");
const colorSwatches = document.getElementById("color-swatches");
const seoTabNote = document.getElementById("seo-tab-note");
const overlayButtons = Array.from(document.querySelectorAll(".overlay-btn"));
const serpCard = document.getElementById("serp-card");
const serpUrl = document.getElementById("serp-url");
const serpTitle = document.getElementById("serp-title");
const serpDesc = document.getElementById("serp-desc");
const seoStats = document.getElementById("seo-stats");
const guardrailList = document.getElementById("guardrail-list");
const headingsOutlineCard = document.getElementById("headings-outline-card");
const headingOutlineTitle = document.getElementById("heading-outline-title");
const headingOutlineList = document.getElementById("heading-outline-list");
const schemaChips = document.getElementById("schema-chips");
const cacheStatusPill = document.getElementById("cache-status-pill");
const liveHeadersList = document.getElementById("live-headers-list");
const allHeadersDetails = document.getElementById("all-headers-details");
const allHeadersList = document.getElementById("all-headers-list");
const redirectList = document.getElementById("redirect-list");
const headerChips = document.getElementById("header-chips");
const exposureCard = document.getElementById("exposure-card");
const exposureList = document.getElementById("exposure-list");
const dnsTypeButtons = Array.from(document.querySelectorAll(".dns-type-btn"));
const dnsRefreshBtn = document.getElementById("dns-refresh-btn");
const dnsStatusBanner = document.getElementById("dns-status-banner");
const dnsSkeleton = document.getElementById("dns-skeleton");
const dnsResolverList = document.getElementById("dns-resolver-list");
const dnsWebLink = document.getElementById("dns-web-link");
const copyBtn = document.getElementById("copy-btn");
const copyMdBtn = document.getElementById("copy-md-btn");
const shareBtn = document.getElementById("share-btn");
const compareLink = document.getElementById("compare-link");
const pagespeedLink = document.getElementById("pagespeed-link");
const mxtoolboxLink = document.getElementById("mxtoolbox-link");
const quoteCta = document.getElementById("quote-cta");
const migrationLink = document.getElementById("migration-link");
const historySection = document.getElementById("history-section");
const historyTitle = document.getElementById("history-title");
const historyList = document.getElementById("history-list");
const exportCsvBtn = document.getElementById("export-csv-btn");
const clearHistoryBtn = document.getElementById("clear-history-btn");

let currentReport = null;
let currentLiveTabInfo = null;
let activeController = null;
let dnsController = null;
let requestSeq = 0;
let dnsSeq = 0;
let lastQuery = "";
let historyCache = [];
let activeTabHost = "";
let activeTabId = null;
let activeTabName = "overview";
let currentDnsType = "A";
let dnsLoadedForKey = "";

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function setStatus(message) {
  if (!message) {
    statusBox.classList.add("hidden");
    statusBox.textContent = "";
    return;
  }
  statusBox.textContent = message;
  statusBox.classList.remove("hidden");
}

function setLoading(loading) {
  skeletonBox.classList.toggle("hidden", !loading);
}

function setError(message, canRetry = false) {
  if (!message) {
    errorBox.classList.add("hidden");
    errorText.textContent = "";
    retryBtn.classList.add("hidden");
    return;
  }
  errorText.textContent = message;
  retryBtn.classList.toggle("hidden", !canRetry);
  errorBox.classList.remove("hidden");
}

async function updateTabBadge(targetHost, gradeInfo) {
  const cleanTarget = (targetHost || "").replace(/^www\./, "");
  const cleanActive = (activeTabHost || "").replace(/^www\./, "");
  if (!activeTabId || !cleanActive || cleanActive !== cleanTarget || !extApi?.action?.setBadgeText) {
    return;
  }
  try {
    await extApi.action.setBadgeText({ tabId: activeTabId, text: gradeInfo.grade });
    if (extApi.action.setBadgeBackgroundColor) {
      await extApi.action.setBadgeBackgroundColor({ tabId: activeTabId, color: gradeInfo.color });
    }
    if (extApi.action.setBadgeTextColor) {
      await extApi.action.setBadgeTextColor({ tabId: activeTabId, color: "#ffffff" });
    }
  } catch {
    // Ignore badge API differences across browsers.
  }
}

function setActiveTab(name) {
  activeTabName = name;
  for (const btn of tabButtons) {
    const selected = btn.dataset.tab === name;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-selected", selected ? "true" : "false");
  }
  for (const [key, panel] of Object.entries(panels)) {
    panel.classList.toggle("hidden", key !== name);
  }
  if (name === "dns" && currentReport?.domain) {
    const cacheKey = `${currentReport.domain}:${currentDnsType}`;
    if (dnsLoadedForKey !== cacheKey) {
      loadDnsPropagation(currentReport.domain, currentDnsType);
    }
  }
}

async function loadHistory() {
  if (extApi?.storage?.local?.get) {
    try {
      const data = await extApi.storage.local.get(HISTORY_KEY);
      if (Array.isArray(data?.[HISTORY_KEY])) historyCache = data[HISTORY_KEY];
    } catch {
      // Ignore storage access failures outside extension contexts.
    }
  }
  renderHistory();
}

async function saveHistory(next) {
  historyCache = next;
  if (extApi?.storage?.local?.set) {
    try {
      await extApi.storage.local.set({ [HISTORY_KEY]: next });
    } catch {
      // Ignore storage errors in standalone contexts.
    }
  }
  renderHistory();
}

function renderHistory() {
  clearNode(historyList);
  if (!historyCache.length) {
    historySection.classList.add("hidden");
    return;
  }
  historyTitle.textContent = `Recent (${historyCache.length})`;
  for (const item of historyCache) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item-btn";

    const dom = document.createElement("span");
    dom.textContent = item.domain;
    const meta = document.createElement("span");
    meta.className = "history-item-meta";
    meta.textContent = item.host || item.builtWith || "";

    btn.appendChild(dom);
    btn.appendChild(meta);
    btn.addEventListener("click", () => runLookup(item.domain));
    li.appendChild(btn);
    historyList.appendChild(li);
  }
  historySection.classList.remove("hidden");
}

let activeTabUrl = "";
const activeOverlays = new Set();

async function scanActiveTabLiveInfo(targetDomain) {
  if (!extApi?.scripting?.executeScript || !extApi?.tabs?.query) return null;
  const cleanTarget = targetDomain.replace(/^www\./, "");
  const cleanActive = activeTabHost.replace(/^www\./, "");
  if (!cleanActive || cleanActive !== cleanTarget) return null;

  try {
    const tabs = await extApi.tabs.query({ active: true, currentWindow: true });
    const tabId = tabs?.[0]?.id;
    if (!tabId) return null;

    const mainCollector = async () => {
      const attr = (sel, name) => document.querySelector(sel)?.getAttribute(name) || "";
      const safe = (fn, fallback) => {
        try {
          return fn();
        } catch {
          return fallback;
        }
      };
      const sanitize = (val, depth = 0, seen = new WeakSet()) => {
        if (val === null || val === undefined) return val ?? null;
        if (typeof val === "string") return val.length > 500 ? `${val.slice(0, 500)}…` : val;
        if (typeof val === "number" || typeof val === "boolean") return val;
        if (typeof val === "function") return "[Function]";
        if (typeof val !== "object") return String(val);
        if (typeof Node !== "undefined" && val instanceof Node) return `[${val.nodeName}]`;
        if (seen.has(val)) return "[Circular]";
        if (depth >= 4) return Array.isArray(val) ? "[Array]" : "[Object]";
        seen.add(val);
        if (Array.isArray(val)) return val.slice(0, 25).map((item) => sanitize(item, depth + 1, seen));
        const out = {};
        const keys = Object.keys(val).slice(0, 30);
        for (const k of keys) out[k] = sanitize(val[k], depth + 1, seen);
        return out;
      };

      const globals = [];
      for (const key of [
        "__NEXT_DATA__",
        "__NUXT__",
        "__remixContext",
        "React",
        "Vue",
        "ng",
        "Shopify",
        "jQuery",
        "Alpine",
        "htmx",
        "gsap",
        "zE",
        "google_tag_manager",
        "fbq",
        "posthog",
        "plausible",
        "fathom",
        "hj",
        "clarity",
        "analytics",
        "mixpanel",
        "Stripe",
        "turnstile",
        "grecaptcha",
        "Intercom",
        "klaviyo",
        "__SENTRY__",
        "$crisp",
        "Calendly",
        "Cal",
      ]) {
        if (safe(() => Boolean(window[key]), false)) globals.push(key);
      }

      const htmlHints = [];
      if (document.getElementById("__next") || document.querySelector("script[src*='/_next/']")) htmlHints.push("next");
      if (document.querySelector("[data-astro-cid], astro-island")) htmlHints.push("astro");
      if (document.querySelector("[ng-version]")) htmlHints.push("ng");
      if (document.querySelector("html[data-wf-domain]")) htmlHints.push("webflow");
      if (document.body?.className?.includes("woocommerce")) htmlHints.push("woocommerce");
      if (document.querySelector(".elementor, [data-elementor-type]")) htmlHints.push("elementor");
      if (document.querySelector("link[href*='tailwind'], style[data-tailwind]")) htmlHints.push("tailwind");
      if (document.querySelector("[x-data]")) htmlHints.push("alpine");
      if (document.querySelector("[hx-get], [hx-post]")) htmlHints.push("htmx");

      const scriptEls = Array.from(document.querySelectorAll("script[src]"));
      const gtmScriptUrls = scriptEls
        .map((s) => s.src || s.getAttribute("src") || "")
        .filter((u) => /gtm\.js/i.test(u));

      const urls = Array.from(document.querySelectorAll("script[src], link[href], img[src]"), (el) =>
        el.src || el.href || el.getAttribute("src") || el.getAttribute("href") || "",
      );
      const resourceUrls = safe(
        () => performance.getEntriesByType("resource").map((e) => e.name).slice(0, 300),
        [],
      );
      const inlineText = Array.from(document.querySelectorAll("script:not([src])"), (s) => s.textContent || "")
        .join("\n")
        .slice(0, 40000);

      for (const m of inlineText.match(/\bGTM-[A-Z0-9]{4,12}\b|\bG-[A-Z0-9]{6,12}\b/g) || []) {
        urls.push(m);
      }

      const runtime = {
        gtmIds: safe(
          () => Object.keys(window.google_tag_manager || {}).filter((k) => /^(GTM|G|AW|DC)-/.test(k)),
          [],
        ),
        metaPixelIds: safe(() => (window.fbq?.getState?.()?.pixels || []).map((p) => String(p.id)), []),
        tiktokIds: safe(() => Object.keys(window.ttq?._i || {}), []),
        linkedinIds: safe(() => {
          const out = [];
          if (window._linkedin_partner_id) out.push(String(window._linkedin_partner_id));
          if (Array.isArray(window._linkedin_data_partner_ids)) {
            for (const x of window._linkedin_data_partner_ids) out.push(String(x));
          }
          return out;
        }, []),
        pinterestIds: safe(() => (window.pintrk?.tagId ? [String(window.pintrk.tagId)] : []), []),
        cmps: safe(() => {
          const list = [];
          if (window.OneTrust) list.push("OneTrust");
          if (window.Cookiebot) list.push("Cookiebot");
          if (window.cookieyes) list.push("CookieYes");
          if (window.UC_UI) list.push("Usercentrics");
          if (window.complianz) list.push("Complianz");
          if (window.axeptioSettings) list.push("Axeptio");
          if (window.Osano) list.push("Osano");
          return list;
        }, []),
      };

      const dataLayer = safe(
        () => (Array.isArray(window.dataLayer) ? window.dataLayer.slice(0, 100).map((item) => sanitize(item)) : []),
        [],
      );

      const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"), (h) => ({
        tag: h.tagName,
        text: (h.textContent || "").replace(/\s+/g, " ").trim().slice(0, 90),
      })).slice(0, 80);

      const links = Array.from(document.querySelectorAll("a[href]"), (a) => ({
        href: a.getAttribute("href") || "",
        rel: a.getAttribute("rel") || "",
      })).slice(0, 400);

      const images = Array.from(document.querySelectorAll("img"), (img) => ({
        alt: img.getAttribute("alt"),
        width: img.getAttribute("width") || (img.naturalWidth ? String(img.naturalWidth) : ""),
        height: img.getAttribute("height") || (img.naturalHeight ? String(img.naturalHeight) : ""),
      })).slice(0, 300);

      const wordCount = safe(
        () => ((document.body?.innerText || "").trim().match(/\S+/g) || []).length,
        0,
      );

      const fonts = [];
      for (const [role, sel] of [
        ["H1", "h1"],
        ["H2", "h2"],
        ["Body", "body"],
        ["Button", "button, a"],
      ]) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const st = safe(() => getComputedStyle(el), null);
        if (st) fonts.push({ role, family: st.fontFamily, size: st.fontSize, weight: st.fontWeight });
      }
      const colors = [];
      const sampleEls = [document.body, document.querySelector("header"), ...Array.from(document.querySelectorAll("h1, h2, p, a, button, section, main")).slice(0, 40)].filter(Boolean);
      for (const el of sampleEls) {
        const st = safe(() => getComputedStyle(el), null);
        if (st) {
          colors.push(st.backgroundColor, st.color);
        }
      }

      const grab = async (path, readText = false) => {
        try {
          const r = await fetch(path, { signal: AbortSignal.timeout(2500), credentials: "omit" });
          return { status: r.status, text: readText && r.ok ? (await r.text()).slice(0, 8192) : "" };
        } catch {
          return { status: 0, text: "" };
        }
      };
      const grabHeaders = async () => {
        try {
          const r = await fetch(window.location.href, { method: "HEAD", signal: AbortSignal.timeout(2500), credentials: "omit" });
          return Object.fromEntries(r.headers.entries());
        } catch {
          return {};
        }
      };
      const [robotsTxt, sitemapXml, llmsTxt, rawHeaders] = await Promise.all([
        grab("/robots.txt", true),
        grab("/sitemap.xml", false),
        grab("/llms.txt", false),
        grabHeaders(),
      ]);

      return {
        snapshot: {
          url: window.location.href,
          protocol: window.location.protocol,
          urls,
          metaGenerator: attr('meta[name="generator"]', "content"),
          globals,
          htmlHints,
          title: document.title || "",
          description: attr('meta[name="description"]', "content"),
          canonical: document.querySelector('link[rel="canonical"]')?.href || "",
          robots: attr('meta[name="robots"]', "content"),
          h1Count: headings.filter((h) => h.tag === "H1").length,
          ogTitle: attr('meta[property="og:title"]', "content"),
          ogImage: attr('meta[property="og:image"]', "content"),
          jsonLdRaw: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (el) => el.textContent || ""),
          headings,
          links,
          images,
          wordCount,
        },
        siteFiles: { robotsTxt, sitemapXml, llmsTxt },
        rawHeaders,
        designSnapshot: { fonts, colors },
        trackingSnapshot: {
          pageHost: window.location.hostname,
          urls,
          resourceUrls,
          gtmScriptUrls,
          inlineText,
          dataLayer,
          runtime,
        },
      };
    };

    let res;
    try {
      res = await extApi.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mainCollector });
    } catch {
      res = await extApi.scripting.executeScript({ target: { tabId }, func: mainCollector });
    }

    const payload = res?.[0]?.result;
    if (!payload?.snapshot) return null;
    return {
      ...parseWpAssetsFromUrls(payload.snapshot.urls, payload.snapshot.protocol),
      stack: detectTechAndPixels(payload.snapshot),
      audit: analyzeSiteAudit(payload.snapshot, payload.siteFiles),
      seo: analyzePageSeo(payload.snapshot),
      design: analyzeTypographyAndColors(payload.designSnapshot),
      liveHeaders: parseResponseHeaders(payload.rawHeaders),
      tracking: analyzeTracking(payload.trackingSnapshot),
    };
  } catch {
    return null;
  }
}

function addChip(container, text, cls = "") {
  const chip = document.createElement("span");
  chip.className = `stack-chip ${cls}`.trim();
  chip.textContent = text;
  container.appendChild(chip);
}

function renderTrackingSection(liveTabInfo) {
  clearNode(trackingChips);
  clearNode(consentRow);
  clearNode(datalayerEvents);
  clearNode(trackingQaList);

  const tr = liveTabInfo?.tracking;
  if (!tr) {
    copyDataLayerBtn.classList.add("hidden");
    consentRow.classList.add("hidden");
    datalayerEvents.classList.add("hidden");
    trackingQaList.classList.add("hidden");
    const empty = document.createElement("p");
    empty.className = "sec-muted";
    empty.textContent = "Open site in active tab to inspect GTM, pixel IDs, dataLayer events, and Consent Mode.";
    trackingChips.appendChild(empty);
    return;
  }

  for (const id of tr.gtmIds) addChip(trackingChips, id, "stack-chip-analytics");
  for (const host of tr.sgtmHosts) addChip(trackingChips, `sGTM: ${host}`, "stack-chip-service");
  for (const id of tr.ga4Ids) addChip(trackingChips, id, "stack-chip-analytics");
  for (const id of tr.googleAdsIds) addChip(trackingChips, id, "stack-chip-analytics");
  for (const id of tr.floodlightIds) addChip(trackingChips, id, "stack-chip-analytics");
  for (const id of tr.legacyUaIds) addChip(trackingChips, `Legacy ${id}`, "stack-chip-warn");
  for (const id of tr.metaPixelIds) addChip(trackingChips, `Meta: ${id}`, "stack-chip-service");
  for (const id of tr.tiktokIds) addChip(trackingChips, `TikTok: ${id}`, "stack-chip-service");
  for (const id of tr.linkedinIds) addChip(trackingChips, `LinkedIn: ${id}`, "stack-chip-service");
  for (const id of tr.bingIds) addChip(trackingChips, `Bing UET: ${id}`, "stack-chip-service");
  for (const id of tr.pinterestIds) addChip(trackingChips, `Pinterest: ${id}`, "stack-chip-service");
  for (const id of tr.redditIds) addChip(trackingChips, `Reddit: ${id}`, "stack-chip-service");
  for (const id of tr.snapchatIds) addChip(trackingChips, `Snap: ${id}`, "stack-chip-service");
  for (const id of tr.xIds) addChip(trackingChips, `X: ${id}`, "stack-chip-service");
  for (const cmp of tr.cmps) addChip(trackingChips, `CMP: ${cmp}`);

  if (!trackingChips.childElementCount) {
    const empty = document.createElement("p");
    empty.className = "sec-muted";
    empty.textContent = "No GTM containers or ad pixels detected on this page.";
    trackingChips.appendChild(empty);
  }

  if (tr.consentMode.detected || tr.cmps.length) {
    addChip(
      consentRow,
      tr.consentMode.v2Complete ? "Consent Mode v2 ✓" : tr.consentMode.detected ? "Consent Mode partial" : "Consent Mode missing",
      tr.consentMode.v2Complete ? "header-chip is-ok" : "header-chip is-miss",
    );
    for (const sig of ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"]) {
      const val = tr.consentMode[sig];
      if (val) addChip(consentRow, `${sig}: ${val}`, val === "granted" ? "header-chip is-ok" : "");
    }
    consentRow.classList.remove("hidden");
  } else {
    consentRow.classList.add("hidden");
  }

  if (tr.dataLayerCount > 0) {
    copyDataLayerBtn.classList.remove("hidden");
    const items = tr.dataLayerPreview.slice(-20).reverse();
    items.forEach((entry, idx) => {
      const realIndex = tr.dataLayerPreview.length - 1 - idx;
      const details = document.createElement("details");
      details.className = "dl-item";

      const summary = document.createElement("summary");
      summary.className = "dl-summary";
      const label =
        entry && typeof entry === "object" && !Array.isArray(entry) && entry.event
          ? `#${realIndex} ${entry.event}`
          : Array.isArray(entry)
            ? `#${realIndex} [${String(entry[0] ?? "cmd")}]`
            : `#${realIndex} push`;
      const left = document.createElement("span");
      left.textContent = label;
      const right = document.createElement("span");
      right.className = "sec-muted";
      right.textContent = "JSON";
      summary.appendChild(left);
      summary.appendChild(right);

      const pre = document.createElement("pre");
      pre.className = "dl-pre";
      pre.textContent = JSON.stringify(entry, null, 2);

      details.appendChild(summary);
      details.appendChild(pre);
      datalayerEvents.appendChild(details);
    });
    datalayerEvents.classList.remove("hidden");
  } else {
    copyDataLayerBtn.classList.add("hidden");
    datalayerEvents.classList.add("hidden");
  }

  if (tr.qaIssues.length) {
    for (const issue of tr.qaIssues) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const left = document.createElement("span");
      left.textContent = issue.text;
      const badge = document.createElement("span");
      badge.className = "badge tone-slow";
      badge.textContent = `-${issue.points} pts`;
      li.appendChild(left);
      li.appendChild(badge);
      trackingQaList.appendChild(li);
    }
    trackingQaList.classList.remove("hidden");
  } else {
    trackingQaList.classList.add("hidden");
  }
}

function renderStackTab(report, liveTabInfo) {
  clearNode(stackChips);
  clearNode(fontsList);
  clearNode(colorSwatches);

  const hasLive = Boolean(liveTabInfo?.stack && liveTabInfo?.audit);
  if (!hasLive) {
    stackTabNote.textContent = `Open ${report?.domain || "this site"} in the active tab and re-run to inspect live pixels, fonts, colors, and dataLayer payloads.`;
    stackTabNote.classList.remove("hidden");
  } else {
    stackTabNote.classList.add("hidden");
  }

  if (hasLive) {
    for (const fw of liveTabInfo.stack.frameworks) addChip(stackChips, fw);
    for (const an of liveTabInfo.stack.analytics) addChip(stackChips, an, "stack-chip-analytics");
    for (const sv of liveTabInfo.stack.services) addChip(stackChips, sv, "stack-chip-service");
  } else if (report?.build?.name) {
    addChip(stackChips, report.build.version ? `${report.build.name} ${report.build.version}` : report.build.name);
    for (const addon of report.build.addons || []) addChip(stackChips, addon, "stack-chip-service");
  }

  if (!stackChips.childElementCount) {
    const empty = document.createElement("p");
    empty.className = "sec-muted";
    empty.textContent = "No frameworks or tracking pixels detected.";
    stackChips.appendChild(empty);
  }

  renderTrackingSection(liveTabInfo);

  const design = liveTabInfo?.design;
  if (design && (design.fonts.length || design.colors.length)) {
    for (const f of design.fonts) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const left = document.createElement("span");
      left.textContent = `${f.role}: ${f.family}`;
      const badge = document.createElement("span");
      badge.className = "badge tone-ok";
      badge.textContent = `${f.size} · w${f.weight}`;
      li.appendChild(left);
      li.appendChild(badge);
      fontsList.appendChild(li);
    }
    for (const hex of design.colors) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch-btn";
      const dot = document.createElement("span");
      dot.className = "swatch-dot";
      dot.style.backgroundColor = hex;
      const lbl = document.createElement("span");
      lbl.textContent = hex;
      btn.appendChild(dot);
      btn.appendChild(lbl);
      btn.addEventListener("click", async () => {
        const ok = await copyText(hex);
        lbl.textContent = ok ? "Copied!" : hex;
        setTimeout(() => {
          lbl.textContent = hex;
        }, 1100);
      });
      colorSwatches.appendChild(btn);
    }
  } else {
    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = "Open site in active tab to inspect computed fonts & hex palette.";
    fontsList.appendChild(li);
  }
}

function renderSeoTab(report, liveTabInfo) {
  clearNode(seoStats);
  clearNode(guardrailList);
  clearNode(headingOutlineList);
  clearNode(schemaChips);

  const hasLive = Boolean(liveTabInfo?.audit && liveTabInfo?.seo);
  if (!hasLive) {
    seoTabNote.textContent = `Open ${report?.domain || "this site"} in the active tab to inspect SERP card, H1–H6 tree, guardrails, and page overlays.`;
    seoTabNote.classList.remove("hidden");
    serpCard.classList.add("hidden");
    seoStats.classList.add("hidden");
    headingsOutlineCard.classList.add("hidden");
    for (const btn of overlayButtons) btn.disabled = true;

    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = "Active tab required for live robots.txt, canonical, H1, sitemap.xml, and llms.txt checks.";
    guardrailList.appendChild(li);

    const schemaEmpty = document.createElement("p");
    schemaEmpty.className = "sec-muted";
    schemaEmpty.textContent = "Open site in active tab to inspect JSON-LD & Open Graph tags.";
    schemaChips.appendChild(schemaEmpty);
    return;
  }

  for (const btn of overlayButtons) btn.disabled = false;
  seoTabNote.classList.add("hidden");

  const seo = liveTabInfo.seo;
  serpUrl.textContent = seo.serp.url;
  serpTitle.textContent = seo.serp.title;
  serpDesc.textContent = seo.serp.description;
  serpCard.classList.remove("hidden");

  const stats = [
    [seo.wordCount.toLocaleString(), seo.readingMinutes ? `${seo.readingMinutes}m read` : "Words"],
    [String(seo.links.total), `${seo.links.internal}in · ${seo.links.external}ext`],
    [String(seo.images.missingAlt), "No-alt imgs"],
    [String(seo.outline.length), seo.skippedLevels.length ? seo.skippedLevels[0] : "Headings"],
  ];
  for (const [num, lbl] of stats) {
    const card = document.createElement("div");
    card.className = "seo-stat-card";
    const n = document.createElement("span");
    n.className = "seo-stat-num";
    n.textContent = num;
    const l = document.createElement("span");
    l.className = "seo-stat-lbl";
    l.textContent = lbl;
    card.appendChild(n);
    card.appendChild(l);
    seoStats.appendChild(card);
  }
  seoStats.classList.remove("hidden");

  for (const item of liveTabInfo.audit.guardrails) {
    const li = document.createElement("li");
    li.className = "sec-row";
    const left = document.createElement("span");
    left.textContent = `${item.label} — ${item.detail}`;
    const badge = document.createElement("span");
    const tone = item.status === "ok" ? "tone-fast" : item.status === "risk" ? "tone-slow" : "tone-ok";
    badge.className = `badge ${tone}`;
    badge.textContent = item.status === "ok" ? "Pass" : item.status === "risk" ? "Trap" : "Warn";
    li.appendChild(left);
    li.appendChild(badge);
    guardrailList.appendChild(li);
  }

  if (seo.outline.length) {
    headingOutlineTitle.textContent = `Heading outline (${seo.outline.length})`;
    for (const h of seo.outline) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const left = document.createElement("span");
      left.textContent = h.text || "(empty)";
      const badge = document.createElement("span");
      badge.className = "badge tone-ok";
      badge.textContent = h.tag;
      li.appendChild(left);
      li.appendChild(badge);
      headingOutlineList.appendChild(li);
    }
    headingsOutlineCard.classList.remove("hidden");
  } else {
    headingsOutlineCard.classList.add("hidden");
  }

  for (const typeName of liveTabInfo.audit.schemaTypes) {
    addChip(schemaChips, `@${typeName}`);
  }
  if (liveTabInfo.audit.invalidJsonLdCount > 0) {
    addChip(schemaChips, `Invalid JSON-LD (${liveTabInfo.audit.invalidJsonLdCount})`, "header-chip is-miss");
  }
  addChip(
    schemaChips,
    liveTabInfo.audit.social.ogTitle ? "✓ og:title" : "✗ og:title",
    liveTabInfo.audit.social.ogTitle ? "header-chip is-ok" : "header-chip is-miss",
  );
  addChip(
    schemaChips,
    liveTabInfo.audit.social.ogImage ? "✓ og:image" : "✗ og:image",
    liveTabInfo.audit.social.ogImage ? "header-chip is-ok" : "header-chip is-miss",
  );
}

function renderSecurityTab(report, liveTabInfo) {
  clearNode(liveHeadersList);
  clearNode(allHeadersList);
  const lh = liveTabInfo?.liveHeaders;
  if (lh && lh.all.length) {
    if (lh.cacheStatus) {
      cacheStatusPill.textContent = `${lh.cacheStatus.header}: ${lh.cacheStatus.value}`;
      cacheStatusPill.className = `badge ${lh.cacheStatus.hit ? "tone-fast" : "tone-ok"}`;
      cacheStatusPill.classList.remove("hidden");
    } else {
      cacheStatusPill.classList.add("hidden");
    }
    const listToShow = lh.highlights.length ? lh.highlights : lh.all.slice(0, 6);
    for (const [k, v] of listToShow) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const keySpan = document.createElement("span");
      keySpan.textContent = k;
      const valSpan = document.createElement("span");
      valSpan.className = "sec-hop-url";
      valSpan.textContent = v;
      li.appendChild(keySpan);
      li.appendChild(valSpan);
      liveHeadersList.appendChild(li);
    }
    for (const [k, v] of lh.all) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const keySpan = document.createElement("span");
      keySpan.textContent = k;
      const valSpan = document.createElement("span");
      valSpan.className = "sec-hop-url";
      valSpan.textContent = v;
      li.appendChild(keySpan);
      li.appendChild(valSpan);
      allHeadersList.appendChild(li);
    }
    allHeadersDetails.classList.remove("hidden");
  } else {
    cacheStatusPill.classList.add("hidden");
    allHeadersDetails.classList.add("hidden");
    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = "Open site in active tab to inspect live HTTP response headers & CDN cache HIT/MISS.";
    liveHeadersList.appendChild(li);
  }

  const sec = buildSecurityChecks(report, liveTabInfo);

  clearNode(redirectList);
  if (!sec.redirects.length) {
    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = "No redirect hops captured over HTTP.";
    redirectList.appendChild(li);
  } else {
    for (const hop of sec.redirects) {
      const li = document.createElement("li");
      li.className = "sec-row";

      const urlSpan = document.createElement("span");
      urlSpan.className = "sec-hop-url";
      urlSpan.textContent = hop.url;

      const badge = document.createElement("span");
      const okStatus = hop.status >= 200 && hop.status < 400;
      badge.className = `badge ${okStatus ? "tone-fast" : "tone-slow"}`;
      badge.textContent = `${hop.status} · ${hop.ms}ms`;

      li.appendChild(urlSpan);
      li.appendChild(badge);
      redirectList.appendChild(li);
    }
  }

  clearNode(headerChips);
  if (!sec.headers.length) {
    const empty = document.createElement("p");
    empty.className = "sec-muted";
    empty.textContent = "Site did not answer HTTP headers.";
    headerChips.appendChild(empty);
  } else {
    for (const hdr of sec.headers) {
      const chip = document.createElement("span");
      chip.className = `header-chip ${hdr.ok ? "is-ok" : "is-miss"}`;
      chip.textContent = `${hdr.ok ? "✓" : "✗"} ${hdr.label}`;
      headerChips.appendChild(chip);
    }
  }

  clearNode(exposureList);
  if (!sec.exposures.length) {
    exposureCard.classList.add("hidden");
  } else {
    exposureCard.classList.remove("hidden");
    for (const item of sec.exposures) {
      const li = document.createElement("li");
      li.className = "sec-row";

      const left = document.createElement("span");
      left.textContent = `${item.label} — ${item.detail}`;

      const badge = document.createElement("span");
      badge.className = `badge ${item.ok ? "tone-fast" : "tone-slow"}`;
      badge.textContent = item.ok ? "Safe" : "Risk";

      li.appendChild(left);
      li.appendChild(badge);
      exposureList.appendChild(li);
    }
  }
}

function renderDnsPropagation(data) {
  dnsStatusBanner.classList.remove("hidden", "dns-banner-ok", "dns-banner-warn", "dns-banner-neutral");
  if (data.status === "propagated") {
    dnsStatusBanner.classList.add("dns-banner-ok");
  } else if (data.status === "updating" || data.status === "error") {
    dnsStatusBanner.classList.add("dns-banner-warn");
  } else {
    dnsStatusBanner.classList.add("dns-banner-neutral");
  }
  dnsStatusBanner.textContent = data.summary;

  clearNode(dnsResolverList);
  for (const r of data.resolvers || []) {
    const li = document.createElement("li");
    li.className = "dns-row";

    const top = document.createElement("div");
    top.className = "dns-row-top";

    const title = document.createElement("span");
    title.textContent = `${r.name} (${r.ip})`;

    const meta = document.createElement("span");
    meta.className = "dns-meta";
    meta.textContent = `${r.region} · ${r.ttl !== undefined ? `TTL ${r.ttl}s · ` : ""}${r.ms}ms`;

    top.appendChild(title);
    top.appendChild(meta);
    li.appendChild(top);

    const recsWrap = document.createElement("div");
    recsWrap.className = "dns-records";
    if (!r.ok) {
      const errSpan = document.createElement("span");
      errSpan.className = "sec-muted";
      errSpan.textContent = `Unreachable (${r.error || "timeout"})`;
      recsWrap.appendChild(errSpan);
    } else if (!r.records?.length) {
      const noneSpan = document.createElement("span");
      noneSpan.className = "sec-muted";
      noneSpan.textContent = `No ${data.type} records`;
      recsWrap.appendChild(noneSpan);
    } else {
      for (const rec of r.records) {
        const code = document.createElement("code");
        code.className = "dns-record-code";
        code.textContent = rec;
        recsWrap.appendChild(code);
      }
    }
    li.appendChild(recsWrap);
    dnsResolverList.appendChild(li);
  }
}

async function loadDnsPropagation(domain, type) {
  if (!domain) return;
  if (dnsController) dnsController.abort("superseded");
  const controller = new AbortController();
  dnsController = controller;
  const seq = ++dnsSeq;

  dnsWebLink.href = `https://changemyhost.com/tools/dns-propagation-checker/?site=${encodeURIComponent(domain)}&type=${encodeURIComponent(type)}`;
  dnsStatusBanner.classList.add("hidden");
  clearNode(dnsResolverList);
  dnsSkeleton.classList.remove("hidden");

  try {
    const res = await fetch(
      `${DNS_PROP_API}?site=${encodeURIComponent(domain)}&type=${encodeURIComponent(type)}`,
      { signal: controller.signal },
    );
    if (seq !== dnsSeq) return;
    dnsSkeleton.classList.add("hidden");
    if (!res.ok) {
      dnsStatusBanner.className = "dns-banner dns-banner-warn";
      dnsStatusBanner.textContent = (await res.text()) || `HTTP ${res.status}`;
      return;
    }
    const data = await res.json();
    if (seq !== dnsSeq) return;
    dnsLoadedForKey = `${domain}:${type}`;
    renderDnsPropagation(data);
  } catch {
    if (seq !== dnsSeq || controller.signal.reason === "superseded") return;
    dnsSkeleton.classList.add("hidden");
    dnsStatusBanner.className = "dns-banner dns-banner-warn";
    dnsStatusBanner.textContent = "Could not load global DNS networks right now.";
  }
}

function renderReport(report, liveTabInfo = null) {
  currentReport = report;
  currentLiveTabInfo = liveTabInfo;
  dnsLoadedForKey = "";
  reportDomain.textContent = report.domain;
  unreachableNote.classList.toggle("hidden", Boolean(report.reachable));

  const gradeInfo = computeSiteGrade(report, liveTabInfo);
  gradePill.textContent = `Grade ${gradeInfo.grade} · ${gradeInfo.score}/100`;
  gradePill.style.backgroundColor = gradeInfo.color;
  gradePill.title = gradeInfo.reasons.length ? gradeInfo.reasons.join(", ") : gradeInfo.label;
  gradePill.classList.remove("hidden");
  updateTabBadge(report.domain, gradeInfo);

  clearNode(riskAlerts);
  const alerts = computeRiskAlerts(report, new Date(), liveTabInfo);
  for (const alert of alerts) {
    const li = document.createElement("li");
    li.className = alert.tone === "info" ? "risk-alert risk-alert-info" : "risk-alert";
    li.textContent = alert.text;
    riskAlerts.appendChild(li);
  }
  riskAlerts.classList.toggle("hidden", alerts.length === 0);

  clearNode(reportRows);
  for (const row of buildRows(report, liveTabInfo)) {
    const item = document.createElement("div");
    item.className = row.highlight ? "row row-highlight" : "row";

    const top = document.createElement("div");
    top.className = "row-top";

    const dt = document.createElement("dt");
    dt.className = "row-label";
    dt.textContent = row.label;

    const dd = document.createElement("dd");
    dd.className = "row-value-wrap";

    const val = document.createElement("span");
    val.textContent = row.value;
    dd.appendChild(val);

    if (row.badge) {
      const badge = document.createElement("span");
      badge.className = `badge tone-${row.tone || "ok"}`;
      badge.textContent = row.badge;
      dd.appendChild(badge);
    }

    top.appendChild(dt);
    top.appendChild(dd);
    item.appendChild(top);

    if (row.detail) {
      const detail = document.createElement("p");
      detail.className = "row-detail";
      detail.textContent = row.detail;
      item.appendChild(detail);
    }

    reportRows.appendChild(item);
  }

  renderStackTab(report, liveTabInfo);
  renderSeoTab(report, liveTabInfo);
  renderSecurityTab(report, liveTabInfo);

  const extLinks = externalToolLinks(report.domain);
  compareLink.href = extLinks.compare;
  pagespeedLink.href = extLinks.pagespeed;
  mxtoolboxLink.href = extLinks.mxtoolbox;

  quoteCta.href = `https://changemyhost.com/contact/?website=${encodeURIComponent(
    report.domain,
  )}&from=extension`;
  quoteCta.textContent = gradeCtaCopy(gradeInfo, report.domain);

  const match = hostMigrationFor(report.host?.name);
  if (match) {
    migrationLink.href = match.url;
    migrationLink.textContent = `Moving off ${match.name}? Read our zero-downtime guide →`;
    migrationLink.classList.remove("hidden");
  } else {
    migrationLink.classList.add("hidden");
  }

  reportSection.classList.remove("hidden");
  setActiveTab(activeTabName);
}

async function runLookup(rawInput) {
  const host = extractHostname(rawInput);
  if (!host) {
    if (activeController) activeController.abort("cancelled");
    requestSeq += 1;
    setLoading(false);
    reportSection.classList.add("hidden");
    setStatus("");
    setError("Enter a public website domain (for example: mybakery.com).");
    submitBtn.disabled = false;
    return;
  }

  lastQuery = host;
  domainInput.value = host;
  setError("");
  setStatus("");
  reportSection.classList.add("hidden");
  setLoading(true);
  submitBtn.disabled = true;

  if (activeController) activeController.abort("superseded");
  const seq = ++requestSeq;
  const controller = new AbortController();
  activeController = controller;
  const timer = setTimeout(() => controller.abort("timeout"), 12000);

  try {
    const [res, liveTabInfo] = await Promise.all([
      fetch(`${API_BASE}?site=${encodeURIComponent(host)}`, { signal: controller.signal }),
      scanActiveTabLiveInfo(host),
    ]);
    if (seq !== requestSeq) return;
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || `Lookup returned HTTP ${res.status}`);
    }
    const report = await res.json();
    if (seq !== requestSeq) return;
    setLoading(false);
    renderReport(report, liveTabInfo);
    await saveHistory(upsertHistory(historyCache, report));
  } catch (err) {
    if (
      seq !== requestSeq ||
      controller.signal.reason === "superseded" ||
      controller.signal.reason === "cancelled"
    ) {
      return;
    }
    setLoading(false);
    const timedOut = controller.signal.reason === "timeout";
    const msg = timedOut
      ? `Lookup timed out for ${host}.`
      : err instanceof Error && err.message
        ? err.message
        : "Could not inspect this site right now.";
    setError(msg, true);
  } finally {
    clearTimeout(timer);
    if (seq === requestSeq) {
      activeController = null;
      submitBtn.disabled = false;
    }
  }
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for extension popups without clipboard-write focus.
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    return document.execCommand("copy");
  } finally {
    ta.remove();
  }
}

function wireCopyButton(btn, label, getter) {
  btn.addEventListener("click", async () => {
    if (!currentReport) return;
    const text = getter();
    try {
      const ok = await copyText(text);
      btn.textContent = ok ? "Copied!" : "Failed";
    } catch {
      btn.textContent = "Failed";
    }
    setTimeout(() => {
      btn.textContent = label;
    }, 1500);
  });
}

async function getActiveTabMeta() {
  if (!extApi?.tabs?.query) return { id: null, url: "" };
  try {
    const tabs = await extApi.tabs.query({ active: true, currentWindow: true });
    return { id: tabs?.[0]?.id ?? null, url: tabs?.[0]?.url || "" };
  } catch {
    return { id: null, url: "" };
  }
}

for (const btn of tabButtons) {
  btn.addEventListener("click", () => {
    setActiveTab(btn.dataset.tab || "overview");
  });
}

for (const btn of dnsTypeButtons) {
  btn.addEventListener("click", () => {
    const nextType = btn.dataset.type || "A";
    currentDnsType = nextType;
    for (const b of dnsTypeButtons) {
      b.classList.toggle("is-active", b === btn);
    }
    if (currentReport?.domain) {
      loadDnsPropagation(currentReport.domain, nextType);
    }
  });
}

dnsRefreshBtn.addEventListener("click", () => {
  if (currentReport?.domain) {
    dnsLoadedForKey = "";
    loadDnsPropagation(currentReport.domain, currentDnsType);
  }
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  runLookup(domainInput.value);
});

retryBtn.addEventListener("click", () => {
  if (lastQuery) runLookup(lastQuery);
});

wireCopyButton(copyBtn, "Copy", () => formatPlainTextReport(currentReport, currentLiveTabInfo));
wireCopyButton(copyMdBtn, "MD", () => formatMarkdownReport(currentReport, currentLiveTabInfo));
wireCopyButton(shareBtn, "Share link", () => shareReportUrl(currentReport.domain));
wireCopyButton(copyDataLayerBtn, "Copy dataLayer", () =>
  JSON.stringify(currentLiveTabInfo?.tracking?.dataLayerPreview ?? [], null, 2),
);
wireCopyButton(copyCurlBtn, "Copy curl", () =>
  formatCurlCommand(activeTabUrl || `https://${currentReport?.domain || ""}/`),
);

async function clearActiveSiteData() {
  if (!activeTabId) return;
  clearSiteBtn.disabled = true;
  clearSiteBtn.textContent = "Clearing…";
  try {
    let origin = "";
    let host = "";
    try {
      const u = new URL(activeTabUrl || `https://${currentReport?.domain || ""}/`);
      origin = u.origin;
      host = u.hostname;
    } catch {
      origin = "";
      host = currentReport?.domain || "";
    }

    if (extApi?.browsingData?.remove && origin) {
      const dataTypes = {
        cache: true,
        cookies: true,
        localStorage: true,
        indexedDB: true,
        cacheStorage: true,
        serviceWorkers: true,
      };
      try {
        await extApi.browsingData.remove({ origins: [origin] }, dataTypes);
      } catch {
        if (host) {
          await extApi.browsingData.remove({ hostnames: [host] }, dataTypes).catch(() => {});
        }
      }
    }

    if (extApi?.cookies?.getAll && extApi?.cookies?.remove && host) {
      const found = await extApi.cookies.getAll({ domain: host }).catch(() => []);
      for (const c of found) {
        const proto = c.secure ? "https://" : "http://";
        const dom = String(c.domain || host).replace(/^\./, "");
        await extApi.cookies.remove({ url: `${proto}${dom}${c.path || "/"}`, name: c.name }).catch(() => {});
      }
    }

    if (extApi?.scripting?.executeScript) {
      await extApi.scripting
        .executeScript({
          target: { tabId: activeTabId },
          func: async () => {
            try { localStorage.clear(); } catch {}
            try { sessionStorage.clear(); } catch {}
            try {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            } catch {}
          },
        })
        .catch(() => {});
    }

    if (extApi?.tabs?.reload) {
      await extApi.tabs.reload(activeTabId, { bypassCache: true }).catch(() => {});
    }
    clearSiteBtn.textContent = "Cleared!";
  } catch {
    clearSiteBtn.textContent = "Failed";
  } finally {
    setTimeout(() => {
      clearSiteBtn.textContent = "Clear site data";
      clearSiteBtn.disabled = false;
    }, 1500);
  }
}

clearSiteBtn.addEventListener("click", clearActiveSiteData);

hoverInspectBtn.addEventListener("click", async () => {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  try {
    const res = await extApi.scripting.executeScript({
      target: { tabId: activeTabId },
      func: () => {
        const EXISTING_ID = "__cmh_hover_inspector__";
        const prev = document.getElementById(EXISTING_ID);
        if (prev) {
          window.__cmhHoverCleanup?.();
          return false;
        }

        const toHex = (val) => {
          const m = String(val || "").match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
          if (!m) return val || "";
          return (
            "#" +
            [m[1], m[2], m[3]]
              .map((n) => Number(n).toString(16).padStart(2, "0"))
              .join("")
          );
        };

        const box = document.createElement("div");
        box.id = EXISTING_ID;
        box.style.cssText =
          "position:fixed;z-index:2147483647;pointer-events:none;background:#111827;color:#f9fafb;border:2px solid #fde047;border-radius:10px;padding:7px 10px;font:600 12px/1.4 -apple-system,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.4);max-width:290px;";
        document.body.appendChild(box);

        let lastText = "";
        const onMove = (ev) => {
          const target = ev.target;
          if (!(target instanceof Element) || target === box) return;
          const st = getComputedStyle(target);
          const fam = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
          const fg = toHex(st.color);
          const bg = toHex(st.backgroundColor);
          lastText = `${fam} ${st.fontSize} w${st.fontWeight} | text ${fg} | bg ${bg}`;
          box.textContent = `${lastText} (click to copy, Esc to exit)`;
          box.style.left = `${Math.min(window.innerWidth - 300, ev.clientX + 14)}px`;
          box.style.top = `${Math.min(window.innerHeight - 60, ev.clientY + 14)}px`;
        };
        const cleanup = () => {
          document.removeEventListener("mousemove", onMove, true);
          document.removeEventListener("click", onClick, true);
          document.removeEventListener("keydown", onKey, true);
          box.remove();
          delete window.__cmhHoverCleanup;
        };
        const onClick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (lastText && navigator.clipboard?.writeText) navigator.clipboard.writeText(lastText).catch(() => {});
          cleanup();
        };
        const onKey = (ev) => {
          if (ev.key === "Escape") cleanup();
        };
        window.__cmhHoverCleanup = cleanup;
        document.addEventListener("mousemove", onMove, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("keydown", onKey, true);
        return true;
      },
    });
    hoverInspectBtn.classList.toggle("is-active", Boolean(res?.[0]?.result));
  } catch {
    hoverInspectBtn.classList.remove("is-active");
  }
});

for (const btn of overlayButtons) {
  btn.addEventListener("click", async () => {
    const mode = btn.dataset.overlay;
    if (!mode || !activeTabId || !extApi?.scripting?.executeScript) return;
    const enable = !activeOverlays.has(mode);
    if (enable) activeOverlays.add(mode);
    else activeOverlays.delete(mode);
    btn.classList.toggle("is-active", enable);

    await extApi.scripting
      .executeScript({
        target: { tabId: activeTabId },
        args: [mode, enable],
        func: (m, on) => {
          const styleId = `__cmh_ov_${m}__`;
          document.getElementById(styleId)?.remove();
          for (const el of document.querySelectorAll(`[data-cmh-badge="${m}"]`)) el.remove();
          if (!on) return;

          const style = document.createElement("style");
          style.id = styleId;
          if (m === "missing-alt") {
            style.textContent =
              'img:not([alt]), img[alt=""] { outline: 3px dashed #dc2626 !important; outline-offset: 2px !important; }';
          } else if (m === "nofollow") {
            style.textContent =
              'a[rel*="nofollow"], a[rel*="sponsored"], a[rel*="ugc"] { outline: 2px solid #d97706 !important; background: rgba(253, 224, 71, 0.35) !important; }';
          } else if (m === "headings") {
            style.textContent =
              "h1,h2,h3,h4,h5,h6 { outline: 2px dotted #6d28d9 !important; } [data-cmh-badge='headings'] { display:inline-block;margin-right:6px;padding:1px 5px;border-radius:4px;background:#5b21b6;color:#fde047;font:800 10px/1.2 monospace;vertical-align:middle; }";
            for (const h of document.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
              const badge = document.createElement("span");
              badge.setAttribute("data-cmh-badge", "headings");
              badge.textContent = h.tagName;
              h.prepend(badge);
            }
          }
          document.head.appendChild(style);
        },
      })
      .catch(() => {});
  });
}

exportCsvBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!historyCache.length) return;
  const csv = formatHistoryCsv(historyCache);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "changemyhost-inspections.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

clearHistoryBtn.addEventListener("click", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  await saveHistory([]);
});

(async () => {
  await loadHistory();
  const activeTab = await getActiveTabMeta();
  activeTabUrl = activeTab.url || "";
  const host = extractHostname(activeTab.url);
  activeTabHost = host || "";
  activeTabId = activeTab.id;
  if (host) {
    await runLookup(host);
  } else {
    setStatus("Open any website tab or type a domain above to inspect it.");
  }
})();
