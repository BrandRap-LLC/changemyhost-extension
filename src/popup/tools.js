// Every button in the Advanced view that acts on the open page, on other tabs, or on saved data.
import { callPage, extApi, runOnForms } from "../lib/browser.js";
import { generateQaFormProfile } from "../lib/forms.js";
import { formatCurlCommand } from "../lib/health.js";
import { buildBulkAuditUrl, extractHostname, shareReportUrl, stripWww } from "../lib/hosts.js";
import { buildMigrationSnapshot, formatMarkdownReport, formatMigrationProofMarkdown, formatPlainTextReport } from "../lib/report.js";
import { formatBrokenLinksExport, parseSitemapXml } from "../lib/seo.js";
import { copyScreenshot, saveFullPage, saveScreenshot } from "./capture.js";
import { renderCookies } from "./cookies.js";
import { $, badge, copyText, download, fileSlug, h, listRow, notify, onAction, onConfirmedAction, show, UserError } from "./dom.js";
import { isSidePanel, requireTab, settings, state, updateSetting, zone } from "./state.js";
import { currentDiff, renderDiff } from "./view-standard.js";

function requireReport() {
  if (!state.report) throw new UserError("Check a site first.");
  return state.report;
}

// ---- Forms ----

function formsResult(verb, { count, foreignFrames }) {
  if (count > 0) return `${verb} ${count} field${count === 1 ? "" : "s"}.`;
  if (foreignFrames > 0) {
    return { text: "The form is embedded from another site, so the browser does not let extensions reach it.", tone: "warn" };
  }
  return { text: verb === "Filled" ? "No fields to fill on this page." : "Nothing to clear.", tone: "warn" };
}

async function fillForms() {
  const tab = await requireTab();
  const { qaPrefs } = settings;
  const profile = generateQaFormProfile(tab.host, qaPrefs.emailPattern, new Date(), { randomize: qaPrefs.randomizePersona });
  const result = await runOnForms(tab.id, "fillForms", profile, {
    checkConsent: qaPrefs.autoCheckConsent,
    fillPasswords: qaPrefs.fillPasswords,
  });
  if (result.count > 0) {
    await updateSetting("lastQaEmail", () => profile.email);
    show($("copy-qa-email-btn"), true);
  }
  return formsResult("Filled", result);
}

async function clearForms() {
  return formsResult("Cleared", await runOnForms((await requireTab()).id, "clearForms"));
}

async function setupForms() {
  onAction($("fill-forms-btn"), fillForms);
  onAction($("clear-forms-btn"), clearForms);
  show($("copy-qa-email-btn"), Boolean(settings.lastQaEmail));
  onAction($("copy-qa-email-btn"), async () => {
    await copyText(settings.lastQaEmail);
    return `Copied ${settings.lastQaEmail}`;
  });

  const { emailPattern, autoCheckConsent, randomizePersona, fillPasswords } = settings.qaPrefs;
  $("qa-email-input").value = emailPattern;
  $("qa-consent-checkbox").checked = autoCheckConsent;
  $("qa-randomize-checkbox").checked = randomizePersona;
  $("qa-password-checkbox").checked = fillPasswords;
  $("qa-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pattern = $("qa-email-input").value.trim();
    if (pattern && !/^[^\s@]+@[^\s@]+$/.test(pattern)) {
      $("qa-email-input").focus();
      notify("That does not look like an email address.", "bad");
      return;
    }
    const prefs = {
      emailPattern: pattern,
      autoCheckConsent: $("qa-consent-checkbox").checked,
      randomizePersona: $("qa-randomize-checkbox").checked,
      fillPasswords: $("qa-password-checkbox").checked,
    };
    await updateSetting("qaPrefs", () => prefs);
    $("qa-settings").open = false;
    notify("Form settings saved.");
  });

  const commands = (await extApi.commands?.getAll?.().catch(() => [])) ?? [];
  const fill = commands.find((c) => c.name === "fill-forms")?.shortcut;
  const clear = commands.find((c) => c.name === "clear-forms")?.shortcut;
  if (fill && clear) $("shortcut-hint").textContent = `Shortcuts: ${fill} fills, ${clear} clears.`;
}

// ---- Site data ----

const isFirefox = () => Boolean(extApi.runtime.getBrowserInfo);

