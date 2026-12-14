// Finds out what to inspect, runs the lookup and the page scan side by side, and reports progress.
import { extApi, scanTab } from "../lib/browser.js";
import { extractHostname, extractLocalDevHost, stripWww } from "../lib/hosts.js";
import { analyzeScan } from "../lib/live.js";
import { normalizeReport, upsertHistory } from "../lib/report.js";
import { UserError } from "./dom.js";
import { isSidePanel, state, updateSetting } from "./state.js";

const LOOKUP_URL = "https://changemyhost.com/api/lookup";
const DNS_URL = "https://changemyhost.com/api/dns-propagation";
const LOOKUP_TIMEOUT_MS = 15_000;
const SCAN_TIMEOUT_MS = 15_000;

/** Calls one of the website's JSON endpoints. Throws UserError with a message fit to show. */
async function callApi(base, params, { signal, timeoutMs = LOOKUP_TIMEOUT_MS, fresh = false } = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  let res;
  try {
    res = await fetch(`${base}?${new URLSearchParams(params)}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: fresh ? "reload" : "default",
      credentials: "omit",
    });
    if (res.ok) return await res.json();
  } catch (err) {
    if (signal?.aborted) throw err;
    if (timeout.aborted) throw new UserError("The check took too long. Please try again.");
    if (navigator.onLine === false) throw new UserError("You appear to be offline.");
    throw new UserError(
      err instanceof SyntaxError ? "The check returned an unreadable answer. Please try again." : "Could not reach changemyhost.com.",
    );
  }
  if (res.status === 429) throw new UserError("Too many checks in a row. Please wait a minute.");
  if (res.status === 400) {
    // The API explains bad input in one plain sentence. Anything else is not meant for people.
    const text = (await res.text().catch(() => "")).trim();
    if (text && text.length <= 200 && !/[<{]/.test(text)) throw new UserError(text);
  }
  throw new UserError(`The check failed (HTTP ${res.status}). Please try again.`);
}

let current = null;

/** Starts a new inspection and cancels the one before it. */
function begin({ tab, domain, report = null, reportStatus, liveStatus }) {
  current?.abort();
  current = new AbortController();
  Object.assign(state, { tab, domain, report, reportStatus, live: null, liveStatus, pageTools: null, error: "" });
  return current.signal;
}

/** Public or local host name of a URL, without www. */
const hostOf = (url) => stripWww(extractHostname(url) ?? extractLocalDevHost(url)?.host);

async function runScan(signal, onChange) {
  let live = null;
  let moved = false;
  try {
    const scan = await Promise.race([
      scanTab(state.tab.id),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Page scan timed out")), SCAN_TIMEOUT_MS)),
    ]);
    // The tab can move to another site without the popup hearing about it.
    moved = hostOf(scan?.snapshot.url) !== stripWww(state.tab.host);
    live = moved ? null : analyzeScan(scan);
    if (signal.aborted) return;
    state.pageTools = scan?.tools ?? null;
  } catch (err) {
    console.debug("Page scan unavailable:", err.message);
  }
  if (signal.aborted) return;
  state.live = live;
  state.liveStatus = live ? "ready" : moved ? "none" : "blocked";
  onChange("live");
}

async function runReport(host, signal, fresh, onChange) {
  let report = null;
  try {
    report = normalizeReport(await callApi(LOOKUP_URL, { site: host }, { signal, fresh }));
    if (!report) throw new UserError("The check returned an unreadable answer. Please try again.");
    if (signal.aborted) return;
    Object.assign(state, { report, reportStatus: "ready" });
  } catch (err) {
    if (signal.aborted) return;
    if (!(err instanceof UserError)) console.error(err);
    Object.assign(state, {
      reportStatus: "failed",
      error: err instanceof UserError ? err.message : "Something went wrong. Please try again.",
    });
  }
  onChange("report");
  if (report) await updateSetting("history", (history) => upsertHistory(history, report));
  if (!signal.aborted) onChange("history");
}

/** Inspects a public host. The page is scanned too when it is the one open in `tab`. */
export async function inspectHost(host, { tab = state.tab, fresh = false, onChange }) {
  const isOpen = Boolean(tab) && stripWww(tab.host) === stripWww(host);
  const signal = begin({ tab, domain: host, reportStatus: "loading", liveStatus: isOpen ? "loading" : "none" });
  onChange("start");
  await Promise.all([runReport(host, signal, fresh, onChange), isOpen && runScan(signal, onChange)]);
}

/** Inspects a local or staging site inside the browser. Nothing is sent anywhere. */
async function inspectLocal(local, tab, onChange) {
  const signal = begin({
    tab,
    domain: local.label,
    report: {
      domain: local.label,
      reachable: true,
      isLocal: true,
      host: { name: "Local or private site", confidence: "confirmed", evidence: [local.origin] },
    },
    reportStatus: "ready",
    liveStatus: "loading",
  });
  onChange("start");
  await runScan(signal, onChange);
}

/** Inspects whatever is open in the current tab. Returns a hint to show when there is nothing to do. */
export async function inspectActiveTab({ fresh = false, onChange }) {
  const [active] = await extApi.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  const url = active?.url ?? "";
  const host = extractHostname(url);
  const local = extractLocalDevHost(url);
  if (!host && !local) {
    begin({ tab: null, domain: "", reportStatus: "idle", liveStatus: "none" });
    onChange("start");
    return !url && isSidePanel
      ? "Click the extension icon on this tab to check it, or type a domain above."
      : "Open a website, or type a domain above.";
  }
  const tab = { id: active.id, windowId: active.windowId, url, host: host ?? local.host };
  if (host) await inspectHost(host, { tab, fresh, onChange });
  else await inspectLocal(local, tab, onChange);
  return "";
}

/** Checks one record type against public resolvers around the world. */
export async function lookupDns(domain, type, signal) {
  const raw = await callApi(DNS_URL, { site: domain, type }, { signal });
  if (!Array.isArray(raw?.resolvers)) throw new UserError("The check returned an unreadable answer. Please try again.");
  const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  return {
    status: text(raw.status),
    summary: text(raw.summary),
    resolvers: raw.resolvers
      .filter((r) => r && typeof r === "object")
      .map((r) => ({
        name: text(r.name),
        ip: text(r.ip),
        region: text(r.region),
        ok: r.ok === true,
        error: text(r.error),
        ttl: text(r.ttl),
        ms: text(r.ms),
        records: Array.isArray(r.records) ? r.records.map(text) : [],
      })),
  };
}
