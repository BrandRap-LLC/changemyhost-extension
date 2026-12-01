import {
  extractHostname,
  extractLocalDevHost,
  fillFormsInPage,
  generateQaFormProfile,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const MENU_FILL_ID = "cmh-fill-forms";
const QA_FILL_PREFS_KEY = "cmh_qa_fill_prefs";

function registerContextMenus() {
  if (!extApi?.contextMenus?.create) return;
  try {
    extApi.contextMenus.removeAll?.(() => {
      extApi.contextMenus.create(
        {
          id: MENU_FILL_ID,
          title: "Fill forms (Change My Host)",
          contexts: ["page", "editable", "frame"],
        },
        () => {
          void extApi?.runtime?.lastError;
        },
      );
    });
  } catch {
    // Ignore contextMenu registration errors on platforms without support (e.g. Android).
  }
}

extApi?.runtime?.onInstalled?.addListener((details) => {
  registerContextMenus();
  if (details?.reason !== "install") return;
  try {
    extApi?.tabs?.create?.({
      url: "https://changemyhost.com/extension/welcome/",
    });
  } catch {
    // Ignore tab creation restrictions on restricted browser profiles.
  }
});

extApi?.runtime?.onStartup?.addListener(() => {
  registerContextMenus();
});

extApi?.contextMenus?.onClicked?.addListener(async (info, tab) => {
  if (info?.menuItemId !== MENU_FILL_ID || !tab?.id || !extApi?.scripting?.executeScript) return;
  let prefs = { emailPattern: "", autoCheckConsent: true, randomizePersona: true, fillPasswords: false };
  try {
    const stored = await extApi?.storage?.local?.get?.(QA_FILL_PREFS_KEY);
    if (stored?.[QA_FILL_PREFS_KEY] && typeof stored[QA_FILL_PREFS_KEY] === "object") {
      prefs = {
        emailPattern: String(stored[QA_FILL_PREFS_KEY].emailPattern || ""),
        autoCheckConsent: stored[QA_FILL_PREFS_KEY].autoCheckConsent !== false,
        randomizePersona: stored[QA_FILL_PREFS_KEY].randomizePersona !== false,
        fillPasswords: Boolean(stored[QA_FILL_PREFS_KEY].fillPasswords),
      };
    }
  } catch {
    // Use defaults if storage is unavailable.
  }

  const domain =
    extractHostname(tab.url) ||
    extractLocalDevHost(tab.url)?.host ||
    "example.com";
  const profile = generateQaFormProfile(domain, prefs.emailPattern, new Date(), {
    randomize: prefs.randomizePersona,
  });
  const opts = {
    checkConsent: prefs.autoCheckConsent,
    fillPasswords: prefs.fillPasswords,
    showToast: true,
  };

  try {
    await extApi.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: fillFormsInPage,
      args: [profile, opts],
    });
  } catch {
    await extApi.scripting
      .executeScript({
        target: { tabId: tab.id },
        func: fillFormsInPage,
        args: [profile, opts],
      })
      .catch(() => {});
  }
});
