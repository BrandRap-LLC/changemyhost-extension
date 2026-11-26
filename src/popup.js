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
const errorBox = document.getElementById("error-box");
const reportSection = document.getElementById("report-section");
const reportDomain = document.getElementById("report-domain");
const unreachableNote = document.getElementById("unreachable-note");
const reportRows = document.getElementById("report-rows");
const copyBtn = document.getElementById("copy-btn");
const quoteCta = document.getElementById("quote-cta");
const migrationLink = document.getElementById("migration-link");

let currentReport = null;

function setStatus(message) {
  if (!message) {
    statusBox.classList.add("hidden");
    statusBox.textContent = "";
    return;
  }
  statusBox.textContent = message;
  statusBox.classList.remove("hidden");
}

function setError(message) {
  if (!message) {
    errorBox.classList.add("hidden");
    errorBox.textContent = "";
    return;
  }
  errorBox.textContent = message;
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
    reportSection.classList.add("hidden");
    setStatus("");
    setError("Enter a public website domain (for example: mybakery.com).");
    return;
  }

  domainInput.value = host;
  setError("");
  reportSection.classList.add("hidden");
  setStatus(`Inspecting ${host}…`);
  submitBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}?site=${encodeURIComponent(host)}`);
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || `Lookup returned HTTP ${res.status}`);
    }
    const report = await res.json();
    setStatus("");
    renderReport(report);
  } catch (err) {
    setStatus("");
    setError(
      err instanceof Error && err.message
        ? err.message
        : "Could not inspect this site right now.",
    );
  } finally {
    submitBtn.disabled = false;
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

copyBtn.addEventListener("click", async () => {
  if (!currentReport) return;
  const text = formatPlainTextReport(currentReport);
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = "Copied!";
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
