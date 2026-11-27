import {
  analyzeSiteAudit,
  buildRows,
  buildSecurityChecks,
  computeRiskAlerts,
  computeSiteGrade,
  detectTechAndPixels,
  externalToolLinks,
  extractHostname,
  formatHistoryCsv,
  formatMarkdownReport,
  formatPlainTextReport,
  gradeCtaCopy,
  hostMigrationFor,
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
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const panels = {
  overview: document.getElementById("panel-overview"),
  stack: document.getElementById("panel-stack"),
  security: document.getElementById("panel-security"),
  dns: document.getElementById("panel-dns"),
};
const riskAlerts = document.getElementById("risk-alerts");
const unreachableNote = document.getElementById("unreachable-note");
const reportRows = document.getElementById("report-rows");
const stackTabNote = document.getElementById("stack-tab-note");
const stackChips = document.getElementById("stack-chips");
const guardrailList = document.getElementById("guardrail-list");
const schemaChips = document.getElementById("schema-chips");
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

async function scanActiveTabLiveInfo(targetDomain) {
  if (!extApi?.scripting?.executeScript || !extApi?.tabs?.query) return null;
  const cleanTarget = targetDomain.replace(/^www\./, "");
  const cleanActive = activeTabHost.replace(/^www\./, "");
  if (!cleanActive || cleanActive !== cleanTarget) return null;

  try {
    const tabs = await extApi.tabs.query({ active: true, currentWindow: true });
    const tabId = tabs?.[0]?.id;
    if (!tabId) return null;
    const res = await extApi.scripting.executeScript({
      target: { tabId },
      func: async () => {
        const attr = (sel, name) => document.querySelector(sel)?.getAttribute(name) || "";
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
          try {
            if (Boolean(window[key])) globals.push(key);
          } catch {
            // Ignore getter errors.
          }
        }
        const htmlHints = [];
        if (document.getElementById("__next") || document.querySelector("script[src*='/_next/']")) htmlHints.push("next");
        if (document.querySelector("[data-astro-cid], astro-island")) htmlHints.push("astro");
        if (document.querySelector("[ng-version]")) htmlHints.push("ng");
        if (document.querySelector("html[data-wf-domain]")) htmlHints.push("webflow");
        if (document.body?.className?.includes("woocommerce")) htmlHints.push("woocommerce");
        if (document.querySelector("link[href*='tailwind'], style[data-tailwind]")) htmlHints.push("tailwind");

        const urls = Array.from(document.querySelectorAll("script[src], link[href], img[src]"), (el) =>
          el.getAttribute("src") || el.getAttribute("href") || "",
        );
        const inlineScripts = Array.from(
          document.querySelectorAll("script:not([src])"),
          (s) => s.textContent?.slice(0, 1200) || "",
        ).join("\n");
        for (const m of inlineScripts.match(/GTM-[A-Z0-9]{4,10}|\bG-[A-Z0-9]{6,12}\b/g) || []) {
          urls.push(m);
        }

        const grab = async (path, readText = false) => {
          try {
            const r = await fetch(path, { signal: AbortSignal.timeout(2500), credentials: "omit" });
            return { status: r.status, text: readText && r.ok ? (await r.text()).slice(0, 8192) : "" };
          } catch {
            return { status: 0, text: "" };
          }
        };
        const [robotsTxt, sitemapXml, llmsTxt] = await Promise.all([
          grab("/robots.txt", true),
          grab("/sitemap.xml", false),
          grab("/llms.txt", false),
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
            h1Count: document.querySelectorAll("h1").length,
            ogTitle: attr('meta[property="og:title"]', "content"),
            ogImage: attr('meta[property="og:image"]', "content"),
            jsonLdRaw: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), (el) => el.textContent || ""),
          },
          siteFiles: { robotsTxt, sitemapXml, llmsTxt },
        };
      },
    });
    const payload = res?.[0]?.result;
    if (!payload?.snapshot) return null;
    return {
      ...parseWpAssetsFromUrls(payload.snapshot.urls, payload.snapshot.protocol),
      stack: detectTechAndPixels(payload.snapshot),
      audit: analyzeSiteAudit(payload.snapshot, payload.siteFiles),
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

function renderStackTab(report, liveTabInfo) {
  clearNode(stackChips);
  clearNode(guardrailList);
  clearNode(schemaChips);

  const hasLive = Boolean(liveTabInfo?.stack && liveTabInfo?.audit);
  if (!hasLive) {
    stackTabNote.textContent = `Open ${report?.domain || "this site"} in the active tab and re-run to inspect live pixels, DOM guardrails, robots.txt, and llms.txt.`;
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

  if (hasLive) {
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
  } else {
    const li = document.createElement("li");
    li.className = "sec-muted";
    li.textContent = "Active tab required for live robots.txt, canonical, H1, sitemap.xml, and llms.txt checks.";
    guardrailList.appendChild(li);

    const schemaEmpty = document.createElement("p");
    schemaEmpty.className = "sec-muted";
    schemaEmpty.textContent = "Open site in active tab to inspect JSON-LD & Open Graph tags.";
    schemaChips.appendChild(schemaEmpty);
  }
}

function renderSecurityTab(report, liveTabInfo) {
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
  const host = extractHostname(activeTab.url);
  activeTabHost = host || "";
  activeTabId = activeTab.id;
  if (host) {
    await runLookup(host);
  } else {
    setStatus("Open any website tab or type a domain above to inspect it.");
  }
})();