/** Clears cookies and storage through the browser. Returns false where that is not supported. */
async function clearBrowserData({ url }) {
  if (!extApi.browsingData?.remove) return false;
  const { origin, hostname } = new URL(url);
  const types = { cookies: true, localStorage: true, indexedDB: true, serviceWorkers: true };
  try {
    if (isFirefox()) {
      // Firefox works by host name and cannot clear its cache for one site. The reload skips it.
      const bare = stripWww(hostname);
      await extApi.browsingData.remove({ hostnames: [...new Set([hostname, bare, `www.${bare}`])] }, types);
    } else {
      await extApi.browsingData.remove({ origins: [origin] }, { ...types, cache: true, cacheStorage: true });
    }
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}

async function clearSiteData() {
  const tab = await requireTab();
  const page = await callPage(tab.id, "tools", "clearPageStorage").catch(() => false);
  const browser = await clearBrowserData(tab);
  if (!page && !browser) throw new Error("Nothing could be cleared");
  await extApi.tabs.reload(tab.id, { bypassCache: true });
  await renderCookies();
  return browser
    ? `Cleared data for ${tab.host} and reloaded.`
    : { text: "Cleared page storage only. This browser did not allow clearing cookies.", tone: "warn" };
}

// ---- Scan open tabs ----

async function scanTabs() {
  // Asked for first, while the click still counts as permission to ask.
  if (!(await extApi.permissions.request({ permissions: ["tabs"] }))) {
    throw new UserError("The browser needs your OK to read tab addresses.");
  }
  try {
    const tabs = await extApi.tabs.query({ currentWindow: true });
    const { domains, truncated } = buildBulkAuditUrl(tabs.map((t) => t.url));
    if (!domains.length) throw new UserError("No public websites are open in this window.");
    $("scan-tabs-list").replaceChildren(
      ...domains.map((domain) =>
        h("li", {}, h("label", { class: "check" }, h("input", { type: "checkbox", checked: true, value: domain }), ` ${domain}`)),
      ),
    );
    show($("scan-tabs-form"), true);
    $("scan-tabs-form").scrollIntoView({ block: "nearest" });
    return truncated ? { text: `Showing the first ${domains.length} sites.`, tone: "warn" } : "";
  } finally {
    if (!settings.ui.followTabs) await extApi.permissions.remove({ permissions: ["tabs"] }).catch(() => {});
  }
}

function setupScanTabs() {
  onAction($("scan-tabs-btn"), scanTabs);
  $("scan-tabs-cancel").addEventListener("click", () => {
    show($("scan-tabs-form"), false);
    $("scan-tabs-btn").focus();
  });
  $("scan-tabs-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const picked = [...$("scan-tabs-list").querySelectorAll("input:checked")].map((box) => box.value);
    const { url } = buildBulkAuditUrl(picked);
    if (!url) {
      notify("Tick at least one site.", "bad");
      return;
    }
    extApi.tabs.create({ url });
    show($("scan-tabs-form"), false);
  });
}

// ---- Before and after ----

function setupSnapshots() {
  onConfirmedAction(
    $("pin-btn"),
    () => (settings.snapshots[zone()] ? "This replaces the Before you already saved." : ""),
    async () => {
      const report = requireReport();
      if (report.isLocal) throw new UserError("Before and after works on public sites only.");
      const domain = zone();
      await updateSetting("snapshots", (all) => ({ ...all, [domain]: buildMigrationSnapshot(report) }));
      renderDiff();
      return "Saved. After the move, check this site again to compare.";
    },
  );
  onAction($("copy-proof-btn"), async () => {
    const { before, after, diff } = currentDiff();
    await copyText(formatMigrationProofMarkdown(before, after, diff));
    return "Copied the before and after summary.";
  });
  onConfirmedAction(
    $("clear-pin-btn"),
    () => `This deletes the saved Before for ${zone()}.`,
    async () => {
      const domain = zone();
      await updateSetting("snapshots", (all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== domain)));
      renderDiff();
      return "Deleted.";
    },
  );
}

// ---- Overlays and inspector ----

const overlayButtons = () => [...$("overlay-buttons").querySelectorAll("button")];

const OVERLAY_NAMES = {
  headings: ["heading", "headings"],
  "missing-alt": ["image without alt text", "images without alt text"],
  nofollow: ["nofollow link", "nofollow links"],
  overflow: ["element that is too wide", "elements that are too wide"],
};

/** Matches the buttons to what is already showing on the page, since overlays outlive the popup. */
export function renderPageTools() {
  const active = state.pageTools?.overlays ?? [];
  for (const btn of overlayButtons()) btn.setAttribute("aria-pressed", String(active.includes(btn.dataset.overlay)));
  $("inspect-btn").setAttribute("aria-pressed", String(Boolean(state.pageTools?.inspector)));
}

