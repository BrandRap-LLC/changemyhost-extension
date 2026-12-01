import {
  analyzeIndexability,
  analyzeMediaAssets,
  analyzeMobileReadiness,
  analyzePageSeo,
  analyzePerformanceVitals,
  analyzeSiteAudit,
  analyzeTracking,
  analyzeTypographyAndColors,
  buildBulkAuditUrl,
  buildMigrationSnapshot,
  buildRows,
  buildSecurityChecks,
  classifyCookie,
  clearFormsInPage,
  computeMigrationDiff,
  computeRenewalOpportunity,
  computeRiskAlerts,
  computeSiteGrade,
  detectTechAndPixels,
  evaluateSocialPreview,
  externalToolLinks,
  extractHostname,
  extractLocalDevHost,
  fillFormsInPage,
  formatBrokenLinksExport,
  formatCurlCommand,
  formatHistoryCsv,
  formatMarkdownReport,
  formatMigrationProofMarkdown,
  formatPlainTextReport,
  generateQaFormProfile,
  gradeCtaCopy,
  hostMigrationFor,
  parseResponseHeaders,
  parseSitemapXml,
  parseWpAssetsFromUrls,
  shareReportUrl,
  upsertHistory,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const API_BASE = "https://changemyhost.com/api/lookup";
const DNS_PROP_API = "https://changemyhost.com/api/dns-propagation";
const HISTORY_KEY = "cmh_recent_reports";
const SNAPSHOTS_KEY = "cmh_migration_snapshots";
const HIDE_TIPS_KEY = "cmh_hide_migration_tips";
const QA_FILL_PREFS_KEY = "cmh_qa_fill_prefs";
const LAST_QA_EMAIL_KEY = "cmh_last_qa_email";
const isSidePanelMode = new URLSearchParams(window.location.search).get("mode") === "sidepanel";

const dockSidepanelBtn = document.getElementById("dock-sidepanel-btn");
const refreshActiveTabBtn = document.getElementById("refresh-active-tab-btn");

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
const glanceBar = document.getElementById("glance-bar");
const glanceGradeBtn = document.getElementById("glance-grade-btn");
const glanceIndexBtn = document.getElementById("glance-index-btn");
const glanceMobileBtn = document.getElementById("glance-mobile-btn");
const fillFormsBtn = document.getElementById("fill-forms-btn");
const qaSettingsBtn = document.getElementById("qa-settings-btn");
const qaFillSettings = document.getElementById("qa-fill-settings");
const qaEmailInput = document.getElementById("qa-email-input");
const qaConsentCheckbox = document.getElementById("qa-consent-checkbox");
const qaRandomizeCheckbox = document.getElementById("qa-randomize-checkbox");
const qaPasswordCheckbox = document.getElementById("qa-password-checkbox");
const screenshotBtn = document.getElementById("screenshot-btn");
const screenshotSaveBtn = document.getElementById("screenshot-save-btn");
const moreToolsBtn = document.getElementById("more-tools-btn");
const moreToolsRow = document.getElementById("more-tools-row");
const fullScreenshotBtn = document.getElementById("full-screenshot-btn");
const clearFormsBtn = document.getElementById("clear-forms-btn");
const copyQaEmailBtn = document.getElementById("copy-qa-email-btn");
const clearSiteBtn = document.getElementById("clear-site-btn");
const hoverInspectBtn = document.getElementById("hover-inspect-btn");
const copyCurlBtn = document.getElementById("copy-curl-btn");
const bulkTabsBtn = document.getElementById("bulk-tabs-btn");
const pinBeforeBtn = document.getElementById("pin-before-btn");
const mobileTabNote = document.getElementById("mobile-tab-note");
const responsiveCard = document.getElementById("responsive-card");
const responsiveViewportPill = document.getElementById("responsive-viewport-pill");
const highlightOverflowBtn = document.getElementById("highlight-overflow-btn");
const responsiveGrid = document.getElementById("responsive-grid");
const responsiveSelectors = document.getElementById("responsive-selectors");
const presetButtons = Array.from(document.querySelectorAll(".preset-btn"));
const rotatePresetsBtn = document.getElementById("rotate-presets-btn");
const compareViewportsBtn = document.getElementById("compare-viewports-btn");
const customVpForm = document.getElementById("custom-vp-form");
const customVpW = document.getElementById("custom-vp-w");
const customVpH = document.getElementById("custom-vp-h");
const mediaCard = document.getElementById("media-card");
const mediaMetaPill = document.getElementById("media-meta-pill");
const mediaMetrics = document.getElementById("media-metrics");
const mediaHeavyList = document.getElementById("media-heavy-list");
const indexabilityCard = document.getElementById("indexability-card");
const checkSitemapBtn = document.getElementById("check-sitemap-btn");
const indexabilityBadge = document.getElementById("indexability-badge");
const indexabilitySummary = document.getElementById("indexability-summary");
const indexabilitySignals = document.getElementById("indexability-signals");
const idxGoogleUrl = document.getElementById("idx-google-url");
const idxGoogleSite = document.getElementById("idx-google-site");
const idxRichResults = document.getElementById("idx-rich-results");
const idxWayback = document.getElementById("idx-wayback");
const idxRobotsUrl = document.getElementById("idx-robots-url");
const idxSitemapUrl = document.getElementById("idx-sitemap-url");
const sitemapStatus = document.getElementById("sitemap-status");
const brokenLinksCard = document.getElementById("broken-links-card");
const checkLinksBtn = document.getElementById("check-links-btn");
const clearLinksBtn = document.getElementById("clear-links-btn");
const brokenLinksStatus = document.getElementById("broken-links-status");
const brokenLinksToolbar = document.getElementById("broken-links-toolbar");
const brokenFilterBtns = Array.from(document.querySelectorAll(".broken-filter-btn"));
const brokenCopyMdBtn = document.getElementById("broken-copy-md-btn");
const brokenCsvBtn = document.getElementById("broken-csv-btn");
const brokenLinksList = document.getElementById("broken-links-list");
const socialCard = document.getElementById("social-card");
const socialCardType = document.getElementById("social-card-type");
const socialThumb = document.getElementById("social-thumb");
const socialThumbEmpty = document.getElementById("social-thumb-empty");
const socialCardDomain = document.getElementById("social-card-domain");
const socialCardTitle = document.getElementById("social-card-title");
const socialCardDesc = document.getElementById("social-card-desc");
const socialWarnings = document.getElementById("social-warnings");
const cookiesCard = document.getElementById("cookies-card");
const cookiesTitle = document.getElementById("cookies-title");
const cookiesBypassBadge = document.getElementById("cookies-bypass-badge");
const cookiesFilterInput = document.getElementById("cookies-filter-input");
const cookiesCopyBtn = document.getElementById("cookies-copy-btn");
const cookiesClearBypassBtn = document.getElementById("cookies-clear-bypass-btn");
const cookiesList = document.getElementById("cookies-list");
const migrationDiffCard = document.getElementById("migration-diff-card");
const diffSubtitle = document.getElementById("diff-subtitle");
const diffVerdictPill = document.getElementById("diff-verdict-pill");
const diffGrid = document.getElementById("diff-grid");
const copyProofBtn = document.getElementById("copy-proof-btn");
const clearPinBtn = document.getElementById("clear-pin-btn");
const vitalsCard = document.getElementById("vitals-card");
const vitalsMetaPill = document.getElementById("vitals-meta-pill");
const vitalsMetrics = document.getElementById("vitals-metrics");
const vitalsWaterfall = document.getElementById("vitals-waterfall");
const waterfallBar = document.getElementById("waterfall-bar");
const waterfallLegend = document.getElementById("waterfall-legend");
const renewalCard = document.getElementById("renewal-card");
const renewalBadge = document.getElementById("renewal-badge");
const hideTipsBtn = document.getElementById("hide-tips-btn");
const renewalHeadline = document.getElementById("renewal-headline");
const renewalDetail = document.getElementById("renewal-detail");
const renewalCtaLink = document.getElementById("renewal-cta-link");
const renewalGuideLink = document.getElementById("renewal-guide-link");
const showTipsBtn = document.getElementById("show-tips-btn");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const panels = {
  overview: document.getElementById("panel-overview"),
  mobile: document.getElementById("panel-mobile"),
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
let snapshotsCache = {};
let hideMigrationTips = false;
let qaFillPrefs = {
  emailPattern: "",
  autoCheckConsent: true,
  randomizePersona: true,
  fillPasswords: false,
};
let rotateViewports = false;
let cookiesCache = [];
let currentCookiesDomain = "";
let currentDiffState = null;
let lastQaEmail = "";
let brokenLinksCache = [];
let brokenLinksFilter = "all";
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

async function loadPrefsAndHistory() {
  if (extApi?.storage?.local?.get) {
    try {
      const data = await extApi.storage.local.get([
        HISTORY_KEY,
        SNAPSHOTS_KEY,
        HIDE_TIPS_KEY,
        QA_FILL_PREFS_KEY,
        LAST_QA_EMAIL_KEY,
      ]);
      if (Array.isArray(data?.[HISTORY_KEY])) historyCache = data[HISTORY_KEY];
      if (data?.[SNAPSHOTS_KEY] && typeof data[SNAPSHOTS_KEY] === "object") {
        snapshotsCache = data[SNAPSHOTS_KEY];
      }
      hideMigrationTips = Boolean(data?.[HIDE_TIPS_KEY]);
      if (typeof data?.[LAST_QA_EMAIL_KEY] === "string") {
        lastQaEmail = data[LAST_QA_EMAIL_KEY];
      }
      if (data?.[QA_FILL_PREFS_KEY] && typeof data[QA_FILL_PREFS_KEY] === "object") {
        qaFillPrefs = {
          emailPattern: String(data[QA_FILL_PREFS_KEY].emailPattern || ""),
          autoCheckConsent: data[QA_FILL_PREFS_KEY].autoCheckConsent !== false,
          randomizePersona: data[QA_FILL_PREFS_KEY].randomizePersona !== false,
          fillPasswords: Boolean(data[QA_FILL_PREFS_KEY].fillPasswords),
        };
      }
    } catch {
      // Ignore storage access failures outside extension contexts.
    }
  }
  qaEmailInput.value = qaFillPrefs.emailPattern;
  qaConsentCheckbox.checked = qaFillPrefs.autoCheckConsent;
  qaRandomizeCheckbox.checked = qaFillPrefs.randomizePersona;
  qaPasswordCheckbox.checked = qaFillPrefs.fillPasswords;
  copyQaEmailBtn.classList.toggle("hidden", !lastQaEmail);
  showTipsBtn.classList.toggle("hidden", !hideMigrationTips);
  renderHistory();
}

async function saveQaFillPrefs(nextPrefs) {
  qaFillPrefs = nextPrefs;
  if (extApi?.storage?.local?.set) {
    try {
      await extApi.storage.local.set({ [QA_FILL_PREFS_KEY]: nextPrefs });
    } catch {
      // Ignore storage failures.
    }
  }
}

async function saveSnapshots(next) {
  snapshotsCache = next;
  if (extApi?.storage?.local?.set) {
    try {
      await extApi.storage.local.set({ [SNAPSHOTS_KEY]: next });
    } catch {
      // Ignore storage errors outside extension contexts.
    }
  }
}

async function setHideTips(hidden) {
  hideMigrationTips = Boolean(hidden);
  showTipsBtn.classList.toggle("hidden", !hideMigrationTips);
  if (extApi?.storage?.local?.set) {
    try {
      await extApi.storage.local.set({ [HIDE_TIPS_KEY]: hideMigrationTips });
    } catch {
      // Ignore storage errors outside extension contexts.
    }
  }
  if (currentReport) {
    renderRenewalCard(currentReport, computeSiteGrade(currentReport, currentLiveTabInfo));
  }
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
        src: img.currentSrc || img.getAttribute("src") || "",
        alt: img.getAttribute("alt"),
        loading: img.getAttribute("loading") || "",
        width: img.getAttribute("width") || (img.naturalWidth ? String(img.naturalWidth) : ""),
        height: img.getAttribute("height") || (img.naturalHeight ? String(img.naturalHeight) : ""),
      })).slice(0, 300);

      const resourceBytesByUrl = safe(() => {
        const out = {};
        for (const r of performance.getEntriesByType("resource") || []) {
          if (r?.name && !out[r.name]) {
            out[r.name] = Number(r.transferSize || r.encodedBodySize || 0);
          }
        }
        return out;
      }, {});

      const responsiveSnapshot = safe(() => {
        const vw = window.innerWidth || 0;
        const vh = window.innerHeight || 0;
        const sw = document.documentElement?.scrollWidth || vw;
        const bodyStyle = document.body ? getComputedStyle(document.body) : null;
        const bodyFontPx = bodyStyle ? parseFloat(bodyStyle.fontSize) || null : null;
        const overflowSelectors = [];
        let smallTapTargets = 0;

        const isClippedByAncestor = (el) => {
          let p = el.parentElement;
          while (p && p !== document.documentElement) {
            const pst = getComputedStyle(p);
            if (/(?:hidden|clip|auto|scroll)/.test(pst.overflowX || "")) return true;
            p = p.parentElement;
          }
          return false;
        };

        if (vw > 0) {
          const skipTags = new Set(["SCRIPT", "STYLE", "LINK", "META", "SVG", "PATH", "NOSCRIPT"]);
          const allEls = document.querySelectorAll("body *");
          for (let i = 0; i < allEls.length; i += 1) {
            const el = allEls[i];
            if (skipTags.has(el.tagName)) continue;
            const st = getComputedStyle(el);
            if (st.display === "none" || st.visibility === "hidden") continue;
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) continue;
            if (sw > vw + 2 && rect.right > vw + 1 && overflowSelectors.length < 5 && !isClippedByAncestor(el)) {
              const idPart = el.id ? `#${el.id}` : "";
              const clsPart =
                typeof el.className === "string" && el.className.trim()
                  ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
                  : "";
              const sel = `${el.tagName.toLowerCase()}${idPart}${clsPart}`;
              if (!overflowSelectors.includes(sel)) overflowSelectors.push(sel);
            }
            if ((el.tagName === "A" || el.tagName === "BUTTON") && (rect.width < 36 || rect.height < 36)) {
              smallTapTargets += 1;
            }
          }
        }
        return {
          innerWidth: vw,
          innerHeight: vh,
          scrollWidth: sw,
          dpr: window.devicePixelRatio || 1,
          viewportMeta: attr('meta[name="viewport"]', "content"),
          bodyFontPx,
          smallTapTargets,
          overflowSelectors,
        };
      }, null);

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

      const perfSnapshot = safe(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const resources = performance.getEntriesByType("resource") || [];
        const lcpEntries = performance.getEntriesByType("largest-contentful-paint") || [];
        const clsEntries = performance.getEntriesByType("layout-shift") || [];
        const lcp = lcpEntries.length ? lcpEntries[lcpEntries.length - 1] : null;
        let cls = 0;
        for (const entry of clsEntries) {
          if (!entry.hadRecentInput) cls += entry.value || 0;
        }
        let totalTransferBytes = 0;
        for (const r of resources) {
          totalTransferBytes += Number(r.transferSize || 0);
        }
        if (!nav && !lcp && !clsEntries.length) return null;
        const dnsMs = nav ? Math.max(0, nav.domainLookupEnd - nav.domainLookupStart) : null;
        const tcpEnd = nav && nav.secureConnectionStart > 0 ? nav.secureConnectionStart : nav?.connectEnd ?? 0;
        const tcpMs = nav ? Math.max(0, tcpEnd - nav.connectStart) : null;
        const tlsMs = nav && nav.secureConnectionStart > 0 ? Math.max(0, nav.connectEnd - nav.secureConnectionStart) : null;
        const ttfbMs = nav && nav.requestStart > 0 ? Math.max(0, nav.responseStart - nav.requestStart) : null;
        const domInteractiveMs = nav && nav.domInteractive > 0 ? Math.max(0, nav.domInteractive - nav.fetchStart) : null;
        const loadMs = nav && nav.loadEventEnd > 0 ? Math.max(0, nav.loadEventEnd - nav.fetchStart) : null;
        return {
          dnsMs,
          tcpMs,
          tlsMs,
          ttfbMs,
          domInteractiveMs,
          loadMs,
          lcpMs: lcp ? (lcp.renderTime || lcp.loadTime || lcp.startTime || null) : null,
          cls: clsEntries.length ? cls : null,
          requestCount: resources.length,
          totalTransferBytes: totalTransferBytes + Number(nav?.transferSize || 0),
          protocol: nav?.nextHopProtocol || "",
        };
      }, null);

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
          googlebot: attr('meta[name="googlebot"]', "content"),
          metaRefresh: attr('meta[http-equiv="refresh"]', "content"),
          hreflangs: Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]'), (el) => el.getAttribute("hreflang") || "").filter(Boolean),
          h1Count: headings.filter((h) => h.tag === "H1").length,
          ogTitle: attr('meta[property="og:title"]', "content"),
          ogDesc: attr('meta[property="og:description"]', "content"),
          ogImage: attr('meta[property="og:image"]', "content"),
          twitterTitle: attr('meta[name="twitter:title"]', "content"),
          twitterDesc: attr('meta[name="twitter:description"]', "content"),
          twitterImage: attr('meta[name="twitter:image"]', "content"),
          twitterCard: attr('meta[name="twitter:card"]', "content"),
          jsonLdRaw: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (el) => el.textContent || ""),
          headings,
          links,
          images,
          wordCount,
        },
        siteFiles: { robotsTxt, sitemapXml, llmsTxt },
        rawHeaders,
        designSnapshot: { fonts, colors },
        perfSnapshot,
        responsiveSnapshot,
        resourceBytesByUrl,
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
    const liveHeaders = parseResponseHeaders(payload.rawHeaders);
    const robotsTextRaw = String(payload.siteFiles?.robotsTxt?.text || "");
    const sitemapMatch = robotsTextRaw.match(/^\s*sitemap:\s*(\S+)/im);
    return {
      ...parseWpAssetsFromUrls(payload.snapshot.urls, payload.snapshot.protocol),
      stack: detectTechAndPixels(payload.snapshot),
      audit: analyzeSiteAudit(payload.snapshot, payload.siteFiles),
      indexability: analyzeIndexability(payload.snapshot, payload.siteFiles?.robotsTxt, liveHeaders),
      social: evaluateSocialPreview(payload.snapshot),
      robotsSitemapHint: sitemapMatch ? sitemapMatch[1].trim() : "",
      seo: analyzePageSeo(payload.snapshot),
      design: analyzeTypographyAndColors(payload.designSnapshot),
      liveHeaders,
      vitals: analyzePerformanceVitals(payload.perfSnapshot),
      responsive: analyzeMobileReadiness(payload.responsiveSnapshot),
      media: analyzeMediaAssets(payload.snapshot.images, payload.resourceBytesByUrl),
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
  clearNode(indexabilitySignals);
  clearNode(seoStats);
  clearNode(guardrailList);
  clearNode(headingOutlineList);
  clearNode(schemaChips);
  clearNode(brokenLinksList);
  clearNode(socialWarnings);
  brokenLinksCache = [];
  brokenLinksFilter = "all";
  for (const btn of brokenFilterBtns) btn.classList.toggle("is-active", btn.dataset.filter === "all");
  brokenLinksList.classList.add("hidden");
  brokenLinksToolbar.classList.add("hidden");
  clearLinksBtn.classList.add("hidden");
  sitemapStatus.classList.add("hidden");
  sitemapStatus.textContent = "";
  brokenLinksStatus.textContent = "Scan up to 50 internal links on this tab for 404/500 & redirect hops.";

  const hasLive = Boolean(liveTabInfo?.audit && liveTabInfo?.seo);
  if (!hasLive) {
    indexabilityCard.classList.add("hidden");
    brokenLinksCard.classList.add("hidden");
    seoTabNote.textContent = `Open ${report?.domain || "this site"} in the active tab to inspect indexability, SERP & social cards, H1–H6 tree, guardrails, and page overlays.`;
    seoTabNote.classList.remove("hidden");
    serpCard.classList.add("hidden");
    socialCard.classList.add("hidden");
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

  const idx = liveTabInfo.indexability;
  if (idx) {
    const badgeCls =
      idx.status === "blocked" ? "tone-slow" : idx.status === "canonicalized" ? "tone-ok" : "tone-fast";
    indexabilityBadge.className = `badge ${badgeCls}`;
    indexabilityBadge.textContent = idx.badge;
    indexabilitySummary.textContent = idx.summary;
    for (const sig of idx.signals) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const left = document.createElement("span");
      left.textContent = `${sig.label}: ${sig.value}`;
      const badge = document.createElement("span");
      badge.className = `badge ${sig.status === "ok" ? "tone-fast" : sig.status === "risk" ? "tone-slow" : "tone-ok"}`;
      badge.textContent = sig.status === "ok" ? "Pass" : sig.status === "risk" ? "Blocked" : "Note";
      li.appendChild(left);
      li.appendChild(badge);
      indexabilitySignals.appendChild(li);
    }
    idxGoogleUrl.href = idx.links.googleUrlIndex;
    idxGoogleSite.href = idx.links.googleDomainIndex;
    idxRichResults.href = idx.links.richResults;
    idxWayback.href = idx.links.wayback;
    idxRobotsUrl.href = idx.links.robotsTxtUrl;
    idxSitemapUrl.href = idx.links.sitemapXmlUrl;
    indexabilityCard.classList.remove("hidden");
  } else {
    indexabilityCard.classList.add("hidden");
  }
  brokenLinksCard.classList.remove("hidden");

  const seo = liveTabInfo.seo;
  serpUrl.textContent = seo.serp.url;
  serpTitle.textContent = seo.serp.title;
  serpDesc.textContent = seo.serp.description;
  serpCard.classList.remove("hidden");

  const social = liveTabInfo.social;
  if (social) {
    socialCardType.textContent = social.card || "OG / X";
    socialCardDomain.textContent = social.domain;
    socialCardTitle.textContent = social.title;
    socialCardDesc.textContent = social.description;
    if (social.image) {
      socialThumb.onerror = () => {
        socialThumb.classList.add("hidden");
        socialThumbEmpty.textContent = "Image failed to load";
        socialThumbEmpty.classList.remove("hidden");
      };
      socialThumb.onload = () => {
        socialThumb.classList.remove("hidden");
        socialThumbEmpty.classList.add("hidden");
      };
      socialThumb.src = social.image;
      socialThumb.classList.remove("hidden");
      socialThumbEmpty.classList.add("hidden");
    } else {
      socialThumb.removeAttribute("src");
      socialThumb.classList.add("hidden");
      socialThumbEmpty.textContent = "No og:image set";
      socialThumbEmpty.classList.remove("hidden");
    }
    if (social.warnings.length) {
      for (const w of social.warnings) {
        addChip(socialWarnings, w, "header-chip is-miss");
      }
      socialWarnings.classList.remove("hidden");
    } else {
      addChip(socialWarnings, "✓ Social card complete", "header-chip is-ok");
      socialWarnings.classList.remove("hidden");
    }
    socialCard.classList.remove("hidden");
  } else {
    socialCard.classList.add("hidden");
  }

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

  renderCookiesCard(report?.domain);
}

