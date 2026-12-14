// Loads the built extension in a real Chromium and uses it the way a person would: click the toolbar
// icon, look at the popup, press its buttons, and check what happened to the page.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../../scripts/build.mjs";
import { Browser, findChromium } from "./cdp.mjs";
import { OTHER, SITE, startServer, ZONE } from "./fixtures.mjs";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const SHOTS = process.env.SCREENSHOT_DIR;
const skip = findChromium() ? false : "No Chromium found. Set CHROMIUM_PATH.";

let server;
let browser;
let id;
let page;
let downloads;
let cookieBuild;

before(async () => {
  if (skip) return;
  build();
  server = await startServer();
  browser = await Browser.launch({ args: server.browserArgs });
  downloads = mkdtempSync(join(tmpdir(), "cmh-downloads-"));
  await browser.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  id = await install(join(ROOT, "dist/chrome"));
});

after(async () => {
  await browser?.close();
  server?.close();
  for (const dir of [downloads, cookieBuild]) if (dir) rmSync(dir, { recursive: true, force: true });
});

/** Closes every popup and tab except the blank one that keeps the window open. */
async function closeAll() {
  const open = async () => (await browser.targets()).filter((t) => t.type === "page" && t.url !== "about:blank");
  for (const t of await open()) await browser.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {});
  for (let i = 0; (await open()).length; i += 1) {
    if (i > 250) throw new Error(`Could not close ${(await open()).map((t) => t.url)}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

beforeEach(async () => {
  if (skip) return;
  await closeAll();
  const blank = await browser.newPage(`chrome-extension://${id}/manifest.json`);
  await blank.eval("chrome.storage.local.clear()");
  await closeAll();
  server.reset();
});

