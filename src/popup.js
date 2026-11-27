import {
  buildRows,
  computeRiskAlerts,
  externalToolLinks,
  extractHostname,
  formatHistoryCsv,
  formatMarkdownReport,
  formatPlainTextReport,
  hostMigrationFor,
  parseWpAssetsFromUrls,
  shareReportUrl,
  upsertHistory,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const API_BASE = "https://changemyhost.com/api/lookup";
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
const riskAlerts = document.getElementById("risk-alerts");
const unreachableNote = document.getElementById("unreachable-note");
const reportRows = document.getElementById("report-rows");
const copyBtn = document.getElementById("copy-btn");
const copyMdBtn = document.getElementById("copy-md-btn");
const shareBtn = document.getElementById("share-btn");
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
let requestSeq = 0;
let lastQuery = "";
let historyCache = [];
let activeTabHost = "";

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
  while (historyList.firstChild) historyList.removeChild(historyList.firstChild);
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

async function scanActiveTabWpAssets(targetDomain) {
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
      func: () =>
        Array.from(document.querySelectorAll("script[src], link[href]"), (el) =>
          el.getAttribute("src") || el.getAttribute("href") || "",
        ),
    });
    const urls = res?.[0]?.result;
    return parseWpAssetsFromUrls(urls);
  } catch {
    return null;
  }
}

function renderReport(report, liveTabInfo = null) {
  currentReport = report;
  currentLiveTabInfo = liveTabInfo;
  reportDomain.textContent = report.domain;
  unreachableNote.classList.toggle("hidden", Boolean(report.reachable));

  // Clear and rebuild alerts & rows strictly via textContent (required for AMO safety).
  while (riskAlerts.firstChild) riskAlerts.removeChild(riskAlerts.firstChild);
  const alerts = computeRiskAlerts(report);
  for (const alert of alerts) {
    const li = document.createElement("li");
    li.className = alert.tone === "info" ? "risk-alert risk-alert-info" : "risk-alert";
    li.textContent = alert.text;
    riskAlerts.appendChild(li);
  }
  riskAlerts.classList.toggle("hidden", alerts.length === 0);

  while (reportRows.firstChild) reportRows.removeChild(reportRows.firstChild);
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

  const extLinks = externalToolLinks(report.domain);
  pagespeedLink.href = extLinks.pagespeed;
  mxtoolboxLink.href = extLinks.mxtoolbox;

  quoteCta.href = `https://changemyhost.com/contact/?website=${encodeURIComponent(
    report.domain,
  )}&from=extension`;
  quoteCta.textContent = `Get a free moving plan for ${report.domain}`;

  const match = hostMigrationFor(report.host?.name);
  if (match) {
    migrationLink.href = match.url;
    migrationLink.textContent = `Moving off ${match.name}? Read our zero-downtime guide →`;
    migrationLink.classList.remove("hidden");
  } else {
    migrationLink.classList.add("hidden");
  }

  reportSection.classList.remove("hidden");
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
      scanActiveTabWpAssets(host),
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

async function getActiveTabUrl() {
  if (!extApi?.tabs?.query) return "";
  try {
    const tabs = await extApi.tabs.query({ active: true, currentWindow: true });
    return tabs?.[0]?.url || "";
  } catch {
    return "";
  }
}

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
  const activeUrl = await getActiveTabUrl();
  const host = extractHostname(activeUrl);
  activeTabHost = host || "";
  if (host) {
    await runLookup(host);
  } else {
    setStatus("Open any website tab or type a domain above to inspect it.");
  }
})();