function renderFilteredCookies(domain) {
  clearNode(cookiesList);
  const query = (cookiesFilterInput.value || "").trim().toLowerCase();
  const visible = query
    ? cookiesCache.filter((c) => c.name.toLowerCase().includes(query) || c.domain.toLowerCase().includes(query))
    : cookiesCache;

  if (!visible.length) {
    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = cookiesCache.length ? "No cookies match that filter." : "No cookies set for this domain.";
    cookiesList.appendChild(li);
    return;
  }

  for (const c of visible.slice(0, 35)) {
    const li = document.createElement("li");
    li.className = "cookie-row";

    const meta = document.createElement("div");
    meta.className = "cookie-meta";
    const nameEl = document.createElement("span");
    nameEl.className = "cookie-name";
    nameEl.textContent = c.name;
    const flags = document.createElement("span");
    flags.className = "cookie-flags";
    flags.textContent = `${c.httpOnly ? "HttpOnly · " : ""}${c.secure ? "Secure · " : ""}SameSite=${c.sameSite}${c.session ? " · Session" : ""}`;
    meta.appendChild(nameEl);
    meta.appendChild(flags);

    const acts = document.createElement("div");
    acts.className = "cookie-actions";
    if (c.bypassesCache) {
      const bp = document.createElement("span");
      bp.className = "badge tone-ok";
      bp.textContent = "Cache bypass";
      acts.appendChild(bp);
    }
    if (extApi?.cookies?.remove) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "cookie-del-btn";
      del.title = `Delete cookie ${c.name}`;
      del.textContent = "×";
      del.addEventListener("click", async () => {
        const proto = c.secure ? "https://" : "http://";
        const dom = String(c.domain || domain).replace(/^\./, "");
        await extApi.cookies.remove({ url: `${proto}${dom}${c.path || "/"}`, name: c.name }).catch(() => {});
        await renderCookiesCard(domain);
      });
      acts.appendChild(del);
    }

    li.appendChild(meta);
    li.appendChild(acts);
    cookiesList.appendChild(li);
  }
}