/** Loads an unpacked build and waits for the welcome tab it opens, so that tab cannot take the front later. */
async function install(path) {
  const { id: newId } = await browser.send("Extensions.loadUnpacked", { path });
  for (let i = 0; i < 100; i += 1) {
    const welcome = (await browser.targets()).find((t) => t.type === "page" && t.url.includes("/extension/welcome/"));
    if (welcome) {
      await browser.send("Target.closeTarget", { targetId: welcome.targetId });
      return newId;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("The welcome tab did not open");
}

async function openSite(url = `https://${SITE}/`) {
  await closeAll();
  page = await browser.newPage(url);
  await browser.send("Target.activateTarget", { targetId: page.targetId });
  return page;
}

/** Clicks the toolbar icon on the tab showing `url` and returns the popup. */
async function clickIcon(url = `https://${SITE}/`, extensionId = id) {
  const tab = (await browser.targets()).find((t) => t.type === "tab" && t.url.startsWith(url));
  await browser.send("Extensions.triggerAction", { id: extensionId, targetId: tab.targetId });
  for (let i = 0; i < 100; i += 1) {
    const target = (await browser.targets()).find((t) => t.url === `chrome-extension://${extensionId}/popup.html`);
    if (target) {
      const popup = await browser.attach(target.targetId);
      await popup.send("Runtime.enable");
      return popup;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("The popup did not open");
}

const visible = (elementId) => `!!document.getElementById("${elementId}")?.checkVisibility()`;
const text = (popup, elementId) => popup.eval(`document.getElementById("${elementId}").innerText`);
const click = (popup, elementId) => popup.eval(`document.getElementById("${elementId}").click()`, { userGesture: true });
async function notice(popup, pattern) {
  const read = `document.getElementById("notice").textContent`;
  try {
    return await popup.waitFor(`${pattern}.test(${read}) && ${read}`, 15_000);
  } catch {
    throw new Error(`Expected a message like ${pattern}, got "${await popup.eval(read)}" ${popup.errors}`);
  }
}
const ready = (popup) => popup.waitFor(`${visible("report-body")} && document.querySelectorAll("#page-basics li").length > 0`);
const storage = (popup) => popup.eval("chrome.storage.local.get()");

async function shot(popup, name) {
  if (!SHOTS) return;
  const { data } = await popup.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, "base64"));
}

async function downloaded(pattern) {
  for (let i = 0; i < 200; i += 1) {
    const name = readdirSync(downloads).find((file) => pattern.test(file) && !file.endsWith(".crdownload"));
    if (name) return readFileSync(join(downloads, name));
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`No download matched ${pattern}`);
}

test("the popup opens, shows the report, and sends only the domain", { skip }, async () => {
  await openSite(`https://${SITE}/?utm_source=private-token`);
  const popup = await clickIcon();
  await ready(popup);
  assert.equal(await text(popup, "report-domain"), SITE);
  assert.match(await text(popup, "grade-pill"), /Grade [A-F] · \d+\/100/);
  assert.match(await text(popup, "report-rows"), /GoDaddy/);
  assert.match(await text(popup, "page-basics"), /Can be indexed/);
  assert.match(await text(popup, "page-basics"), /too wide/);
  assert.match(await text(popup, "version"), /^v\d+\.\d+\.\d+$/);
  const calls = server.seen.filter((r) => r.host === "changemyhost.com" && r.path.startsWith("/api"));
  assert.deepEqual(calls.map((r) => [r.path, r.cookie]), [[`/api/lookup?site=${SITE}`, ""]]);
  assert.deepEqual(popup.errors, []);
  await shot(popup, "standard");
});

test("nothing runs on a page before the icon is clicked", { skip }, async () => {
  await openSite();
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(server.seen.some((r) => r.host === "changemyhost.com"), false);
  assert.equal(server.seen.some((r) => r.path === "/robots.txt"), false);
});

test("Standard and Advanced switch by mouse and keyboard, and the choice is remembered", { skip }, async () => {
  await openSite();
  let popup = await clickIcon();
  await ready(popup);
  assert.equal(await popup.eval(visible("view-standard")), true);
  assert.equal(await popup.eval(visible("view-advanced")), false);
  await popup.eval(`document.getElementById("tab-standard").focus()`);
  const press = async (key) => {
    for (const type of ["keyDown", "keyUp"]) await popup.send("Input.dispatchKeyEvent", { type, key, code: key });
  };
  await press("ArrowRight");
  assert.equal(await popup.eval("document.activeElement.id"), "tab-advanced");
  assert.equal(await popup.eval(visible("view-advanced")), true);
  assert.equal(await popup.eval(visible("view-standard")), false);
  for (const section of ["tools", "mobile", "stack", "seo", "security", "dns"]) {
    await click(popup, `tab-${section}`);
    assert.equal(await popup.eval(visible(`panel-${section}`)), true, section);
    assert.equal(await popup.eval(`document.querySelectorAll("#view-advanced > [role=tabpanel]:not(.hidden)").length`), 1);
    assert.equal(await popup.eval("document.documentElement.scrollWidth <= innerWidth"), true, `${section} fits`);
    if (section === "dns") await popup.waitFor(`/All the same/.test(document.getElementById("dns-summary").textContent)`);
    await new Promise((r) => setTimeout(r, 150));
    await shot(popup, `advanced-${section}`);
  }
  await popup.eval(`document.querySelector('#dns-types [data-type="MX"]').click()`);
  await popup.waitFor(`/All the same/.test(document.getElementById("dns-summary").textContent)`);
  assert.ok(server.seen.some((r) => r.path === `/api/dns-propagation?site=${ZONE}&type=MX`), "mail records belong to the registered domain");
  await click(popup, "tab-stack");
  assert.deepEqual((await storage(popup)).cmh_ui, { mode: "advanced", section: "stack", followTabs: false });
  assert.deepEqual(popup.errors, []);

  await openSite();
  popup = await clickIcon();
  await popup.waitFor(visible("panel-stack"));
});

test("the Advanced sections show what is on the page", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  const read = (elementId) => popup.eval(`document.getElementById("${elementId}").textContent`);
  const stack = await read("stack-chips");
  assert.match(stack, /PostHog/);
  assert.doesNotMatch(stack, /Segment/, "a form with id=analytics is not a library");
  assert.match(await read("datalayer-events"), /page_view/);
  assert.match(await read("consent-chips"), /ad_storage: denied/);
  assert.match(await read("index-badge"), /Can be indexed/);
  assert.match(await read("guardrails"), /Listed in robots\.txt/);
  assert.match(await read("outline"), /Fixture shop/);
  assert.match(await read("schema-chips"), /Organization/);
  assert.match(await read("headers-list"), /x-cache/i);
  assert.match(await read("security-chips"), /✓ HSTS/);
  assert.match(await read("exposures"), /Risk/);
  assert.match(await read("vitals-grid"), /LCP\d+ ms/, "LCP is measured");
  assert.match(await read("overflow-list"), /div\.wide/);
});

test("forms are filled with valid values, sensitive fields are left alone, and Clear undoes it", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  await page.eval(`window.clicks = 0; agree.addEventListener("click", () => window.clicks++)`);
  const values = () => page.eval(`Object.fromEntries([...document.forms[0].elements].map((e) => [e.name + (e.type === "radio" ? e.value : ""), e.type === "checkbox" || e.type === "radio" ? e.checked : e.value]))`);
  await click(popup, "fill-forms-btn");
  await notice(popup, /Filled \d+ fields/);
  const v = await values();
  assert.match(v.name, /^\w+ \w+$/);
  assert.match(v.email_address, /@/);
  assert.match(v.time, /^\d\d:\d\d$/);
  assert.equal(v.state.length, 2);
  assert.equal(v.qty, "10");
  assert.equal(v.country, "US");
  assert.equal(v.plana, true);
  assert.equal(v.agree, true);
  assert.equal(await page.eval("window.clicks"), 1, "frameworks only notice a real click");
  assert.equal(await page.eval("document.forms[0].checkValidity()"), true);
  for (const name of ["card_number", "pw", "honeypot"]) assert.equal(v[name], "", name);
  assert.equal(v.c, "#123456");
  assert.equal(await popup.eval(visible("copy-qa-email-btn")) || (await storage(popup)).cmh_last_qa_email === v.email_address, true);

  await click(popup, "clear-forms-btn");
  await notice(popup, /Cleared \d+ fields/);
  const cleared = await values();
  for (const name of ["name", "email_address", "message", "country", "date"]) assert.equal(cleared[name], "", name);
  assert.equal(cleared.agree, false);
  assert.equal(cleared.plana, false);
});

