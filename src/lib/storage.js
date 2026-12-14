// Everything the extension keeps, all of it in this browser's local extension storage.
// The cmh_* names are shared with released versions. Renaming one would lose people's data.
import { extApi } from "./browser.js";
import { cleanHistory, cleanSnapshots } from "./report.js";

const KEYS = {
  history: "cmh_recent_reports",
  snapshots: "cmh_migration_snapshots",
  hideTips: "cmh_hide_migration_tips",
  qaPrefs: "cmh_qa_fill_prefs",
  lastQaEmail: "cmh_last_qa_email",
  ui: "cmh_ui",
};

const MODES = ["standard", "advanced"];
const SECTIONS = ["tools", "mobile", "stack", "seo", "security", "dns"];

const CLEAN = {
  history: cleanHistory,
  snapshots: cleanSnapshots,
  hideTips: Boolean,
  qaPrefs: (v) => ({
    emailPattern: typeof v?.emailPattern === "string" ? v.emailPattern : "",
    autoCheckConsent: v?.autoCheckConsent !== false,
    randomizePersona: v?.randomizePersona !== false,
    fillPasswords: v?.fillPasswords === true,
  }),
  lastQaEmail: (v) => (typeof v === "string" ? v : ""),
  ui: (v) => ({
    mode: MODES.includes(v?.mode) ? v.mode : "standard",
    section: SECTIONS.includes(v?.section) ? v.section : "tools",
    followTabs: v?.followTabs === true,
  }),
};

/** Loads every setting. Missing, damaged, or unreadable values fall back to defaults. */
export async function loadSettings() {
  const raw = (await extApi?.storage?.local?.get(Object.values(KEYS)).catch(() => null)) ?? {};
  return Object.fromEntries(Object.entries(KEYS).map(([name, key]) => [name, CLEAN[name](raw[key])]));
}

/** Loads one setting, with the same fallbacks. */
export async function loadSetting(name) {
  const raw = await extApi.storage.local.get(KEYS[name]).catch(() => ({}));
  return CLEAN[name](raw[KEYS[name]]);
}

/** Calls back with the cleaned value whenever the popup, side panel or background saves a setting. */
export function onSettingChange(callback) {
  extApi.storage.local.onChanged.addListener((changes) => {
    for (const [name, key] of Object.entries(KEYS)) {
      if (key in changes) callback(name, CLEAN[name](changes[key].newValue));
    }
  });
}

/** Saves one setting. Returns false when the browser refused, for example because the disk is full. */
export async function saveSetting(name, value) {
  try {
    await extApi.storage.local.set({ [KEYS[name]]: value });
    return true;
  } catch {
    return false;
  }
}