async function renderCookiesCard(domain) {
  clearNode(cookiesList);
  cookiesCache = [];
  currentCookiesDomain = domain || "";
  if (!domain || !extApi?.cookies?.getAll) {
    cookiesCard.classList.add("hidden");
    return;
  }
  try {
    const rawCookies = await extApi.cookies.getAll({ domain });
    cookiesCache = rawCookies.map(classifyCookie);
    cookiesTitle.textContent = `Cookies (${cookiesCache.length})`;
    const bypassCount = cookiesCache.filter((c) => c.bypassesCache).length;
    if (bypassCount > 0) {
      cookiesBypassBadge.textContent = `${bypassCount} cache-bypass`;
      cookiesBypassBadge.classList.remove("hidden");
      cookiesClearBypassBtn.classList.remove("hidden");
    } else {
      cookiesBypassBadge.classList.add("hidden");
      cookiesClearBypassBtn.classList.add("hidden");
    }

    renderFilteredCookies(domain);
    cookiesCard.classList.remove("hidden");
  } catch {
    cookiesCard.classList.add("hidden");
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

function renderVitalsCard(liveTabInfo) {
  const v = liveTabInfo?.vitals;
  clearNode(vitalsMetrics);
  clearNode(waterfallBar);
  clearNode(waterfallLegend);

  if (!v) {
    vitalsCard.classList.add("hidden");
    return;
  }

  const metaParts = [];
  if (v.protocol) metaParts.push(v.protocol);
  if (v.transferLabel) metaParts.push(v.transferLabel);
  if (v.requestCount > 0) metaParts.push(`${v.requestCount} reqs`);
  if (metaParts.length) {
    vitalsMetaPill.textContent = metaParts.join(" · ");
    vitalsMetaPill.classList.remove("hidden");
  } else {
    vitalsMetaPill.classList.add("hidden");
  }

  const tiles = [
    ["TTFB", v.ttfbMs !== null ? `${v.ttfbMs} ms` : "—", v.ratings.ttfb],
    ["LCP", v.lcpMs !== null ? `${v.lcpMs} ms` : "—", v.ratings.lcp],
    ["CLS", v.cls !== null ? String(v.cls) : "—", v.ratings.cls],
  ];
  for (const [label, value, status] of tiles) {
    const tile = document.createElement("div");
    tile.className = `vital-tile${status !== "none" ? ` is-${status}` : ""}`;
    const lbl = document.createElement("span");
    lbl.className = "vital-label";
    lbl.textContent = label;
    const val = document.createElement("span");
    val.className = "vital-value";
    val.textContent = value;
    tile.appendChild(lbl);
    tile.appendChild(val);
    vitalsMetrics.appendChild(tile);
  }

  if (v.waterfall.length) {
    for (const seg of v.waterfall) {
      const barSeg = document.createElement("span");
      barSeg.className = `waterfall-seg-${seg.id}`;
      barSeg.style.width = `${seg.pct}%`;
      barSeg.title = `${seg.label}: ${seg.ms} ms`;
      waterfallBar.appendChild(barSeg);

      const li = document.createElement("li");
      const dot = document.createElement("span");
      dot.className = `waterfall-dot waterfall-seg-${seg.id}`;
      const txt = document.createElement("span");
      txt.textContent = `${seg.label} ${seg.ms}ms`;
      li.appendChild(dot);
      li.appendChild(txt);
      waterfallLegend.appendChild(li);
    }
    vitalsWaterfall.classList.remove("hidden");
  } else {
    vitalsWaterfall.classList.add("hidden");
  }

  vitalsCard.classList.remove("hidden");
}

function renderMigrationDiffCard(report, liveTabInfo) {
  const before = report?.domain ? snapshotsCache?.[report.domain] : null;
  clearNode(diffGrid);

  if (!before || !report?.domain) {
    currentDiffState = null;
    pinBeforeBtn.textContent = "Pin Before";
    pinBeforeBtn.classList.remove("is-active");
    migrationDiffCard.classList.add("hidden");
    return;
  }

  pinBeforeBtn.textContent = "Update Before";
  pinBeforeBtn.classList.add("is-active");

  const after = buildMigrationSnapshot(report, liveTabInfo);
  const diff = computeMigrationDiff(before, after);
  currentDiffState = { before, after, diff };

  const savedLabel = new Date(before.savedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  diffSubtitle.textContent = `Pinned ${savedLabel} → live check`;

  const verdictMap = {
    improved: ["Improved", "tone-fast"],
    regressed: ["Regressed", "tone-slow"],
    mixed: ["Mixed changes", "tone-ok"],
    unchanged: ["No change yet", "tone-ok"],
  };
  const [vText, vCls] = verdictMap[diff.verdict] || verdictMap.unchanged;
  diffVerdictPill.textContent = vText;
  diffVerdictPill.className = `badge ${vCls}`;

  const scoreDeltaText = diff.scoreDelta === 0 ? "Same" : `${diff.scoreDelta > 0 ? "+" : ""}${diff.scoreDelta} pts`;
  const ttfbText =
    diff.ttfbDeltaMs === null
      ? "—"
      : `${before.ttfbMs ?? "—"} → ${after.ttfbMs ?? "—"} ms (${diff.ttfbDeltaMs > 0 ? "+" : ""}${diff.ttfbDeltaMs} ms)`;
  const cells = [
    ["Grade / Score", `${diff.gradeFrom} (${before.score}) → ${diff.gradeTo} (${after.score}) · ${scoreDeltaText}`],
    ["TTFB speed", ttfbText],
    ["Web host", diff.hostChanged ? `${diff.hostFrom} → ${diff.hostTo}` : `${diff.hostTo} (same)`],
    ["SPF / DMARC", `SPF ${diff.spfStatus} · DMARC ${diff.dmarcStatus}`],
  ];
  for (const [label, value] of cells) {
    const cell = document.createElement("div");
    cell.className = "diff-cell";
    const lbl = document.createElement("span");
    lbl.className = "diff-cell-lbl";
    lbl.textContent = label;
    const val = document.createElement("span");
    val.className = "diff-cell-val";
    val.textContent = value;
    cell.appendChild(lbl);
    cell.appendChild(val);
    diffGrid.appendChild(cell);
  }

  migrationDiffCard.classList.remove("hidden");
}

function renderRenewalCard(report, gradeInfo) {
  if (hideMigrationTips) {
    renewalCard.classList.add("hidden");
    return;
  }
  const opp = computeRenewalOpportunity(report, gradeInfo);
  if (!opp) {
    renewalCard.classList.add("hidden");
    return;
  }
  renewalBadge.textContent = opp.badge;
  renewalHeadline.textContent = opp.headline;
  renewalDetail.textContent = opp.detail;
  renewalCtaLink.href = opp.ctaUrl;
  renewalCtaLink.textContent = opp.ctaLabel;
  if (opp.migrationUrl) {
    renewalGuideLink.href = opp.migrationUrl;
    renewalGuideLink.classList.remove("hidden");
  } else {
    renewalGuideLink.classList.add("hidden");
  }
  renewalCard.classList.remove("hidden");
}

function updatePresetButtonLabels() {
  for (const btn of presetButtons) {
    const baseW = Number(btn.dataset.baseW || btn.dataset.w) || 390;
    const baseH = Number(btn.dataset.baseH || btn.dataset.h) || 844;
    if (!btn.dataset.baseW) {
      btn.dataset.baseW = String(baseW);
      btn.dataset.baseH = String(baseH);
      btn.dataset.baseName = btn.textContent.split(" ").slice(1).join(" ") || "View";
    }
    const w = rotateViewports ? baseH : baseW;
    const h = rotateViewports ? baseW : baseH;
    btn.dataset.w = String(w);
    btn.dataset.h = String(h);
    btn.textContent = `${w}×${h} ${btn.dataset.baseName}`;
  }
}

async function highlightElementSelectorOnTab(selector) {
  if (!activeTabId || !extApi?.scripting?.executeScript || !selector) return;
  await extApi.scripting
    .executeScript({
      target: { tabId: activeTabId },
      args: [selector],
      func: (sel) => {
        const vw = window.innerWidth || 0;
        let target = null;
        for (const el of document.querySelectorAll("body *")) {
          const idPart = el.id ? `#${el.id}` : "";
          const clsPart =
            typeof el.className === "string" && el.className.trim()
              ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
              : "";
          const candidate = `${el.tagName.toLowerCase()}${idPart}${clsPart}`;
          if (candidate === sel && el.getBoundingClientRect().right > vw + 1) {
            target = el;
            break;
          }
        }
        if (!target) {
          try {
            target = document.querySelector(sel);
          } catch {
            target = null;
          }
        }
        if (!target) return false;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        const prevOutline = target.style.outline;
        target.style.outline = "4px solid #ec4899";
        setTimeout(() => {
          target.style.outline = prevOutline;
        }, 2200);
        return true;
      },
    })
    .catch(() => {});
}

function renderResponsiveCard(report, liveTabInfo) {
  const r = liveTabInfo?.responsive;
  clearNode(responsiveGrid);
  clearNode(responsiveSelectors);

  if (!r) {
    mobileTabNote.textContent = `Open ${report?.domain || "this site"} in the active tab to inspect mobile viewport, horizontal overflow, Core Web Vitals, and heavy images.`;
    mobileTabNote.classList.remove("hidden");
    responsiveCard.classList.add("hidden");
    return;
  }
  mobileTabNote.classList.add("hidden");

  responsiveViewportPill.textContent = `${r.innerWidth}×${r.innerHeight} · ${r.breakpoint} · ${r.dpr}x`;
  responsiveViewportPill.className = `badge ${
    r.status === "ok" ? "tone-fast" : r.status === "risk" ? "tone-slow" : "tone-ok"
  }`;
  responsiveViewportPill.classList.remove("hidden");

  const cells = [
    [
      "Viewport meta",
      !r.hasViewport
        ? "Missing device-width ✗"
        : r.zoomLocked
          ? "Zoom locked (avoid user-scalable=no)"
          : "device-width ✓",
    ],
    [
      "Horizontal overflow",
      r.overflowPx > 2 ? `+${r.overflowPx}px overflow ✗` : "0px ✓",
    ],
    [
      "Body font size",
      r.bodyFontPx !== null ? `${r.bodyFontPx}px ${r.bodyFontOk ? "✓" : "(<14px)"}` : "—",
    ],
    [
      "Small tap targets",
      r.smallTapTargets > 0 ? `${r.smallTapTargets} under 36px` : "None ✓",
    ],
  ];

  for (const [label, value] of cells) {
    const cell = document.createElement("div");
    cell.className = "diff-cell";
    const lbl = document.createElement("span");
    lbl.className = "diff-cell-lbl";
    lbl.textContent = label;
    const val = document.createElement("span");
    val.className = "diff-cell-val";
    val.textContent = value;
    cell.appendChild(lbl);
    cell.appendChild(val);
    responsiveGrid.appendChild(cell);
  }

  if (r.overflowSelectors.length) {
    for (const sel of r.overflowSelectors) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "selector-jump-btn";
      btn.title = "Scroll to & flash offending element on page";
      btn.textContent = `${sel} ↗`;
      btn.addEventListener("click", () => highlightElementSelectorOnTab(sel));
      responsiveSelectors.appendChild(btn);
    }
    responsiveSelectors.classList.remove("hidden");
  } else {
    responsiveSelectors.classList.add("hidden");
  }

  for (const btn of presetButtons) {
    btn.dataset.targetUrl = activeTabUrl || `https://${report?.domain || ""}/`;
  }
  updatePresetButtonLabels();
  responsiveCard.classList.remove("hidden");
}

function renderGlanceBar(report, liveTabInfo, gradeInfo) {
  if (report?.isLocal) {
    glanceGradeBtn.textContent = "LOCAL DEV";
    glanceGradeBtn.className = "glance-pill is-warn";
  } else {
    glanceGradeBtn.textContent = `Grade ${gradeInfo.grade} · ${gradeInfo.score}`;
    glanceGradeBtn.className = `glance-pill ${
      gradeInfo.score >= 75 ? "is-ok" : gradeInfo.score >= 60 ? "is-warn" : "is-risk"
    }`;
  }

  const idx = liveTabInfo?.indexability;
  if (!idx) {
    glanceIndexBtn.textContent = "Index: Open tab";
    glanceIndexBtn.className = "glance-pill is-neutral";
  } else if (idx.status === "blocked") {
    glanceIndexBtn.textContent = "NOINDEX / BLOCKED";
    glanceIndexBtn.className = "glance-pill is-risk";
  } else if (idx.status === "canonicalized") {
    glanceIndexBtn.textContent = "Canonicalized ⚠";
    glanceIndexBtn.className = "glance-pill is-warn";
  } else {
    glanceIndexBtn.textContent = "Indexable ✓";
    glanceIndexBtn.className = "glance-pill is-ok";
  }

  const resp = liveTabInfo?.responsive;
  if (!resp) {
    glanceMobileBtn.textContent = "Mobile: Open tab";
    glanceMobileBtn.className = "glance-pill is-neutral";
  } else if (!resp.hasViewport) {
    glanceMobileBtn.textContent = "No viewport ✗";
    glanceMobileBtn.className = "glance-pill is-risk";
  } else if (resp.overflowPx > 2) {
    glanceMobileBtn.textContent = `+${resp.overflowPx}px overflow`;
    glanceMobileBtn.className = "glance-pill is-risk";
  } else {
    glanceMobileBtn.textContent = "0px overflow ✓";
    glanceMobileBtn.className = "glance-pill is-ok";
  }

  glanceBar.classList.remove("hidden");
}

function renderMediaCard(liveTabInfo) {
  const m = liveTabInfo?.media;
  clearNode(mediaMetrics);
  clearNode(mediaHeavyList);

  if (!m || !m.total) {
    mediaCard.classList.add("hidden");
    return;
  }

  mediaMetaPill.textContent = `${m.total} imgs · ${m.totalImageLabel}`;
  mediaMetaPill.className = `badge ${m.heavyImages.length ? "tone-ok" : "tone-fast"}`;
  mediaMetaPill.classList.remove("hidden");

  const stats = [
    [">300 KB", String(m.heavyImages.length), m.heavyImages.length ? "poor" : "good"],
    ["Legacy fmt", String(m.legacyFormatCount), m.legacyFormatCount ? "warn" : "good"],
    ["No lazy", String(m.missingLazyCount), m.missingLazyCount > 4 ? "warn" : "good"],
  ];
  for (const [label, value, status] of stats) {
    const tile = document.createElement("div");
    tile.className = `vital-tile is-${status}`;
    const lbl = document.createElement("span");
    lbl.className = "vital-label";
    lbl.textContent = label;
    const val = document.createElement("span");
    val.className = "vital-value";
    val.textContent = value;
    tile.appendChild(lbl);
    tile.appendChild(val);
    mediaMetrics.appendChild(tile);
  }

  if (m.heavyImages.length) {
    for (const img of m.heavyImages) {
      const li = document.createElement("li");
      li.className = "sec-row";
      const left = document.createElement("span");
      left.className = "sec-hop-url";
      left.textContent = img.name;
      const badge = document.createElement("span");
      badge.className = "badge tone-slow";
      badge.textContent = img.sizeLabel;
      li.appendChild(left);
      li.appendChild(badge);
      mediaHeavyList.appendChild(li);
    }
    mediaHeavyList.classList.remove("hidden");
  } else {
    mediaHeavyList.classList.add("hidden");
  }
  mediaCard.classList.remove("hidden");
}

function renderReport(report, liveTabInfo = null) {
  currentReport = report;
  currentLiveTabInfo = liveTabInfo;
  dnsLoadedForKey = "";
  reportDomain.textContent = report.domain;
  unreachableNote.classList.toggle("hidden", Boolean(report.reachable));

  const gradeInfo = computeSiteGrade(report, liveTabInfo);
  if (report?.isLocal) {
    gradePill.textContent = "LOCAL DEV";
    gradePill.style.backgroundColor = "#d97706";
    gradePill.title = "Inspecting local / staging tab directly without public API lookup";
  } else {
    gradePill.textContent = `Grade ${gradeInfo.grade} · ${gradeInfo.score}/100`;
    gradePill.style.backgroundColor = gradeInfo.color;
    gradePill.title = gradeInfo.reasons.length ? gradeInfo.reasons.join(", ") : gradeInfo.label;
  }
  gradePill.classList.remove("hidden");
  renderGlanceBar(report, liveTabInfo, gradeInfo);
  if (!report?.isLocal) updateTabBadge(report.domain, gradeInfo);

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
  renderVitalsCard(liveTabInfo);
  renderResponsiveCard(report, liveTabInfo);
  renderMediaCard(liveTabInfo);
  if (!report?.isLocal) {
    renderMigrationDiffCard(report, liveTabInfo);
    renderRenewalCard(report, gradeInfo);
  } else {
    migrationDiffCard.classList.add("hidden");
    renewalCard.classList.add("hidden");
  }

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
wireCopyButton(copyProofBtn, "Copy Proof (MD)", () =>
  currentDiffState
    ? formatMigrationProofMarkdown(currentDiffState.before, currentDiffState.after, currentDiffState.diff)
    : "",
);

pinBeforeBtn.addEventListener("click", async () => {
  if (!currentReport?.domain) return;
  const snap = buildMigrationSnapshot(currentReport, currentLiveTabInfo);
  if (!snap) return;
  const next = { ...snapshotsCache, [currentReport.domain]: snap };
  await saveSnapshots(next);
  renderMigrationDiffCard(currentReport, currentLiveTabInfo);
  pinBeforeBtn.textContent = "Pinned!";
  setTimeout(() => {
    pinBeforeBtn.textContent = snapshotsCache[currentReport?.domain] ? "Update Before" : "Pin Before";
  }, 1400);
});

clearPinBtn.addEventListener("click", async () => {
  if (!currentReport?.domain || !snapshotsCache[currentReport.domain]) return;
  const next = { ...snapshotsCache };
  delete next[currentReport.domain];
  await saveSnapshots(next);
  renderMigrationDiffCard(currentReport, currentLiveTabInfo);
});

hideTipsBtn.addEventListener("click", () => setHideTips(true));
showTipsBtn.addEventListener("click", () => setHideTips(false));

bulkTabsBtn.addEventListener("click", async () => {
  if (!extApi?.tabs?.query) return;
  const orig = bulkTabsBtn.textContent;
  bulkTabsBtn.disabled = true;
  try {
    let allowed = true;
    if (extApi.permissions?.contains && extApi.permissions?.request) {
      const has = await extApi.permissions.contains({ permissions: ["tabs"] }).catch(() => false);
      if (!has) {
        allowed = await extApi.permissions.request({ permissions: ["tabs"] }).catch(() => false);
      }
    }
    if (!allowed) {
      bulkTabsBtn.textContent = "Permission needed";
      return;
    }
    const tabs = await extApi.tabs.query({ currentWindow: true });
    const bulk = buildBulkAuditUrl(tabs.map((t) => t.url || ""));
    if (!bulk.url) {
      bulkTabsBtn.textContent = "No public tabs";
      return;
    }
    bulkTabsBtn.textContent = `Opening ${bulk.domains.length}…`;
    if (extApi.tabs?.create) {
      await extApi.tabs.create({ url: bulk.url });
    } else {
      window.open(bulk.url, "_blank", "noopener");
    }
  } catch {
    bulkTabsBtn.textContent = "Scan failed";
  } finally {
    setTimeout(() => {
      bulkTabsBtn.textContent = orig;
      bulkTabsBtn.disabled = false;
    }, 1500);
  }
});

async function runLocalDevInspection(localMeta) {
  lastQuery = localMeta.label;
  domainInput.value = localMeta.label;
  setError("");
  setStatus(`Local dev mode (${localMeta.label}) — running in-browser Mobile, Form, Indexability, Cookies & Vitals checks.`);
  reportSection.classList.add("hidden");
  setLoading(true);
  try {
    const liveTabInfo = await scanActiveTabLiveInfo(localMeta.host);
    setLoading(false);
    const localReport = {
      domain: localMeta.label,
      reachable: true,
      isLocal: true,
      host: { name: "Local Dev Server", confidence: "confirmed", evidence: [localMeta.origin] },
    };
    activeTabName = "mobile";
    renderReport(localReport, liveTabInfo);
  } catch {
    setLoading(false);
    setStatus("Open a local dev URL or type a public domain above to inspect it.");
  }
}

async function refreshFromActiveTab() {
  const activeTab = await getActiveTabMeta();
  activeTabUrl = activeTab.url || "";
  const host = extractHostname(activeTab.url);
  if (host) {
    activeTabHost = host;
    activeTabId = activeTab.id;
    await runLookup(host);
    return;
  }
  const localMeta = extractLocalDevHost(activeTab.url);
  if (localMeta) {
    activeTabHost = localMeta.host;
    activeTabId = activeTab.id;
    await runLocalDevInspection(localMeta);
    return;
  }
  activeTabHost = "";
  activeTabId = activeTab.id;
  setStatus("Open any website tab (or localhost/staging) or type a domain above.");
}

if (isSidePanelMode) {
  document.body.classList.add("is-sidepanel");
  dockSidepanelBtn.classList.add("hidden");
  refreshActiveTabBtn.classList.remove("hidden");
} else if (extApi?.sidePanel?.open || extApi?.sidebarAction?.open) {
  dockSidepanelBtn.classList.remove("hidden");
}

dockSidepanelBtn.addEventListener("click", async () => {
  try {
    if (extApi?.sidePanel?.open) {
      const tabs = await extApi.tabs.query({ active: true, currentWindow: true });
      const winId = tabs?.[0]?.windowId;
      if (winId !== undefined) {
        await extApi.sidePanel.open({ windowId: winId });
        window.close();
        return;
      }
    }
    if (extApi?.sidebarAction?.open) {
      await extApi.sidebarAction.open();
      window.close();
    }
  } catch {
    // Keep popup open if Side Panel API is unavailable in this window.
  }
});

refreshActiveTabBtn.addEventListener("click", refreshFromActiveTab);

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
          const m = String(val || "").match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/);
          if (!m) return val || "";
          if (m[4] !== undefined && Number(m[4]) === 0) return "transparent";
          return (
            "#" +
            [m[1], m[2], m[3]]
              .map((n) => Number(n).toString(16).padStart(2, "0"))
              .join("")
          );
        };

        const shortBox = (t, r, b, l) => {
          if (t === r && r === b && b === l) return t;
          if (t === b && l === r) return `${t} ${r}`;
          return `${t} ${r} ${b} ${l}`;
        };

        const box = document.createElement("div");
        box.id = EXISTING_ID;
        box.style.cssText =
          "position:fixed;z-index:2147483647;pointer-events:none;background:#111827;color:#f9fafb;border:2px solid #fde047;border-radius:10px;padding:7px 10px;font:600 11.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:320px;white-space:pre-line;";
        document.body.appendChild(box);

        let lastText = "";
        let lastEl = null;
        let lastOutline = "";
        const clearHighlight = () => {
          if (lastEl) {
            lastEl.style.outline = lastOutline;
            lastEl = null;
          }
        };

        const onMove = (ev) => {
          const target = ev.target;
          if (!(target instanceof Element) || target === box) return;
          if (lastEl !== target) {
            clearHighlight();
            lastEl = target;
            lastOutline = target.style.outline;
            target.style.outline = "2px dashed #fde047";
          }
          const st = getComputedStyle(target);
          const rect = target.getBoundingClientRect();
          const fam = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
          const fg = toHex(st.color);
          const bg = toHex(st.backgroundColor);
          const tag = target.tagName.toLowerCase();
          const cls =
            typeof target.className === "string" && target.className.trim()
              ? `.${target.className.trim().split(/\s+/).slice(0, 2).join(".")}`
              : "";
          const pad = shortBox(st.paddingTop, st.paddingRight, st.paddingBottom, st.paddingLeft);
          const mar = shortBox(st.marginTop, st.marginRight, st.marginBottom, st.marginLeft);
          const rad = st.borderRadius && st.borderRadius !== "0px" ? ` | rad ${st.borderRadius}` : "";
          const dims = `${Math.round(rect.width)}×${Math.round(rect.height)}px`;
          lastText = `${tag}${cls} (${dims})\npad ${pad} | mar ${mar}${rad}\n${fam} ${st.fontSize} w${st.fontWeight} | text ${fg} | bg ${bg}`;
          box.textContent = `${lastText}\nClick to copy CSS · Esc exits`;
          box.style.left = `${Math.min(window.innerWidth - 332, ev.clientX + 14)}px`;
          box.style.top = `${Math.min(window.innerHeight - 96, ev.clientY + 14)}px`;
        };
        const cleanup = () => {
          clearHighlight();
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
          const toast = document.createElement("div");
          toast.style.cssText =
            "position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#5b21b6;color:#fff;border:2px solid #111827;border-radius:999px;padding:7px 14px;font:700 12px/1.3 -apple-system,sans-serif;";
          toast.textContent = "Change My Host: Copied box & style spec ✓";
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 1800);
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

async function togglePageOverlay(mode) {
  if (!mode || !activeTabId || !extApi?.scripting?.executeScript) return;
  const enable = !activeOverlays.has(mode);
  if (enable) activeOverlays.add(mode);
  else activeOverlays.delete(mode);
  for (const btn of overlayButtons) {
    if (btn.dataset.overlay === mode) btn.classList.toggle("is-active", enable);
  }
  if (mode === "overflow") {
    highlightOverflowBtn.classList.toggle("is-active", enable);
    highlightOverflowBtn.textContent = enable ? "Highlighted" : "Highlight";
  }

  await extApi.scripting
    .executeScript({
      target: { tabId: activeTabId },
      args: [mode, enable],
      func: (m, on) => {
        const styleId = `__cmh_ov_${m}__`;
        document.getElementById(styleId)?.remove();
        for (const el of document.querySelectorAll(`[data-cmh-badge="${m}"]`)) el.remove();
        if (m === "overflow") {
          for (const old of document.querySelectorAll("[data-cmh-overflow]")) {
            old.removeAttribute("data-cmh-overflow");
          }
        }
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
        } else if (m === "overflow") {
          style.textContent =
            "[data-cmh-overflow='1'] { outline: 3px solid #ec4899 !important; outline-offset: -1px !important; }";
          const vw = window.innerWidth || 0;
          const isClipped = (el) => {
            let p = el.parentElement;
            while (p && p !== document.documentElement) {
              const pst = getComputedStyle(p);
              if (/(?:hidden|clip|auto|scroll)/.test(pst.overflowX || "")) return true;
              p = p.parentElement;
            }
            return false;
          };
          if (vw > 0 && document.documentElement.scrollWidth > vw + 2) {
            const skip = new Set(["SCRIPT", "STYLE", "LINK", "META", "SVG", "PATH", "NOSCRIPT"]);
            for (const el of document.querySelectorAll("body *")) {
              if (skip.has(el.tagName)) continue;
              const st = getComputedStyle(el);
              if (st.display === "none" || st.visibility === "hidden") continue;
              const rect = el.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0 && rect.right > vw + 1 && !isClipped(el)) {
                el.setAttribute("data-cmh-overflow", "1");
              }
            }
          }
        }
        document.head.appendChild(style);
      },
    })
    .catch(() => {});
}