test("overlays mark the page, survive closing the popup, and leave no trace when turned off", { skip }, async () => {
  await openSite();
  const original = await page.eval("document.body.innerHTML");
  let popup = await clickIcon();
  await ready(popup);
  const overlay = (p, mode) => p.eval(`document.querySelector('[data-overlay="${mode}"]').click()`);
  const pressed = (p, mode) => p.eval(`document.querySelector('[data-overlay="${mode}"]').getAttribute("aria-pressed")`);
  await overlay(popup, "headings");
  await notice(popup, /Marked 2 headings/);
  await overlay(popup, "missing-alt");
  await notice(popup, /Marked 1 image without/);
  await overlay(popup, "overflow");
  await notice(popup, /too wide on the page/);
  assert.match(await page.eval(`getComputedStyle(document.querySelector("h1"), "::before").content`), /H1/);
  assert.equal(await page.eval(`document.querySelector("h1").textContent`), "Fixture shop", "the page's text is untouched");

  await browser.send("Target.closeTarget", { targetId: popup.targetId }).catch(() => {});
  popup = await clickIcon();
  await ready(popup);
  await popup.waitFor(`document.querySelector('[data-overlay="headings"]').getAttribute("aria-pressed") === "true"`);
  assert.equal(await pressed(popup, "nofollow"), "false");
  for (const mode of ["headings", "missing-alt", "overflow"]) {
    await overlay(popup, mode);
    await popup.waitFor(`document.querySelector('[data-overlay="${mode}"]').getAttribute("aria-pressed") === "false"`);
  }
  assert.equal(await page.eval("document.body.innerHTML"), original);
});

