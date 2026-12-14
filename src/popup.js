import { extApi } from "./lib/browser.js";
import { extractHostname, extractLocalDevHost, stripWww } from "./lib/hosts.js";
import { formatHistoryCsv } from "./lib/report.js";
import { loadSettings, onSettingChange } from "./lib/storage.js";
import { renderCookies, setupCookies } from "./popup/cookies.js";
import { renderDns, setupDns } from "./popup/dns.js";
import { $, cancelConfirmation, download, h, notify, onAction, onConfirmedAction, setupTabs, show } from "./popup/dom.js";
import { inspectActiveTab, inspectHost } from "./popup/session.js";
import { isSidePanel, settings, state, updateSetting } from "./popup/state.js";
import { renderPageTools, resetLinks, setupTools } from "./popup/tools.js";
import { loadSocialImage, renderAdvanced } from "./popup/view-advanced.js";
import { renderDiff, renderStandard } from "./popup/view-standard.js";

function setHint(text) {
  $("hint").textContent = text;
  show($("hint"), Boolean(text));
}

/** The grade on the toolbar icon, for the tab it belongs to. */
function updateIconBadge(grade) {
  const { tab, domain } = state;
  if (!grade.grade || !tab || stripWww(tab.host) !== stripWww(domain)) return;
  // Firefox for Android has no badge, and the tab may be gone already.
  Promise.all([
    extApi.action.setBadgeText?.({ tabId: tab.id, text: grade.grade }),
    extApi.action.setBadgeBackgroundColor?.({ tabId: tab.id, color: grade.color }),
    extApi.action.setBadgeTextColor?.({ tabId: tab.id, color: "#ffffff" }),
  ]).catch(() => {});
}

function renderHistory() {
  const items = settings.history;
  show($("history-section"), items.length > 0);
  $("history-title").textContent = `Recent checks (${items.length})`;
  $("history-list").replaceChildren(
    ...items.map((item) =>
      h(
        "li",
        {},
        h(
          "button",
          { type: "button", class: "history-btn", onclick: () => check(item.domain) },
          h("span", { text: item.domain }),
          h("span", { class: "muted", text: item.host || item.builtWith || "" }),
        ),
      ),
    ),
  );
}

/** Work that should only happen once someone opens the section that needs it. */
function openSection() {
  if (settings.ui.mode !== "advanced") return;
  if (settings.ui.section === "dns") renderDns();
  if (settings.ui.section === "seo") loadSocialImage();
}

function onChange(what) {
  if (what === "history") {
    renderHistory();
    return;
  }
  if (what === "start") {
    cancelConfirmation();
    $("domain-input").value = state.domain;
    $("tab-changed-text").textContent = "";
    setHint("");
    resetLinks();
  }
  updateIconBadge(renderStandard());
  renderAdvanced();
  renderPageTools();
  $("tools-target").textContent = state.tab ? `These work on the open tab: ${state.tab.host}` : "Open a website to use the page tools.";
  for (const el of document.querySelectorAll("[data-needs-tab]")) {
    // A button that is mid-action re-enables itself.
    if (el.getAttribute("aria-busy") !== "true") el.disabled = !state.tab;
  }
  if (what !== "live") renderCookies();
  openSection();
}

async function check(input) {
  const host = extractHostname(input);
  if (!host) {
    const isLocal = extractLocalDevHost(input.includes("://") ? input : `http://${input}`);
    setHint(
      isLocal && /[.:]|^localhost/.test(input.trim())
        ? "That is a local address. Open it in a tab and click the extension icon there."
        : "Type a website domain, for example mybakery.com.",
    );
    $("domain-input").focus();
    return;
  }
  // Checking the same site again should not come back from the browser's cache.
  await inspectHost(host, { fresh: host === state.domain, onChange });
}

async function useActiveTab() {
  const hint = await inspectActiveTab({ onChange });
  // Nothing to say means the check ran, and by now the hint may belong to a newer one.
  if (hint) setHint(hint);
}

