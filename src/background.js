import { extApi, fillFocusedField, runOnForms, callPage } from "./lib/browser.js";
import { generateQaFormProfile } from "./lib/forms.js";
import { extractHostname, extractLocalDevHost } from "./lib/hosts.js";
import { loadSettings, saveSetting } from "./lib/storage.js";

const MENUS = [
  { id: "cmh-root", title: "Change My Host", contexts: ["page", "editable", "frame"] },
  { id: "cmh-fill-forms", parentId: "cmh-root", title: "Fill forms (all fields)", contexts: ["page", "editable", "frame"] },
  { id: "cmh-fill-single", parentId: "cmh-root", title: "Fill this field only", contexts: ["editable"] },
  { id: "cmh-clear-forms", parentId: "cmh-root", title: "Clear forms", contexts: ["page", "editable", "frame"] },
];

async function registerMenus() {
  // Firefox for Android has no context menus.
  if (!extApi.contextMenus) return;
  await extApi.contextMenus.removeAll();
  for (const menu of MENUS) extApi.contextMenus.create(menu, () => void extApi.runtime.lastError);
}

function formsMessage(verb, { count, foreignFrames }) {
  if (count > 0) return `${verb} ${count} field${count === 1 ? "" : "s"}`;
  if (foreignFrames > 0) return "this form is embedded from another site, so it can't be reached";
  return verb === "Filled" ? "no fields to fill here" : "nothing to clear";
}

async function runFormAction(action, tab, frameId) {
  if (!tab?.id) return;
  let message;
  if (action === "clear") {
    message = formsMessage("Cleared", await runOnForms(tab.id, "clearForms"));
  } else {
    const { qaPrefs } = await loadSettings();
    const domain = extractHostname(tab.url) ?? extractLocalDevHost(tab.url)?.host ?? "example.com";
    const profile = generateQaFormProfile(domain, qaPrefs.emailPattern, new Date(), { randomize: qaPrefs.randomizePersona });
    const options = { checkConsent: qaPrefs.autoCheckConsent, fillPasswords: qaPrefs.fillPasswords };
    if (action === "fill-one") {
      const { filled, reason } = await fillFocusedField(tab.id, frameId, profile, options);
      message = filled
        ? "field filled"
        : reason === "skipped"
          ? "this kind of field is never filled"
          : "click inside a field first";
      if (filled) await saveSetting("lastQaEmail", profile.email);
    } else {
      const result = await runOnForms(tab.id, "fillForms", profile, options);
      if (result.count > 0) await saveSetting("lastQaEmail", profile.email);
      message = formsMessage("Filled", result);
    }
  }
  await callPage(tab.id, "forms", "toast", message);
}

// Browser pages and extension stores refuse scripts, and there is nowhere on them to show a message.
const quietly = (promise) => promise.catch((err) => console.debug("Form action not available here:", err.message));

extApi.runtime.onInstalled.addListener(({ reason }) => {
  registerMenus();
  if (reason === "install") extApi.tabs.create({ url: "https://changemyhost.com/extension/welcome/" });
});
extApi.runtime.onStartup.addListener(registerMenus);

extApi.contextMenus?.onClicked.addListener((info, tab) => {
  const action = { "cmh-fill-forms": "fill", "cmh-fill-single": "fill-one", "cmh-clear-forms": "clear" }[info.menuItemId];
  if (action) quietly(runFormAction(action, tab, info.frameId));
});

extApi.commands?.onCommand.addListener(async (command, commandTab) => {
  const action = { "fill-forms": "fill", "clear-forms": "clear" }[command];
  if (!action) return;
  const tab = commandTab ?? (await extApi.tabs.query({ active: true, currentWindow: true }))[0];
  quietly(runFormAction(action, tab));
});