test("the link checker finds broken links without touching logout or cart links or sending cookies", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  server.seen.length = 0;
  await click(popup, "check-links-btn");
  await popup.waitFor(`/^Checked/.test(document.getElementById("links-result").textContent)`, 20_000);
  assert.equal(
    await popup.eval(`document.getElementById("links-result").textContent`),
    "Checked 4 links: 1 broken, 1 redirect, 1 could not be confirmed, 2 skipped as unsafe to test, 1 to other sites not checked.",
  );
  const asked = server.seen.filter((r) => r.host === SITE);
  assert.equal(asked.some((r) => /logout|add-to-cart/.test(r.path)), false);
  assert.equal(asked.every((r) => r.cookie === ""), true);
  assert.equal(await page.eval(`document.querySelector('a[href="/missing"]').dataset.cmhLink`), "404");
  await click(popup, "links-csv-btn");
  assert.match((await downloaded(/links\.csv$/)).toString(), /404,\/missing,Missing/);
  await click(popup, "links-clear-btn");
  await notice(popup, /Marks removed/);
  assert.equal(await page.eval(`document.querySelectorAll("[data-cmh-link],[data-cmh-link-url]").length`), 0);

  await click(popup, "sitemap-btn");
  await popup.waitFor(`/lists 2 pages\\. This page is in it/.test(document.getElementById("sitemap-result").textContent)`);
});

test("full-page capture saves the whole page and puts it back as it was", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  await page.eval("scrollTo({ top: 300, behavior: 'instant' })");
  const { height, width, dpr } = await page.eval("({ height: document.documentElement.scrollHeight, width: innerWidth, dpr: devicePixelRatio })");
  await click(popup, "screenshot-full-btn");
  await notice(popup, /Full page saved/);
  const file = await downloaded(/-full\.png$/);
  assert.equal(file.readUInt32BE(16), width * dpr);
  assert.ok(Math.abs(file.readUInt32BE(20) - height * dpr) <= 2, `${file.readUInt32BE(20)} vs ${height * dpr}`);
  if (SHOTS) writeFileSync(join(SHOTS, "full-page.png"), file);
  assert.equal(await page.eval("scrollY"), 300);
  assert.equal(await page.eval(`document.querySelectorAll("[data-cmh-capture-hidden], [id^=__cmh_style_]").length`), 0);
});

test("closing the popup during a full-page capture still restores the page", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  await click(popup, "screenshot-full-btn");
  await page.waitFor(`document.querySelector(".bar").hasAttribute("data-cmh-capture-hidden")`);
  await browser.send("Target.closeTarget", { targetId: popup.targetId }).catch(() => {});
  await page.waitFor(`scrollY === 0 && getComputedStyle(document.querySelector(".bar")).visibility === "visible"`);
});

test("the style inspector starts, reads an element, and stops cleanly", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  await popup.eval("window.close = () => {}");
  await click(popup, "inspect-btn");
  await page.waitFor(`/Point at anything/.test(document.documentElement.lastElementChild.previousElementSibling?.textContent + document.documentElement.textContent)`);
  await page.eval(`document.querySelector("h1").dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 50, clientY: 50 }))`);
  await page.waitFor(`document.querySelector("h1").hasAttribute("data-cmh-hover") && /h1 \\(.*px\\)/.test(document.documentElement.textContent)`);
  await page.eval(`dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`);
  assert.equal(await page.eval(`document.querySelectorAll("[data-cmh-hover], [id^=__cmh_style_]").length`), 0);
});