async function setupSidePanel() {
  if (!isSidePanel) {
    const button = $("open-sidepanel-btn");
    const [tab] = await extApi.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    show(button, Boolean(extApi.sidePanel?.open || extApi.sidebarAction?.open));
    // Nothing may be awaited before open(), or the browser no longer counts it as a click.
    onAction(button, async () => {
      await (extApi.sidePanel?.open ? extApi.sidePanel.open({ windowId: tab.windowId }) : extApi.sidebarAction.open());
      window.close();
    });
    return;
  }

  document.body.classList.add("is-sidepanel");
  // Always offered: the panel is not told when someone clicks the icon to give access to a tab.
  show($("tab-changed"), true);
  show($("follow-label"), true);
  const follow = $("follow-checkbox");
  const hasTabs = () => extApi.permissions.contains({ permissions: ["tabs"] }).catch(() => false);
  let following = settings.ui.followTabs && (await hasTabs());
  follow.checked = following;
  follow.addEventListener("change", async () => {
    const wanted = follow.checked;
    const granted = wanted
      ? await extApi.permissions.request({ permissions: ["tabs"] }).catch(() => false)
      : !(await extApi.permissions.remove({ permissions: ["tabs"] }).catch(() => true));
    following = wanted && granted;
    follow.checked = following;
    await saveUi({ followTabs: following });
    if (following) {
      notify("Each public site you switch to will be checked.");
      useActiveTab();
    } else if (wanted) notify("The browser needs your OK to follow tabs.", "bad");
  });

  $("use-tab-btn").addEventListener("click", () => useActiveTab());
  const { id: windowId } = await extApi.windows.getCurrent();
  const onTabChange = () => {
    if (following) useActiveTab();
    else $("tab-changed-text").textContent = "You switched tabs.";
  };
  extApi.tabs.onActivated.addListener((info) => {
    if (info.windowId === windowId && info.tabId !== state.tab?.id) onTabChange();
  });
  extApi.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (!tab.active || tab.windowId !== windowId || change.status !== "complete") return;
    // Without the tabs permission the address is hidden, so any finished load counts as a change.
    if (!tab.url || tab.url !== state.tab?.url) onTabChange();
  });
}

function setupHistory() {
  renderHistory();
  onAction($("history-csv-btn"), () => {
    download(new Blob([formatHistoryCsv(settings.history)], { type: "text/csv;charset=utf-8" }), "changemyhost-inspections.csv");
    return "Saved to your downloads.";
  });
  onConfirmedAction(
    $("history-clear-btn"),
    () => "This deletes the list of recent checks.",
    async () => {
      await updateSetting("history", () => []);
      renderHistory();
      return "History cleared.";
    },
  );
}

async function setupTips() {
  const setHidden = async (hidden) => {
    await updateSetting("hideTips", () => hidden);
    renderStandard();
  };
  $("hide-tips-btn").addEventListener("click", () => setHidden(true));
  $("show-tips-btn").addEventListener("click", () => setHidden(false));
}

/** Applied at once, because the screen already shows the new tab. */
function saveUi(change) {
  Object.assign(settings.ui, change);
  const { mode, section } = settings.ui;
  return updateSetting("ui", (ui) => ({ ...ui, mode, section, ...change }));
}

async function start() {
  Object.assign(settings, await loadSettings());
  onSettingChange((name, value) => {
    // Which tab is open is each view's own business.
    if (name === "ui") {
      settings.ui.followTabs = value.followTabs;
      return;
    }
    settings[name] = value;
    if (name === "history") renderHistory();
    if (name === "snapshots") renderDiff();
  });
  $("version").textContent = `v${extApi.runtime.getManifest().version}`;

  const selectMode = setupTabs($("mode-tabs"), (mode) => {
    if (mode !== settings.ui.mode) saveUi({ mode });
    openSection();
  });
  const selectSection = setupTabs($("section-tabs"), (section) => {
    if (section !== settings.ui.section) saveUi({ section });
    openSection();
  });
  selectSection(settings.ui.section);
  selectMode(settings.ui.mode);
  $("page-details-btn").addEventListener("click", () => {
    selectSection("seo");
    selectMode("advanced");
    $("tab-advanced").focus();
  });

  $("lookup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    check($("domain-input").value);
  });
  onAction($("retry-btn"), () => inspectHost(state.domain, { fresh: true, onChange }));

  setupCookies();
  setupDns();
  setupHistory();
  setupTips();
  // Neither is needed to show results, so the first check does not wait for them.
  const ready = Promise.all([setupTools(), setupSidePanel()]);
  await useActiveTab();
  await ready;
}

start().catch((err) => {
  console.error(err);
  setHint("The extension could not start. Close it and open it again.");
});