for (const btn of overlayButtons) {
  btn.addEventListener("click", () => togglePageOverlay(btn.dataset.overlay));
}

highlightOverflowBtn.addEventListener("click", () => togglePageOverlay("overflow"));

for (const gBtn of [glanceGradeBtn, glanceIndexBtn, glanceMobileBtn]) {
  gBtn.addEventListener("click", () => {
    if (gBtn.dataset.jump) setActiveTab(gBtn.dataset.jump);
  });
}

moreToolsBtn.addEventListener("click", () => {
  const hidden = moreToolsRow.classList.toggle("hidden");
  moreToolsBtn.setAttribute("aria-expanded", hidden ? "false" : "true");
  moreToolsBtn.textContent = hidden ? "More ▾" : "Less ▴";
});

async function fillActiveTabForms() {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  const domain = currentReport?.domain || activeTabHost || "example.com";
  const profile = generateQaFormProfile(domain, qaFillPrefs.emailPattern, new Date(), {
    randomize: qaFillPrefs.randomizePersona !== false,
  });
  lastQaEmail = profile.email;
  copyQaEmailBtn.classList.remove("hidden");
  extApi?.storage?.local?.set?.({ [LAST_QA_EMAIL_KEY]: profile.email }).catch(() => {});

  const opts = {
    checkConsent: qaFillPrefs.autoCheckConsent !== false,
    fillPasswords: Boolean(qaFillPrefs.fillPasswords),
    showToast: false,
  };
  const orig = "Fill forms";
  fillFormsBtn.disabled = true;

  try {
    let res;
    try {
      res = await extApi.scripting.executeScript({
        target: { tabId: activeTabId, allFrames: true },
        args: [profile, opts],
        func: fillFormsInPage,
      });
    } catch {
      res = await extApi.scripting.executeScript({
        target: { tabId: activeTabId },
        args: [profile, opts],
        func: fillFormsInPage,
      });
    }
    const count = (res || []).reduce((sum, item) => sum + Number(item?.result ?? 0), 0);
    fillFormsBtn.textContent = count > 0 ? `Filled ${count}!` : "No forms";
  } catch {
    fillFormsBtn.textContent = "Failed";
  } finally {
    setTimeout(() => {
      fillFormsBtn.textContent = orig;
      fillFormsBtn.disabled = false;
    }, 1600);
  }
}