test("clearing site data asks first, then really clears it", { skip }, async () => {
  await openSite();
  await page.eval(`localStorage.setItem("cart", "1")`);
  const popup = await clickIcon();
  await ready(popup);
  await click(popup, "clear-site-btn");
  await notice(popup, new RegExp(`saved data for ${SITE} and cookies`));
  assert.equal(await page.eval(`localStorage.getItem("cart")`), "1", "one click must not delete anything");
  server.seen.length = 0;
  await popup.waitFor(`!document.getElementById("clear-site-btn").disabled`);
  await click(popup, "clear-site-btn");
  await page.waitFor(`document.readyState === "complete" && localStorage.getItem("cart") === null`);
  for (let i = 0; i < 60 && !server.seen.some((r) => r.path === "/"); i += 1) await new Promise((r) => setTimeout(r, 50));
  assert.equal(server.seen.find((r) => r.path === "/").cookie, "", "cookies are gone before the reload");
});

test("Before and After: save, compare, confirm before replacing", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  assert.equal(await popup.eval(`document.getElementById("diff-card").classList.contains("hidden")`), true);
  await click(popup, "pin-btn");
  await notice(popup, /^Saved/);
  const first = (await storage(popup)).cmh_migration_snapshots[ZONE].savedAt;
  assert.match(await popup.eval(`document.getElementById("diff-verdict").textContent`), /No change yet/);
  await click(popup, "pin-btn");
  await notice(popup, /replaces the Before/);
  assert.equal((await storage(popup)).cmh_migration_snapshots[ZONE].savedAt, first);
  await popup.waitFor(`!document.getElementById("pin-btn").disabled`);
  await click(popup, "pin-btn");
  await notice(popup, /^Saved/);
  assert.notEqual((await storage(popup)).cmh_migration_snapshots[ZONE].savedAt, first);
  await click(popup, "clear-pin-btn");
  await notice(popup, /This deletes the saved Before/);
  await popup.waitFor(`!document.getElementById("clear-pin-btn").disabled`);
  await click(popup, "clear-pin-btn");
  await notice(popup, /^Deleted/);
  assert.deepEqual((await storage(popup)).cmh_migration_snapshots, {});
});

test("when the lookup fails the page checks still show, with a readable message and a working Retry", { skip }, async () => {
  const cases = [
    [{ status: 500, body: "<html>stack trace</html>", type: "text/html" }, /failed \(HTTP 500\)/],
    [{ status: 429, body: "x" }, /Too many checks/],
    [{ status: 400, body: "That does not look like a website.", type: "text/plain" }, /does not look like a website/],
    [{ status: 200, body: "<html>not json" }, /unreadable/],
  ];
  for (const [api, message] of cases) {
    Object.assign(server.api, api);
    await openSite();
    const popup = await clickIcon();
    await popup.waitFor(`${visible("error-box")} && document.querySelectorAll("#page-basics li").length > 0`);
    assert.match(await text(popup, "error-text"), message);
    assert.doesNotMatch(await text(popup, "error-text"), /</);
    assert.equal(await popup.eval(visible("skeleton")), false);
    server.reset();
    await click(popup, "retry-btn");
    await popup.waitFor(visible("report-rows"));
    assert.equal(await popup.eval(visible("error-box")), false);
    assert.deepEqual(popup.errors, []);
  }
});

test("a slow first lookup cannot overwrite a newer one", { skip }, async () => {
  server.api.delayMs = 1500;
  await openSite();
  const popup = await clickIcon();
  await popup.waitFor(`document.getElementById("report-domain").textContent === "${SITE}"`);
  server.api.delayMs = 0;
  await popup.eval(`document.getElementById("domain-input").value = "fast.org"; document.getElementById("lookup-form").requestSubmit()`);
  await popup.waitFor(`${visible("report-rows")} && document.getElementById("report-domain").textContent === "fast.org"`);
  await new Promise((r) => setTimeout(r, 1800));
  assert.equal(await text(popup, "report-domain"), "fast.org");
  assert.deepEqual((await storage(popup)).cmh_recent_reports[0].domain, "fast.org");
  assert.match(await popup.eval(`document.querySelector(".live-note").textContent`), /open fast\.org in a tab/, "page checks belong to another site");
});

