// Loads the built extension in a real Firefox over WebDriver BiDi. Firefox does not let automation
// click toolbar icons, so this opens the popup page itself with access to the test site allowed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../../scripts/build.mjs";
import { SITE, startServer } from "./fixtures.mjs";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const FIREFOX = [process.env.FIREFOX_PATH, "/Applications/Firefox.app/Contents/MacOS/firefox", "/usr/bin/firefox"].find((p) => p && existsSync(p));
const skip = FIREFOX ? false : "No Firefox found. Set FIREFOX_PATH.";
// A fixed internal address, so the test knows the extension's URL.
const UUID = "6f0c1f5e-3f0a-4a52-9c1b-0d6a3c1e7b21";
const POPUP = `moz-extension://${UUID}/popup.html`;

let server;
let proc;
let socket;
let dir;
let nextId = 0;
const pending = new Map();

function send(method, params = {}) {
  const id = ++nextId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }));
}

async function evaluate(context, expression) {
  const out = await send("script.evaluate", {
    expression: `(async () => JSON.stringify(await (${expression})))()`,
    target: { context },
    awaitPromise: true,
    userActivation: true,
  });
  if (out.type === "exception") throw new Error(out.exceptionDetails.text);
  return out.result.value === undefined ? undefined : JSON.parse(out.result.value);
}

async function waitFor(context, expression, timeout = 10_000) {
  const start = Date.now();
  for (;;) {
    const value = await evaluate(context, expression).catch(() => false);
    if (value) return value;
    if (Date.now() - start > timeout) throw new Error(`Timed out waiting for: ${expression}`);
    await new Promise((r) => setTimeout(r, 60));
  }
}

async function openTab(url) {
  const { context } = await send("browsingContext.create", { type: "tab" });
  await send("browsingContext.navigate", { context, url, wait: "complete" });
  return context;
}

before(async () => {
  if (skip) return;
  build();
  server = await startServer();
  dir = mkdtempSync(join(tmpdir(), "cmh-firefox-"));
  const profile = join(dir, "profile");
  const addon = join(dir, "addon");
  cpSync(join(ROOT, "dist/firefox"), addon, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(addon, "manifest.json"), "utf8"));
  manifest.host_permissions.push("*://*.cmh-fixture.com/*");
  writeFileSync(join(addon, "manifest.json"), JSON.stringify(manifest));
  // Only the extension may open its own pages, so the test copy does that at startup.
  appendFileSync(join(addon, "background.js"), '\nextApi.tabs.create({ url: "popup.html" });\n');

  // All traffic goes to a proxy that only knows the fake sites, so nothing can reach a live one.
  const http = await import("node:http");
  const net = await import("node:net");
  const proxy = http.createServer((req, res) => res.writeHead(502).end());
  proxy.on("connect", (req, client) => {
    client.on("error", () => {});
    if (!/^(?:changemyhost\.com|[\w.-]+\.cmh-fixture\.com):443$/.test(req.url)) return void client.end("HTTP/1.1 502 Blocked\r\n\r\n");
    const upstream = net.connect(server.port, "127.0.0.1", () => {
      client.write("HTTP/1.1 200 OK\r\n\r\n");
      upstream.pipe(client).pipe(upstream);
    });
    upstream.on("error", () => client.destroy());
  });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  proxy.unref();

  mkdirSync(profile);
  const prefs = {
    "network.proxy.type": 1,
    "network.proxy.ssl": "127.0.0.1",
    "network.proxy.ssl_port": proxy.address().port,
    "network.proxy.http": "127.0.0.1",
    "network.proxy.http_port": proxy.address().port,
    "extensions.webextensions.uuids": JSON.stringify({ "site-inspector@changemyhost.com": UUID }),
    "datareporting.policy.dataSubmissionEnabled": false,
    "app.update.enabled": false,
    "browser.shell.checkDefaultBrowser": false,
  };
  writeFileSync(join(profile, "user.js"), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("\n"));

  proc = spawn(FIREFOX, ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"], {
    stdio: ["ignore", "ignore", "pipe"],
    // Needed to run script in an extension page. It applies only to this throwaway profile.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
  });
  const address = await new Promise((resolve, reject) => {
    let log = "";
    const timer = setTimeout(() => reject(new Error(`Firefox did not start: ${log.slice(-500)}`)), 40_000);
    proc.stderr.on("data", (chunk) => {
      log += chunk;
      const m = log.match(/WebDriver BiDi listening on (ws:\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });
  socket = new WebSocket(`${address}/session`);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Could not connect to Firefox"));
  });
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.type === "error") entry.reject(new Error(`${entry.method}: ${msg.error} ${msg.message}`));
    else entry.resolve(msg.result);
  };
  await send("session.new", { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } });
  await send("webExtension.install", { extensionData: { type: "path", path: addon } });
});

