import {
  buildRows,
  extractHostname,
  formatPlainTextReport,
  hostMigrationFor,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const API_BASE = "https://changemyhost.com/api/lookup";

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
const unreachableNote = document.getElementById("unreachable-note");
const reportRows = document.getElementById("report-rows");
const copyBtn = document.getElementById("copy-btn");
const quoteCta = document.getElementById("quote-cta");
const migrationLink = document.getElementById("migration-link");

let currentReport = null;
let activeController = null;
let requestSeq = 0;
let lastQuery = "";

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

function renderReport(report) {
  currentReport = report;
  reportDomain.textContent = report.domain;
  unreachableNote.classList.toggle("hidden", Boolean(report.reachable));

  // Clear and rebuild rows strictly via textContent (required for AMO safety).
  while (reportRows.firstChild) {
    reportRows.removeChild(reportRows.firstChild);
  }

  for (const row of buildRows(report)) {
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
    const res = await fetch(`${API_BASE}?site=${encodeURIComponent(host)}`, {
      signal: controller.signal,
    });
    if (seq !== requestSeq) return;
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || `Lookup returned HTTP ${res.status}`);
    }
    const report = await res.json();
    if (seq !== requestSeq) return;
    setLoading(false);
    renderReport(report);
  } catch (err) {
    if (seq !== requestSeq || controller.signal.reason === "superseded" || controller.signal.reason === "cancelled") {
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

copyBtn.addEventListener("click", async () => {
  if (!currentReport) return;
  const text = formatPlainTextReport(currentReport);
  try {
    const ok = await copyText(text);
    copyBtn.textContent = ok ? "Copied!" : "Copy failed";
    setTimeout(() => {
      copyBtn.textContent = "Copy report";
    }, 1500);
  } catch {
    copyBtn.textContent = "Copy failed";
  }
});

(async () => {
  const activeUrl = await getActiveTabUrl();
  const host = extractHostname(activeUrl);
  if (host) {
    await runLookup(host);
  } else {
    setStatus("Open any website tab or type a domain above to inspect it.");
  }
})();