test("a local site is inspected without sending anything", { skip }, async () => {
  await openSite(`https://localhost:${server.port}/`);
  const popup = await clickIcon("https://localhost");
  await ready(popup);
  assert.match(await text(popup, "grade-pill"), /Local site/);
  await popup.eval(`document.getElementById("tab-advanced").click(); document.getElementById("tab-dns").click()`);
  await popup.waitFor(`/no public DNS/.test(document.getElementById("dns-summary").textContent)`);
  assert.equal(server.seen.some((r) => r.host === "changemyhost.com"), false);
  assert.equal((await storage(popup)).cmh_recent_reports?.some((r) => /localhost/.test(r.domain)) ?? false, false);
  assert.deepEqual(popup.errors, []);
});

test("browser pages and bad input get a hint instead of an error", { skip }, async () => {
  await openSite("chrome://version/");
  const popup = await clickIcon("chrome://version");
  await popup.waitFor(`/type a domain above/.test(document.getElementById("hint").textContent)`);
  for (const [input, pattern] of [["not a site", /Type a website domain/], ["localhost:3000", /local address/], ["", /Type a website domain/]]) {
    await popup.eval(`document.getElementById("domain-input").value = ${JSON.stringify(input)}; document.getElementById("lookup-form").requestSubmit()`);
    await popup.waitFor(`${pattern}.test(document.getElementById("hint").textContent)`);
  }
  assert.equal(await popup.eval(`document.getElementById("fill-forms-btn").disabled`), true);
  assert.equal(server.seen.some((r) => r.host === "changemyhost.com"), false);
  assert.deepEqual(popup.errors, []);
});

test("data saved by version 1.8 still loads, and damaged data does not stop the popup", { skip }, async () => {
  await openSite();
  let popup = await clickIcon();
  await ready(popup);
  await popup.eval(`chrome.storage.local.set(${JSON.stringify({
    cmh_recent_reports: [{ domain: "old.org", host: "Bluehost", checkedAt: "2026-11-01T00:00:00Z" }],
    cmh_migration_snapshots: { [ZONE]: { domain: ZONE, savedAt: "2026-11-01T00:00:00Z", host: "Bluehost", ip: "1.2.3.4", grade: "C", score: 70, ttfbMs: 1500, spf: true, dmarc: false } },
    cmh_hide_migration_tips: true,
    cmh_qa_fill_prefs: { emailPattern: "me+{{domain}}@example.com", autoCheckConsent: false },
  })})`);
  await browser.send("Target.closeTarget", { targetId: popup.targetId }).catch(() => {});
  popup = await clickIcon();
  await ready(popup);
  assert.match(await text(popup, "diff-grid"), /Bluehost → GoDaddy/);
  assert.equal(await popup.eval(visible("tip-card")), false);
  assert.equal(await popup.eval(`document.getElementById("qa-email-input").value`), "me+{{domain}}@example.com");
  assert.match(await popup.eval(`document.getElementById("history-list").textContent`), /old\.org/);

  await popup.eval(`chrome.storage.local.set({ cmh_recent_reports: "x", cmh_migration_snapshots: [1], cmh_qa_fill_prefs: 5, cmh_ui: "?", cmh_last_qa_email: {} })`);
  await browser.send("Target.closeTarget", { targetId: popup.targetId }).catch(() => {});
  popup = await clickIcon();
  await ready(popup);
  assert.deepEqual(popup.errors, []);
});

test("page tools refuse to run when another tab is in front", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  // Same check a side panel relies on, made here by pointing the popup's browser at a different tab.
  await popup.eval(`chrome.tabs.query = async () => [{ id: 999999, url: "https://${OTHER}/" }]`);
  await click(popup, "fill-forms-btn");
  await notice(popup, /You switched tabs/);
  assert.equal(await page.eval(`document.querySelector("[name=message]").value`), "");
});