after(async () => {
  if (socket) await Promise.race([send("browser.close").catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  socket?.close();
  proc?.kill("SIGKILL");
  server?.close();
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test("Firefox: report, page checks, tools, menus, and site data", { skip, timeout: 120_000 }, async () => {
  let popup;
  for (let i = 0; i < 100 && !popup; i += 1) {
    popup = (await send("browsingContext.getTree", {})).contexts.find((c) => c.url === POPUP)?.context;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(popup, "the popup page opened");
  const site = await openTab(`https://${SITE}/`);
  // The popup is a tab here, so tell it which tab a real popup would be sitting over.
  const tab = await evaluate(popup, `browser.tabs.query({ url: "https://${SITE}/*" }).then(([t]) => ({ id: t.id, windowId: t.windowId, url: t.url }))`);
  await evaluate(popup, `(browser.tabs.query = async () => [${JSON.stringify(tab)}], 1)`);
  await waitFor(popup, `document.getElementById("version").textContent !== ""`);
  await evaluate(popup, `import("./popup/session.js").then((m) => m.inspectActiveTab({ onChange() {} })).then(() => 1)`);
  const state = await evaluate(popup, `import("./popup/state.js").then(({ state }) => ({ domain: state.domain, report: state.reportStatus, live: state.liveStatus, host: state.report?.host?.name, react: state.live?.stack.analytics, lcp: state.live?.vitals.lcpMs }))`);
  assert.equal(state.domain, SITE);
  assert.equal(state.report, "ready");
  assert.equal(state.live, "ready");
  assert.equal(state.host, "GoDaddy");
  assert.ok(state.react.includes("PostHog"), "page globals are readable");
  assert.ok(state.lcp >= 0);

  await waitFor(popup, `(document.getElementById("tab-advanced").click(), document.getElementById("view-advanced").checkVisibility())`);
  await evaluate(popup, `(document.getElementById("fill-forms-btn").disabled = false, document.getElementById("fill-forms-btn").click(), 1)`);
  await waitFor(popup, `/Filled \\d+ fields/.test(document.getElementById("notice").textContent)`);
  assert.match(await evaluate(site, `document.querySelector("[name=email_address]").value`), /@/);
  assert.equal(await evaluate(site, `document.querySelector("[name=card_number]").value`), "");

  for (const menu of ["cmh-root", "cmh-fill-forms", "cmh-fill-single", "cmh-clear-forms"]) {
    assert.equal(await evaluate(popup, `browser.contextMenus.update("${menu}", {}).then(() => true, (e) => e.message)`), true, menu);
  }

  const cookies = await evaluate(popup, `browser.cookies.getAll({ domain: "${SITE}" }).then((c) => c.length)`);
  assert.equal(cookies, 2);
  await evaluate(site, `(localStorage.setItem("cart", "1"), 1)`);
  await evaluate(popup, `(document.getElementById("clear-site-btn").disabled = false, document.getElementById("clear-site-btn").click(), 1)`);
  await waitFor(popup, `/signs you out/.test(document.getElementById("notice").textContent) && !document.getElementById("clear-site-btn").disabled`);
  server.seen.length = 0;
  await evaluate(popup, `(document.getElementById("clear-site-btn").click(), 1)`);
  await waitFor(popup, `/^Cleared data for/.test(document.getElementById("notice").textContent) || (/did not|could not/i.test(document.getElementById("notice").textContent) && "failed")`);
  assert.match(await evaluate(popup, `document.getElementById("notice").textContent`), /^Cleared data for/);
  await waitFor(site, `document.readyState === "complete" && localStorage.getItem("cart") === null`);
  assert.equal(server.seen.find((r) => r.path === "/")?.cookie, "");
});