async function clearActiveTabForms() {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  const orig = "Clear forms";
  clearFormsBtn.disabled = true;
  try {
    let res;
    try {
      res = await extApi.scripting.executeScript({
        target: { tabId: activeTabId, allFrames: true },
        args: [{ showToast: false }],
        func: clearFormsInPage,
      });
    } catch {
      res = await extApi.scripting.executeScript({
        target: { tabId: activeTabId },
        args: [{ showToast: false }],
        func: clearFormsInPage,
      });
    }
    const count = (res || []).reduce((sum, item) => sum + Number(item?.result ?? 0), 0);
    clearFormsBtn.textContent = count > 0 ? `Cleared ${count}!` : "Empty";
  } catch {
    clearFormsBtn.textContent = "Failed";
  } finally {
    setTimeout(() => {
      clearFormsBtn.textContent = orig;
      clearFormsBtn.disabled = false;
    }, 1400);
  }
}

clearFormsBtn.addEventListener("click", clearActiveTabForms);

copyQaEmailBtn.addEventListener("click", async () => {
  if (!lastQaEmail) return;
  const ok = await copyText(lastQaEmail);
  copyQaEmailBtn.textContent = ok ? "Copied email!" : "Failed";
  setTimeout(() => {
    copyQaEmailBtn.textContent = "Copy last email";
  }, 1400);
});