test("cookies appear once a site is allowed, without their values, and can be deleted", { skip }, async () => {
  // Permission prompts cannot be answered by a script, so this copy has the one site already allowed.
  cookieBuild = mkdtempSync(join(tmpdir(), "cmh-cookies-"));
  cpSync(join(ROOT, "dist/chrome"), cookieBuild, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(cookieBuild, "manifest.json"), "utf8"));
  manifest.host_permissions.push(`*://*.${ZONE}/*`);
  writeFileSync(join(cookieBuild, "manifest.json"), JSON.stringify(manifest));

  await openSite();
  const normal = await clickIcon();
  await ready(normal);
  assert.equal(await normal.eval(`document.getElementById("cookies-ask").classList.contains("hidden")`), false, "hidden until allowed");
  await browser.send("Target.closeTarget", { targetId: normal.targetId }).catch(() => {});

  const allowedId = await install(cookieBuild);
  await browser.send("Target.activateTarget", { targetId: page.targetId });
  const popup = await clickIcon(undefined, allowedId);
  await ready(popup);
  await popup.waitFor(`document.querySelectorAll("#cookies-list li").length === 2`);
  const list = await popup.eval(`document.getElementById("cookies-list").textContent`);
  assert.match(list, /wordpress_logged_in_x.*HttpOnly/);
  assert.doesNotMatch(list, /secret|dark/);
  await click(popup, "cookies-bypass-btn");
  await popup.waitFor(`document.getElementById("cookies-bypass-btn").classList.contains("is-armed") && !document.getElementById("cookies-bypass-btn").disabled`);
  await click(popup, "cookies-bypass-btn");
  await popup.waitFor(`document.querySelectorAll("#cookies-list li").length === 1`);
  assert.equal(await page.eval("document.cookie"), "theme=dark");
  await browser.send("Extensions.uninstall", { id: allowedId });
});

test("the background worker starts, adds its menus, and answers shortcuts", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  // The worker sleeps when idle. Any message wakes it.
  await popup.eval("chrome.runtime.sendMessage({}).catch(() => {})");
  const worker = (await browser.targets()).find((t) => t.type === "service_worker" && t.url.includes(id));
  assert.ok(worker, "the worker is running");
  const w = await browser.attach(worker.targetId);
  // Updating a menu that does not exist fails, so this shows all four are there.
  for (const menu of ["cmh-root", "cmh-fill-forms", "cmh-fill-single", "cmh-clear-forms"]) {
    await w.eval(`chrome.contextMenus.update("${menu}", {}).then(() => true)`);
  }
  const commands = await w.eval("chrome.commands.getAll().then((all) => all.map((c) => c.name))");
  assert.ok(commands.includes("fill-forms") && commands.includes("clear-forms"));
  // Dispatched as the browser would, with the tab the icon was clicked on.
  await w.eval(`chrome.tabs.query({ active: true, windowType: "normal" }).then(([tab]) => chrome.commands.onCommand.dispatch("fill-forms", tab))`);
  await page.waitFor(`document.querySelector("[name=message]").value !== ""`);
  await page.waitFor(`/Filled \\d+ fields/.test(document.getElementById("__cmh_toast__")?.textContent)`);
});

test("the side panel page works, and says so when the tab changes", { skip }, async () => {
  await openSite();
  const panel = await browser.newPage(`chrome-extension://${id}/popup.html?mode=sidepanel`);
  await panel.send("Runtime.enable");
  await panel.waitFor(visible("follow-label"));
  assert.equal(await panel.eval(`document.getElementById("follow-checkbox").checked`), false);
  assert.equal(server.seen.some((r) => r.host === "changemyhost.com"), false, "following tabs is off until asked for");
  assert.equal(await panel.eval(visible("use-tab-btn")), true);
  await panel.eval(`document.getElementById("domain-input").value = "${SITE}"; document.getElementById("lookup-form").requestSubmit()`);
  await panel.waitFor(visible("report-rows"));
  for (const width of [280, 360, 700]) {
    await panel.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const tab of ["standard", "advanced"]) {
      await click(panel, `tab-${tab}`);
      assert.equal(await panel.eval("document.documentElement.scrollWidth <= innerWidth"), true, `${tab} fits ${width}px`);
    }
    await shot(panel, `panel-${width}`);
  }
  assert.deepEqual(panel.errors, []);
});