function setupPageMarks() {
  for (const btn of overlayButtons()) {
    onAction(btn, async () => {
      const tab = await requireTab();
      const mode = btn.dataset.overlay;
      const { active, count } = await callPage(tab.id, "tools", "toggleOverlay", mode);
      state.pageTools = { ...state.pageTools, overlays: active };
      renderPageTools();
      if (!active.includes(mode)) return "Marks removed.";
      const [one, many] = OVERLAY_NAMES[mode];
      return count ? `Marked ${count} ${count === 1 ? one : many} on the page.` : `No ${many} on this page.`;
    });
  }
  onAction($("inspect-btn"), async () => {
    const tab = await requireTab();
    const inspector = await callPage(tab.id, "tools", "toggleInspector");
    state.pageTools = { ...state.pageTools, inspector };
    renderPageTools();
    // The popup would cover the page, and it closes on the first click there anyway.
    if (inspector && !isSidePanel) window.close();
    return inspector ? "Point at the page. Click copies styles, Esc stops." : "Inspector stopped.";
  });
  $("overflow-list").addEventListener("click", async (e) => {
    const name = e.target.closest("[data-overflowing]")?.dataset.overflowing;
    if (!name) return;
    try {
      const found = await callPage((await requireTab()).id, "tools", "showOverflowing", name);
      notify(found ? "Highlighted on the page." : "That element is no longer too wide.", found ? "ok" : "warn");
    } catch (err) {
      notify(err instanceof UserError ? err.message : "That element could not be shown.", "bad");
    }
  });
}

// ---- Link checker and sitemap ----

let links = [];

