import {
  clearFormsInPage,
  extractHostname,
  extractLocalDevHost,
  fillFormsInPage,
  fillSingleFieldInPage,
  generateQaFormProfile,
} from "./lib.js";

const extApi = globalThis.browser ?? globalThis.chrome;
const MENU_ROOT_ID = "cmh-root";
const MENU_FILL_ID = "cmh-fill-forms";
const MENU_FILL_SINGLE_ID = "cmh-fill-single";
const MENU_CLEAR_ID = "cmh-clear-forms";
const QA_FILL_PREFS_KEY = "cmh_qa_fill_prefs";
const LAST_QA_EMAIL_KEY = "cmh_last_qa_email";

function registerContextMenus() {
  if (!extApi?.contextMenus?.create) return;
  const ignoreErr = () => {
    void extApi?.runtime?.lastError;
  };
  try {
    extApi.contextMenus.removeAll?.(() => {
      extApi.contextMenus.create(
        {
          id: MENU_ROOT_ID,
          title: "Change My Host",
          contexts: ["page", "editable", "frame"],
        },
        ignoreErr,
      );
      extApi.contextMenus.create(
        {
          id: MENU_FILL_ID,
          parentId: MENU_ROOT_ID,
          title: "Fill forms (all fields)",
          contexts: ["page", "editable", "frame"],
        },
        ignoreErr,
      );
      extApi.contextMenus.create(
        {
          id: MENU_FILL_SINGLE_ID,
          parentId: MENU_ROOT_ID,
          title: "Fill this single field",
          contexts: ["editable"],
        },
        ignoreErr,
      );
      extApi.contextMenus.create(
        {
          id: MENU_CLEAR_ID,
          parentId: MENU_ROOT_ID,
          title: "Clear forms",
          contexts: ["page", "editable", "frame"],
        },
        ignoreErr,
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
  const menuId = info?.menuItemId;
  if (!tab?.id || !extApi?.scripting?.executeScript) return;
  if (![MENU_FILL_ID, MENU_FILL_SINGLE_ID, MENU_CLEAR_ID].includes(menuId)) return;

  if (menuId === MENU_CLEAR_ID) {
    try {
      await extApi.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: clearFormsInPage,
        args: [{ showToast: true }],
      });
    } catch {
      await extApi.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: clearFormsInPage,
          args: [{ showToast: true }],
        })
        .catch(() => {});
    }
    return;
  }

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
    await extApi?.storage?.local?.set?.({ [LAST_QA_EMAIL_KEY]: profile.email });
  } catch {
    // Ignore storage write failures.
  }

  if (menuId === MENU_FILL_SINGLE_ID) {
    const singleTarget = typeof info?.frameId === "number" ? { tabId: tab.id, frameIds: [info.frameId] } : { tabId: tab.id };
    try {
      await extApi.scripting.executeScript({
        target: singleTarget,
        func: fillSingleFieldInPage,
        args: [profile, opts],
      });
    } catch {
      await extApi.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: fillSingleFieldInPage,
          args: [profile, opts],
        })
        .catch(() => {});
    }
    return;
  }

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