test("two settings changed by one click are both saved", { skip }, async () => {
  const panel = await browser.newPage(`chrome-extension://${id}/popup.html?mode=sidepanel`);
  await panel.waitFor(visible("follow-label"));
  await click(panel, "page-details-btn");
  await panel.waitFor(`chrome.storage.local.get("cmh_ui").then(({ cmh_ui: ui }) => ui?.mode === "advanced" && ui.section === "seo")`);
});

test("two open views keep each other's changes", { skip }, async () => {
  const a = await browser.newPage(`chrome-extension://${id}/popup.html?mode=sidepanel`);
  const b = await browser.newPage(`chrome-extension://${id}/popup.html?mode=sidepanel`);
  const check = async (view, domain) => {
    await view.waitFor(visible("follow-label"));
    await view.eval(`document.getElementById("domain-input").value = "${domain}"; document.getElementById("lookup-form").requestSubmit()`);
    await view.waitFor(`${visible("report-rows")} && document.getElementById("report-domain").textContent === "${domain}"`);
    await click(view, "pin-btn");
    await notice(view, /^Saved/);
  };
  await check(a, "one.org");
  await check(b, "two.org");
  await check(a, "three.org");
  const saved = await storage(a);
  assert.deepEqual(Object.keys(saved.cmh_migration_snapshots).sort(), ["one.org", "three.org", "two.org"]);
  assert.deepEqual(saved.cmh_recent_reports.map((r) => r.domain), ["three.org", "two.org", "one.org"]);
  assert.match(await b.eval(`document.getElementById("history-list").textContent`), /three\.org/);
});

test("every control has a name and text has enough contrast in both themes", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  const unnamed = await popup.eval(`[...document.querySelectorAll("button, input, a[href], select")].filter((el) => !(el.textContent.trim() || el.getAttribute("aria-label") || el.labels?.length)).map((el) => el.id || el.outerHTML.slice(0, 80))`);
  assert.deepEqual(unnamed, []);
  for (const scheme of ["light", "dark"]) {
    await popup.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    const low = await popup.eval(`(() => {
      const rgb = (c) => { const m = c.match(/[\\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m[3] ?? 1 }; };
      const lum = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bg = (el) => { for (; el; el = el.parentElement) { const v = rgb(getComputedStyle(el).backgroundColor); if (v.a === 1) return v.c; } return [255, 255, 255]; };
      const out = [];
      document.querySelectorAll(".hidden").forEach((el) => el.classList.remove("hidden"));
      document.querySelectorAll("details").forEach((el) => (el.open = true));
      for (const el of document.querySelectorAll("body *")) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || !el.checkVisibility() || el.matches(":disabled, .sr-only")) continue;
        const [a, b] = [lum(rgb(getComputedStyle(el).color).c), lum(bg(el))].sort((x, y) => y - x);
        const ratio = (a + 0.05) / (b + 0.05);
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (ratio < 4.5 || size < 11) out.push([el.id || el.className, el.textContent.slice(0, 30), ratio.toFixed(2), size].join(" | "));
      }
      return out;
    })()`);
    assert.deepEqual(low, [], scheme);
  }
});

test("a pending confirmation is dropped when another site is checked", { skip }, async () => {
  await openSite();
  const popup = await clickIcon();
  await ready(popup);
  await click(popup, "clear-site-btn");
  await popup.waitFor(`document.getElementById("clear-site-btn").classList.contains("is-armed")`);
  await popup.eval(`document.getElementById("domain-input").value = "fast.org"; document.getElementById("lookup-form").requestSubmit()`);
  await popup.waitFor(`document.getElementById("report-domain").textContent === "fast.org"`);
  assert.equal(await popup.eval(`document.getElementById("clear-site-btn").textContent`), "Clear site data");
});
