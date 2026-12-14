// Checks the packages the stores would receive. Builds first, so it also works on a fresh clone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../scripts/build.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PKG = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const BROWSERS = ["chrome", "firefox", "safari"];

build();

const dist = (browser, file = "") => join(ROOT, "dist", browser, file);
const manifests = Object.fromEntries(BROWSERS.map((b) => [b, JSON.parse(readFileSync(dist(b, "manifest.json"), "utf8"))]));
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
const scripts = walk(dist("chrome")).filter((file) => file.endsWith(".js"));
const popupHtml = readFileSync(dist("chrome", "popup.html"), "utf8");
const popupScripts = scripts.filter((file) => /popup/.test(relative(dist("chrome"), file)));

test("manifests ask for exactly the expected permissions", () => {
  const base = ["activeTab", "scripting", "storage", "browsingData", "cookies", "contextMenus"];
  assert.deepEqual(manifests.chrome.permissions, [...base, "sidePanel"]);
  assert.deepEqual(manifests.firefox.permissions, base);
  assert.deepEqual(manifests.safari.permissions, base.filter((p) => p !== "browsingData"));
  for (const b of BROWSERS) {
    assert.equal(manifests[b].manifest_version, 3);
    assert.equal(manifests[b].version, PKG.version);
    assert.ok(manifests[b].description.length <= 132);
    assert.deepEqual(manifests[b].host_permissions, ["https://changemyhost.com/*"]);
    assert.deepEqual(manifests[b].optional_permissions, ["tabs"]);
    assert.deepEqual(manifests[b].optional_host_permissions, ["*://*/*"]);
    assert.equal(manifests[b].content_scripts, undefined, "nothing may run before the icon is clicked");
  }
});

test("each browser gets its own background and panel settings", () => {
  assert.equal(manifests.chrome.background.service_worker, "background.js");
  assert.equal(manifests.chrome.side_panel.default_path, "popup.html?mode=sidepanel");
  assert.deepEqual(manifests.firefox.background.scripts, ["background.js"]);
  assert.equal(manifests.firefox.side_panel, undefined);
  assert.equal(manifests.firefox.sidebar_action.default_panel, "popup.html?mode=sidepanel");
  assert.equal(manifests.firefox.browser_specific_settings.gecko.id, "site-inspector@changemyhost.com");
  assert.equal(manifests.firefox.browser_specific_settings.gecko.strict_min_version, "140.0");
  assert.deepEqual(
    manifests.firefox.browser_specific_settings.gecko.data_collection_permissions,
    { required: ["browsingActivity"] },
    "lookups send a domain, so Firefox users must be told",
  );
  assert.equal(manifests.firefox.browser_specific_settings.gecko_android.strict_min_version, "142.0");
  assert.equal(manifests.safari.side_panel, undefined);
});

// Versions 1.7.0 and 1.8.0 crashed on open because the script expected elements the page had lost.
test("every element the popup scripts look up exists in popup.html", () => {
  const ids = new Set([...popupHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(ids.size, [...popupHtml.matchAll(/\bid="/g)].length, "ids must be unique");
  const code = popupScripts.map((file) => readFileSync(file, "utf8")).join("\n");
  const made = new Set([...code.matchAll(/\bid: "([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of code.matchAll(/\$\("([^"]+)"\)/g)) assert.ok(ids.has(id) || made.has(id), `#${id} is missing`);
  for (const [, id] of popupHtml.matchAll(/(?:aria-controls|aria-labelledby|for)="([^"]+)"/g)) assert.ok(ids.has(id), `#${id} is missing`);
});

test("the stylesheet has no leftovers", () => {
  const css = readFileSync(dist("chrome", "popup.css"), "utf8").replace(/\/\*.*?\*\//gs, "");
  const styled = new Set([...css.matchAll(/\.([a-z][\w-]*)(?=[^{}]*\{)/g)].map((m) => m[1]));
  const code = popupScripts.map((file) => readFileSync(file, "utf8")).join("\n");
  for (const name of styled) {
    const used = popupHtml.includes(name) || code.includes(name) || (name.startsWith("stage-") && code.includes("stage-"));
    assert.ok(used, `.${name} is never used`);
  }
});

test("every file that is referenced is in the package", () => {
  for (const b of BROWSERS) {
    const m = manifests[b];
    const files = [
      ...Object.values(m.icons), ...Object.values(m.action.default_icon), m.action.default_popup,
      m.background.service_worker ?? m.background.scripts[0],
    ];
    for (const file of files) assert.ok(existsSync(dist(b, file)), `${b}: ${file}`);
  }
  for (const [, file] of popupHtml.matchAll(/(?:src|href)="(?!https:)([^"#]+)"/g)) assert.ok(existsSync(dist("chrome", file)), file);
  for (const file of scripts) {
    for (const [, path] of readFileSync(file, "utf8").matchAll(/from "(\.[^"]+)"/g)) {
      assert.ok(existsSync(resolve(dirname(file), path)), `${relative(ROOT, file)} imports ${path}`);
    }
  }
  const bridge = readFileSync(dist("chrome", "lib/browser.js"), "utf8");
  for (const [, file] of bridge.matchAll(/"(page\/[\w.]+)"/g)) assert.ok(existsSync(dist("chrome", file)), file);
});

test("the code parses and avoids what the stores and the security policy forbid", () => {
  for (const file of scripts) {
    execFileSync(process.execPath, ["--check", file]);
    const code = readFileSync(file, "utf8");
    assert.doesNotMatch(code, /\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/, file);
  }
  assert.doesNotMatch(popupHtml, /\son\w+=|\sstyle=|<script(?![^>]*\bsrc=)/);
});

test("the only server in the code is changemyhost.com, besides links people click", () => {
  const code = scripts.map((file) => readFileSync(file, "utf8")).join("\n");
  assert.match(manifests.chrome.content_security_policy.extension_pages, /connect-src https:\/\/changemyhost\.com;/);
  const hosts = new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]+)/g)].map((m) => m[1]));
  // example.com is only a base for parsing relative links and a placeholder address.
  const known = ["changemyhost.com", "example.com", "pagespeed.web.dev", "mxtoolbox.com", "www.google.com", "search.google.com", "web.archive.org"];
  for (const host of hosts) assert.ok(known.includes(host), host);
});

test("store packages hold the built files and nothing else", () => {
  for (const [b, zip] of [["chrome", "changemyhost-chrome-edge.zip"], ["firefox", "changemyhost-firefox.zip"]]) {
    const listed = execFileSync("unzip", ["-Z1", join(ROOT, "dist", zip)], { encoding: "utf8" }).trim().split("\n").filter((f) => !f.endsWith("/"));
    assert.deepEqual(listed.sort(), walk(dist(b)).map((f) => relative(dist(b), f)).sort());
  }
});

test("the Safari project includes every top-level item of the Safari build", () => {
  const project = readFileSync(join(ROOT, "safari/Change My Host Inspector/Change My Host Inspector.xcodeproj/project.xcproj"), "utf8");
  for (const item of readdirSync(dist("safari"))) assert.ok(project.includes(`dist/safari/${item}"`), `${item}: run npm run build:safari`);
});