function renderLinks(filter) {
  for (const btn of $("links-tools").querySelectorAll("[data-filter]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.filter === filter));
  }
  const shown = links.filter((item) => filter === "all" || item.kind === filter);
  const tone = { broken: "risk", redirect: "warn", unverified: "none" };
  $("links-list").replaceChildren(
    ...(shown.length
      ? shown.map((item) =>
          listRow(h("button", { type: "button", class: "link-btn mono", text: item.url, title: item.text }), badge(String(item.status), tone[item.kind])),
        )
      : [h("li", { class: "muted", text: "None." })]),
  );
}

/** Forgets link and sitemap results that belong to the page shown before. */
export function resetLinks() {
  links = [];
  $("sitemap-result").textContent = "";
  show($("links-tools"), false);
  $("links-result").textContent =
    "Tests up to 50 links on this page. Links that could change something, such as log out or delete, are skipped.";
}

function setupLinks() {
  onAction($("check-links-btn"), async () => {
    const tab = await requireTab();
    const page = state.live;
    $("links-result").textContent = "Checking links. This can take a minute…";
    show($("links-tools"), false);
    let out;
    try {
      out = await callPage(tab.id, "tools", "checkLinks");
    } catch (err) {
      resetLinks();
      throw err;
    }
    if (page !== state.live) return "";
    links = out.issues;
    const count = (kind) => links.filter((item) => item.kind === kind).length;
    $("links-result").textContent = [
      `Checked ${out.checked} links: ${count("broken")} broken, ${count("redirect")} redirect${count("redirect") === 1 ? "" : "s"}`,
      count("unverified") && `${count("unverified")} could not be confirmed`,
      out.unsafe && `${out.unsafe} skipped as unsafe to test`,
      out.external && `${out.external} to other sites not checked`,
      out.overLimit && `${out.overLimit} over the limit of 50`,
    ]
      .filter(Boolean)
      .join(", ")
      .concat(".");
    show($("links-tools"), links.length > 0);
    renderLinks("all");
    return count("broken") ? { text: `Found ${count("broken")} broken.`, tone: "warn" } : "No broken links found.";
  });
  $("links-tools").addEventListener("click", async (e) => {
    const filter = e.target.closest("[data-filter]")?.dataset.filter;
    if (filter) renderLinks(filter);
    const item = e.target.closest(".link-btn");
    if (!item) return;
    try {
      const found = await callPage((await requireTab()).id, "tools", "showLink", item.textContent);
      if (!found) notify("That link is no longer on the page.", "warn");
    } catch (err) {
      notify(err instanceof UserError ? err.message : "That link could not be shown.", "bad");
    }
  });
  onAction($("links-copy-btn"), async () => {
    await copyText(formatBrokenLinksExport(links, state.domain, "md"));
    return "Copied.";
  });
  onAction($("links-csv-btn"), () => {
    const csv = formatBrokenLinksExport(links, state.domain, "csv");
    download(new Blob([csv], { type: "text/csv;charset=utf-8" }), `cmh-${fileSlug(state.domain)}-links.csv`);
    return "Saved to your downloads.";
  });
  onAction($("links-clear-btn"), async () => {
    await callPage((await requireTab()).id, "tools", "clearLinkMarks");
    resetLinks();
    return "Marks removed.";
  });

  onAction($("sitemap-btn"), async () => {
    const tab = await requireTab();
    const page = state.live;
    const found = await callPage(tab.id, "tools", "fetchSitemap", state.live?.sitemapHint ?? "");
    if (page !== state.live) return "";
    const result = $("sitemap-result");
    if (!found) {
      result.textContent = "No sitemap found at the usual addresses.";
      return "";
    }
    const { kind, count, containsCurrentUrl } = parseSitemapXml(found.text, tab.url);
    const total = `${found.truncated ? "at least " : ""}${count.toLocaleString("en-US")}`;
    result.textContent =
      kind === "index"
        ? `${found.url} lists ${total} smaller sitemap${count === 1 ? "" : "s"}.`
        : `${found.url} lists ${total} page${count === 1 ? "" : "s"}. ${
            containsCurrentUrl ? "This page is in it." : found.truncated ? "This page is not in the part that was read." : "This page is not in it."
          }`;
    return "";
  });
}

// ---- Window sizes ----

const PRESETS = [
  ["Phone", 390, 844],
  ["Tablet", 768, 1024],
  ["Laptop", 1280, 800],
  ["Desktop", 1440, 900],
];

async function openSized(...windows) {
  const { url } = await requireTab();
  // Firefox for Android has no separate windows.
  if (!extApi.windows?.create) throw new UserError("This browser cannot open sized windows.");
  // All at once, because the first window takes focus and that closes the popup.
  await Promise.all(windows.map((size) => extApi.windows.create({ url, type: "popup", ...size })));
}

function setupSizes() {
  let landscape = false;
  const buttons = PRESETS.map(([name, w, h2]) => {
    const btn = h("button", { type: "button", class: "btn", "data-needs-tab": true });
    const size = () => (landscape ? { width: h2, height: w } : { width: w, height: h2 });
    onAction(btn, () => openSized(size()));
    return { btn, label: () => (btn.textContent = `${name} ${size().width}×${size().height}`) };
  });
  $("presets").replaceChildren(...buttons.map(({ btn }) => btn));
  const relabel = () => buttons.forEach(({ label }) => label());
  relabel();
  $("rotate-btn").addEventListener("click", () => {
    landscape = !landscape;
    $("rotate-btn").setAttribute("aria-pressed", String(landscape));
    relabel();
  });
  onAction($("compare-sizes-btn"), () =>
    openSized({ width: 390, height: 844, left: 24 }, { width: 1440, height: 900, left: 430 }),
  );
  $("custom-size-form").addEventListener("submit", (e) => {
    e.preventDefault();
    openSized({ width: Number($("custom-width").value), height: Number($("custom-height").value) }).catch((err) =>
      notify(err instanceof UserError ? err.message : "That window could not be opened.", "bad"),
    );
  });
}

// ---- Setup ----

export async function setupTools() {
  onAction($("screenshot-btn"), copyScreenshot);
  onAction($("screenshot-save-btn"), saveScreenshot);
  onAction($("screenshot-full-btn"), saveFullPage);
  onAction($("copy-report-btn"), async () => {
    await copyText(formatPlainTextReport(requireReport(), state.live));
    return "Report copied.";
  });
  onAction($("copy-md-btn"), async () => {
    await copyText(formatMarkdownReport(requireReport(), state.live));
    return "Report copied as Markdown.";
  });
  onAction($("share-btn"), async () => {
    await copyText(shareReportUrl(extractHostname(state.domain)));
    return "Link copied.";
  });
  onAction($("copy-curl-btn"), async () => {
    await copyText(formatCurlCommand((await requireTab()).url));
    return "Command copied.";
  });
  onAction($("copy-datalayer-btn"), async () => {
    await copyText(JSON.stringify(state.live?.tracking.dataLayerPreview ?? [], null, 2));
    return "dataLayer copied.";
  });
  onConfirmedAction(
    $("clear-site-btn"),
    () => `This deletes saved data for ${state.tab?.host ?? "this site"} and cookies for its whole domain, including subdomains. It signs you out.`,
    clearSiteData,
  );
  setupScanTabs();
  setupSnapshots();
  setupPageMarks();
  setupLinks();
  setupSizes();
  await setupForms();
}
