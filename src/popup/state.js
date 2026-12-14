import { extApi } from "../lib/browser.js";
import { loadSetting, saveSetting } from "../lib/storage.js";
import { notify, UserError } from "./dom.js";

export const isSidePanel = new URLSearchParams(location.search).get("mode") === "sidepanel";

/** What the popup is looking at. Only session.js changes these fields. */
export const state = {
  /** The browser tab that page tools act on: { id, windowId, url, host } or null. */
  tab: null,
  /** Name being inspected, for display and exports, for example "localhost:3000". */
  domain: "",
  /** Lookup result, or null. Local sites get a stub with isLocal set. */
  report: null,
  /** "idle", "loading", "ready", or "failed". */
  reportStatus: "idle",
  /** Findings from the open page, or null. */
  live: null,
  /** "none" when the page is not the open tab, "loading", "ready", or "blocked". */
  liveStatus: "none",
  /** Overlays and inspector already running in the page, from the scan. */
  pageTools: null,
  /** Why the lookup failed, ready to show. */
  error: "",
};

/**
 * The registered domain, such as example.com for www.example.com. Mail records, name servers and
 * saved "before" results belong to it. Until the lookup answers, the host itself is the best guess.
 */
export function zone() {
  const domain = state.report?.domain;
  return domain && `.${state.domain}`.endsWith(`.${domain}`) ? domain : state.domain;
}

/** Saved settings, filled in at startup by lib/storage.js. */
export const settings = {};

let lastSave = Promise.resolve();

/**
 * Saves a setting computed from its stored value. Reading it first keeps the popup and the side
 * panel, which can both be open, from undoing each other's changes.
 */
export function updateSetting(name, change) {
  // One at a time, or two quick changes would both start from the same stored value.
  lastSave = lastSave.catch(() => {}).then(async () => {
    settings[name] = change(await loadSetting(name));
    if (!(await saveSetting(name, settings[name]))) notify("The browser could not save that.", "bad");
  });
  return lastSave;
}

/**
 * Returns the inspected tab after checking it is still the one in front, so a tool can never act on
 * a different site than the one named in the popup.
 */
export async function requireTab() {
  if (!state.tab) throw new UserError("Open a website in this window first.");
  const [active] = await extApi.tabs.query({ active: true, currentWindow: true });
  if (active?.id !== state.tab.id) throw new UserError("You switched tabs. Check this tab first.");
  // The browser hides the address again when the tab moves to a site the icon was not clicked on.
  if (!active.url || new URL(active.url).origin !== new URL(state.tab.url).origin) {
    throw new UserError("This tab moved to another page. Click the extension icon there first.");
  }
  return { ...state.tab, url: active.url };
}

/** Why page findings are missing, or an empty string when they are there. */
export function liveNote() {
  if (state.live) return "";
  if (state.liveStatus === "loading") return "Checking the open page…";
  if (state.liveStatus === "blocked" && isSidePanel) {
    return "To see page checks, click the extension icon on this tab, then check it again here.";
  }
  if (state.liveStatus === "blocked") return "This page could not be read. The browser may not allow extensions here.";
  return state.domain
    ? `To see page checks, open ${state.domain} in a tab and click the extension icon there.`
    : "Open a website and click the extension icon there to see page checks.";
}