fillFormsBtn.addEventListener("click", fillActiveTabForms);

qaSettingsBtn.addEventListener("click", () => {
  const hidden = qaFillSettings.classList.toggle("hidden");
  qaSettingsBtn.setAttribute("aria-expanded", hidden ? "false" : "true");
  qaSettingsBtn.classList.toggle("is-active", !hidden);
});

qaFillSettings.addEventListener("submit", async (e) => {
  e.preventDefault();
  await saveQaFillPrefs({
    emailPattern: qaEmailInput.value.trim(),
    autoCheckConsent: qaConsentCheckbox.checked,
    randomizePersona: qaRandomizeCheckbox.checked,
    fillPasswords: qaPasswordCheckbox.checked,
  });
  const btn = qaFillSettings.querySelector('button[type="submit"]');
  if (btn) {
    btn.textContent = "Saved!";
    setTimeout(() => {
      btn.textContent = "Save";
      qaFillSettings.classList.add("hidden");
      qaSettingsBtn.classList.remove("is-active");
      qaSettingsBtn.setAttribute("aria-expanded", "false");
    }, 700);
  }
});

document.addEventListener("keydown", (e) => {
  if (e.altKey && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    fillActiveTabForms();
  } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === "c") {
    e.preventDefault();
    clearActiveTabForms();
  }
});

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function loadImgFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

fullScreenshotBtn.addEventListener("click", async () => {
  if (!activeTabId || !extApi?.scripting?.executeScript || !extApi?.tabs?.captureVisibleTab) return;
  const orig = "Full-page PNG";
  fullScreenshotBtn.disabled = true;
  fullScreenshotBtn.textContent = "Stitching…";

  let metrics = null;
  try {
    const mRes = await extApi.scripting.executeScript({
      target: { tabId: activeTabId },
      func: () => ({
        totalWidth: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0, window.innerWidth),
        totalHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0, window.innerHeight),
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        dpr: window.devicePixelRatio || 1,
        origX: window.scrollX,
        origY: window.scrollY,
      }),
    });
    metrics = mRes?.[0]?.result;
    if (!metrics || !metrics.viewportHeight) throw new Error("No metrics");

    const maxTotalCssH = Math.min(Math.max(metrics.totalHeight, metrics.viewportHeight), 12000);
    const stepH = Math.max(120, metrics.viewportHeight);
    const positions = [];
    for (let y = 0; y < maxTotalCssH && positions.length < 15; y += stepH) {
      positions.push(y);
    }

    const frames = [];
    for (let i = 0; i < positions.length; i += 1) {
      const targetY = positions[i];
      if (i === 1) {
        await extApi.scripting.executeScript({
          target: { tabId: activeTabId },
          func: () => {
            for (const el of document.querySelectorAll("body *")) {
              const st = getComputedStyle(el);
              if (st.position === "fixed" || st.position === "sticky") {
                el.setAttribute("data-cmh-fixed-hidden", st.visibility || "visible");
                el.style.visibility = "hidden";
              }
            }
          },
        });
      }
      await extApi.scripting.executeScript({
        target: { tabId: activeTabId },
        args: [targetY],
        func: (y) => {
          window.scrollTo({ top: y, left: 0, behavior: "instant" });
        },
      });
      await new Promise((r) => setTimeout(r, i === 0 ? 180 : 560));
      const actualYRes = await extApi.scripting.executeScript({
        target: { tabId: activeTabId },
        func: () => window.scrollY,
      });
      const actualY = Number(actualYRes?.[0]?.result ?? targetY);
      const dataUrl = await extApi.tabs.captureVisibleTab(null, { format: "png" });
      if (dataUrl) frames.push({ y: actualY, dataUrl });
      if (actualY + metrics.viewportHeight >= maxTotalCssH - 2) break;
    }

    if (!frames.length) throw new Error("No captured frames");
    const firstImg = await loadImgFromDataUrl(frames[0].dataUrl);
    const scale = firstImg.width / Math.max(1, metrics.viewportWidth);
    const canvasW = firstImg.width;
    const lastFrame = frames[frames.length - 1];
    const canvasH = Math.min(Math.round((lastFrame.y + metrics.viewportHeight) * scale), 24000);
    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d");
    for (const f of frames) {
      const img = f === frames[0] ? firstImg : await loadImgFromDataUrl(f.dataUrl);
      ctx.drawImage(img, 0, Math.round(f.y * scale));
    }

    const stitchedUrl = canvas.toDataURL("image/png");
    const slug = (currentReport?.domain || activeTabHost || "page").replace(/[^a-z0-9.-]+/gi, "-");
    downloadDataUrl(stitchedUrl, `cmh-${slug}-full.png`);
    fullScreenshotBtn.textContent = "Saved full!";
  } catch {
    fullScreenshotBtn.textContent = "Failed";
  } finally {
    if (activeTabId && extApi?.scripting?.executeScript) {
      await extApi.scripting
        .executeScript({
          target: { tabId: activeTabId },
          args: [metrics?.origX || 0, metrics?.origY || 0],
          func: (ox, oy) => {
            for (const el of document.querySelectorAll("[data-cmh-fixed-hidden]")) {
              const prev = el.getAttribute("data-cmh-fixed-hidden");
              el.style.visibility = prev === "visible" ? "" : prev;
              el.removeAttribute("data-cmh-fixed-hidden");
            }
            window.scrollTo({ top: oy, left: ox, behavior: "instant" });
          },
        })
        .catch(() => {});
    }
    setTimeout(() => {
      fullScreenshotBtn.textContent = orig;
      fullScreenshotBtn.disabled = false;
    }, 1700);
  }
});

screenshotBtn.addEventListener("click", async () => {
  if (!extApi?.tabs?.captureVisibleTab) return;
  const orig = "Screenshot";
  screenshotBtn.disabled = true;
  screenshotBtn.textContent = "Capturing…";
  try {
    const dataUrl = await extApi.tabs.captureVisibleTab(null, { format: "png" });
    if (!dataUrl) throw new Error("empty capture");
    let copied = false;
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      try {
        const blob = await fetch(dataUrl).then((r) => r.blob());
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (copied) {
      screenshotBtn.textContent = "Copied PNG!";
    } else {
      const slug = (currentReport?.domain || activeTabHost || "page").replace(/[^a-z0-9.-]+/gi, "-");
      downloadDataUrl(dataUrl, `cmh-${slug}.png`);
      screenshotBtn.textContent = "Saved PNG!";
    }
  } catch {
    screenshotBtn.textContent = "Failed";
  } finally {
    setTimeout(() => {
      screenshotBtn.textContent = orig;
      screenshotBtn.disabled = false;
    }, 1500);
  }
});

screenshotSaveBtn.addEventListener("click", async () => {
  if (!extApi?.tabs?.captureVisibleTab) return;
  screenshotSaveBtn.disabled = true;
  try {
    const dataUrl = await extApi.tabs.captureVisibleTab(null, { format: "png" });
    if (dataUrl) {
      const slug = (currentReport?.domain || activeTabHost || "page").replace(/[^a-z0-9.-]+/gi, "-");
      downloadDataUrl(dataUrl, `cmh-${slug}.png`);
      screenshotSaveBtn.textContent = "✓";
    }
  } catch {
    screenshotSaveBtn.textContent = "!";
  } finally {
    setTimeout(() => {
      screenshotSaveBtn.textContent = "↓";
      screenshotSaveBtn.disabled = false;
    }, 1400);
  }
});

async function openSizedPreview(url, w, h, left = undefined) {
  if (extApi?.windows?.create) {
    const opts = { url, width: w, height: h, type: "popup" };
    if (typeof left === "number") opts.left = left;
    await extApi.windows.create(opts).catch(() => {});
  } else {
    window.open(url, "_blank", `noopener,width=${w},height=${h}`);
  }
}

for (const btn of presetButtons) {
  btn.addEventListener("click", () => {
    const w = Number(btn.dataset.w) || 390;
    const h = Number(btn.dataset.h) || 844;
    const targetUrl = btn.dataset.targetUrl || activeTabUrl || `https://${currentReport?.domain || "changemyhost.com"}/`;
    openSizedPreview(targetUrl, w, h);
  });
}

rotatePresetsBtn.addEventListener("click", () => {
  rotateViewports = !rotateViewports;
  rotatePresetsBtn.classList.toggle("is-active", rotateViewports);
  updatePresetButtonLabels();
});

compareViewportsBtn.addEventListener("click", async () => {
  const targetUrl = activeTabUrl || `https://${currentReport?.domain || "changemyhost.com"}/`;
  await openSizedPreview(targetUrl, 390, 844, 24);
  await openSizedPreview(targetUrl, 1440, 900, 430);
});

customVpForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const w = Math.max(240, Math.min(3840, Number(customVpW.value) || 430));
  const h = Math.max(240, Math.min(2160, Number(customVpH.value) || 932));
  const targetUrl = activeTabUrl || `https://${currentReport?.domain || "changemyhost.com"}/`;
  openSizedPreview(targetUrl, w, h);
});

checkSitemapBtn.addEventListener("click", async () => {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  const orig = "Check sitemap";
  checkSitemapBtn.disabled = true;
  checkSitemapBtn.textContent = "Checking…";
  sitemapStatus.classList.remove("hidden");
  sitemapStatus.textContent = "Fetching sitemap.xml…";

  try {
    const hint = currentLiveTabInfo?.robotsSitemapHint || "";
    const res = await extApi.scripting.executeScript({
      target: { tabId: activeTabId },
      args: [hint],
      func: async (hintUrl) => {
        const candidates = [
          hintUrl,
          `${window.location.origin}/sitemap.xml`,
          `${window.location.origin}/sitemap_index.xml`,
        ].filter(Boolean);
        for (const url of candidates) {
          try {
            const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
            if (r.ok) {
              const text = await r.text();
              if (/<(?:urlset|sitemapindex|loc)\b/i.test(text)) {
                return { ok: true, url, status: r.status, text: text.slice(0, 250000) };
              }
            }
          } catch {
            // Try next candidate URL.
          }
        }
        return { ok: false };
      },
    });
    const out = res?.[0]?.result;
    if (!out?.ok) {
      sitemapStatus.textContent = "No XML sitemap found at /sitemap.xml or /sitemap_index.xml.";
      return;
    }
    const parsed = parseSitemapXml(out.text, activeTabUrl);
    if (parsed.kind === "index") {
      sitemapStatus.textContent = `Sitemap Index (${parsed.count} child sitemaps) at ${out.url}`;
    } else if (parsed.kind === "urlset") {
      const inc = parsed.containsCurrentUrl === true ? "✓ Current URL listed" : "Current URL not found in sitemap";
      sitemapStatus.textContent = `Sitemap (${parsed.count} URLs) · ${inc}`;
    } else {
      sitemapStatus.textContent = `Valid XML at ${out.url} (${parsed.count} <loc> entries)`;
    }
  } catch {
    sitemapStatus.textContent = "Could not fetch sitemap on this origin.";
  } finally {
    checkSitemapBtn.textContent = orig;
    checkSitemapBtn.disabled = false;
  }
});

function renderFilteredBrokenLinks() {
  clearNode(brokenLinksList);
  const filtered = brokenLinksCache.filter((item) => {
    if (brokenLinksFilter === "broken") return item.kind === "broken";
    if (brokenLinksFilter === "redirect") return item.kind === "redirect";
    return true;
  });
  if (!filtered.length) {
    brokenLinksList.classList.add("hidden");
    return;
  }
  for (const item of filtered.slice(0, 25)) {
    const li = document.createElement("li");
    li.className = "sec-row";
    const jumpBtn = document.createElement("button");
    jumpBtn.type = "button";
    jumpBtn.className = "sec-hop-url broken-jump-btn";
    jumpBtn.textContent = item.url;
    jumpBtn.title = "Scroll to link on page";
    jumpBtn.addEventListener("click", async () => {
      await extApi.scripting
        .executeScript({
          target: { tabId: activeTabId },
          args: [item.url],
          func: (rel) => {
            const match = Array.from(document.querySelectorAll("[data-cmh-broken-url]")).find(
              (el) => el.getAttribute("data-cmh-broken-url") === rel,
            );
            if (match) match.scrollIntoView({ behavior: "smooth", block: "center" });
          },
        })
        .catch(() => {});
    });
    const badge = document.createElement("span");
    badge.className = `badge ${item.kind === "broken" ? "tone-slow" : "tone-ok"}`;
    badge.textContent = String(item.status);
    li.appendChild(jumpBtn);
    li.appendChild(badge);
    brokenLinksList.appendChild(li);
  }
  brokenLinksList.classList.remove("hidden");
}

for (const fBtn of brokenFilterBtns) {
  fBtn.addEventListener("click", () => {
    brokenLinksFilter = fBtn.dataset.filter || "all";
    for (const b of brokenFilterBtns) b.classList.toggle("is-active", b === fBtn);
    renderFilteredBrokenLinks();
  });
}

brokenCopyMdBtn.addEventListener("click", async () => {
  if (!brokenLinksCache.length) return;
  const md = formatBrokenLinksExport(brokenLinksCache, currentReport?.domain || activeTabHost || "", "md");
  const ok = await copyText(md);
  brokenCopyMdBtn.textContent = ok ? "Copied!" : "Failed";
  setTimeout(() => {
    brokenCopyMdBtn.textContent = "Copy MD";
  }, 1300);
});

brokenCsvBtn.addEventListener("click", () => {
  if (!brokenLinksCache.length) return;
  const csv = formatBrokenLinksExport(brokenLinksCache, currentReport?.domain || activeTabHost || "", "csv");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const slug = (currentReport?.domain || activeTabHost || "links").replace(/[^a-z0-9.-]+/gi, "-");
  downloadDataUrl(url, `cmh-${slug}-links.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

checkLinksBtn.addEventListener("click", async () => {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  const orig = checkLinksBtn.textContent;
  checkLinksBtn.disabled = true;
  checkLinksBtn.textContent = "Scanning…";
  clearNode(brokenLinksList);
  brokenLinksCache = [];
  brokenLinksList.classList.add("hidden");
  brokenLinksToolbar.classList.add("hidden");
  clearLinksBtn.classList.add("hidden");
  brokenLinksStatus.textContent = "Testing up to 50 internal links on this tab…";

  try {
    const res = await extApi.scripting.executeScript({
      target: { tabId: activeTabId },
      func: async () => {
        for (const old of document.querySelectorAll('[data-cmh-badge="broken"]')) old.remove();
        for (const oldA of document.querySelectorAll('[data-cmh-broken-url]')) {
          oldA.removeAttribute("data-cmh-broken-url");
          oldA.style.outline = "";
        }

        const origin = window.location.origin;
        const map = new Map();
        let skippedExternal = 0;
        for (const a of document.querySelectorAll("a[href]")) {
          const raw = (a.getAttribute("href") || "").trim();
          if (!raw || raw.startsWith("#") || /^mailto:|^tel:|^javascript:/i.test(raw)) continue;
          try {
            const u = new URL(raw, window.location.href);
            if (u.protocol !== "http:" && u.protocol !== "https:") continue;
            if (u.origin !== origin) {
              skippedExternal += 1;
              continue;
            }
            const clean = `${u.origin}${u.pathname}${u.search}`;
            if (!map.has(clean) && map.size < 50) {
              map.set(clean, { els: [a], text: (a.textContent || "").trim().slice(0, 50) || u.pathname });
            } else if (map.has(clean)) {
              map.get(clean).els.push(a);
            }
          } catch {
            // Skip invalid URLs.
          }
        }

        const targets = Array.from(map.entries());
        const issues = [];
        let brokenCount = 0;
        let redirectCount = 0;
        let idx = 0;
        const worker = async () => {
          while (idx < targets.length) {
            const current = targets[idx++];
            const [url, info] = current;
            let status = 0;
            let redirected = false;
            try {
              let r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) });
              if (r.status === 405 || r.status === 501) {
                r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(4000) });
              }
              status = r.status;
              redirected = Boolean(r.redirected);
            } catch {
              status = 0;
            }
            const relUrl = url.replace(origin, "") || "/";
            if (status === 0 || status >= 400) {
              brokenCount += 1;
              issues.push({ url: relUrl, status: status || "ERR", kind: "broken", text: info.text });
              for (const el of info.els) {
                el.setAttribute("data-cmh-broken-url", relUrl);
                el.style.outline = "2px dashed #dc2626";
                const b = document.createElement("span");
                b.setAttribute("data-cmh-badge", "broken");
                b.style.cssText =
                  "display:inline-block;margin-left:4px;padding:1px 4px;border-radius:4px;background:#dc2626;color:#fff;font:800 10px/1.2 monospace;";
                b.textContent = String(status || "ERR");
                el.appendChild(b);
              }
            } else if (redirected) {
              redirectCount += 1;
              issues.push({ url: relUrl, status: "3xx", kind: "redirect", text: info.text });
              for (const el of info.els) {
                el.setAttribute("data-cmh-broken-url", relUrl);
              }
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(6, Math.max(1, targets.length)) }, () => worker()));
        return { checked: targets.length, brokenCount, redirectCount, issues, skippedExternal };
      },
    });
    const out = res?.[0]?.result;
    if (!out) {
      brokenLinksStatus.textContent = "Could not scan links on this tab.";
      return;
    }
    brokenLinksCache = out.issues || [];
    brokenLinksStatus.textContent = `Checked ${out.checked} internal (${out.skippedExternal} ext skipped) · ${out.brokenCount} broken · ${out.redirectCount} 3xx`;
    if (brokenLinksCache.length) {
      clearLinksBtn.classList.remove("hidden");
      brokenLinksToolbar.classList.remove("hidden");
      brokenLinksFilter = "all";
      for (const b of brokenFilterBtns) b.classList.toggle("is-active", b.dataset.filter === "all");
      renderFilteredBrokenLinks();
    }
  } catch {
    brokenLinksStatus.textContent = "Link check blocked on this page.";
  } finally {
    checkLinksBtn.textContent = orig;
    checkLinksBtn.disabled = false;
  }
});

clearLinksBtn.addEventListener("click", async () => {
  if (!activeTabId || !extApi?.scripting?.executeScript) return;
  await extApi.scripting
    .executeScript({
      target: { tabId: activeTabId },
      func: () => {
        for (const old of document.querySelectorAll('[data-cmh-badge="broken"]')) old.remove();
        for (const oldA of document.querySelectorAll("[data-cmh-broken-url]")) {
          oldA.removeAttribute("data-cmh-broken-url");
          oldA.style.outline = "";
        }
      },
    })
    .catch(() => {});
  clearLinksBtn.classList.add("hidden");
  brokenLinksToolbar.classList.add("hidden");
  brokenLinksCache = [];
  clearNode(brokenLinksList);
  brokenLinksList.classList.add("hidden");
  brokenLinksStatus.textContent = "Cleared page markers. Click Check links to re-scan.";
});

cookiesFilterInput.addEventListener("input", () => {
  if (currentCookiesDomain) renderFilteredCookies(currentCookiesDomain);
});

cookiesCopyBtn.addEventListener("click", async () => {
  const ok = await copyText(JSON.stringify(cookiesCache, null, 2));
  cookiesCopyBtn.textContent = ok ? "Copied!" : "Failed";
  setTimeout(() => {
    cookiesCopyBtn.textContent = "Copy JSON";
  }, 1300);
});

cookiesClearBypassBtn.addEventListener("click", async () => {
  if (!extApi?.cookies?.remove || !currentCookiesDomain) return;
  const bypass = cookiesCache.filter((c) => c.bypassesCache);
  for (const c of bypass) {
    const proto = c.secure ? "https://" : "http://";
    const dom = String(c.domain || currentCookiesDomain).replace(/^\./, "");
    await extApi.cookies.remove({ url: `${proto}${dom}${c.path || "/"}`, name: c.name }).catch(() => {});
  }
  await renderCookiesCard(currentCookiesDomain);
});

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
  await loadPrefsAndHistory();
  await refreshFromActiveTab();

  if (isSidePanelMode && extApi?.permissions?.contains && extApi?.tabs?.onActivated) {
    const hasTabs = await extApi.permissions.contains({ permissions: ["tabs"] }).catch(() => false);
    if (hasTabs) {
      extApi.tabs.onActivated.addListener(() => {
        refreshFromActiveTab();
      });
      extApi.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => {
        if (changeInfo.status === "complete" && tab?.active && tab?.url && tab.url !== activeTabUrl) {
          refreshFromActiveTab();
        }
      });
    }
  }
})();
