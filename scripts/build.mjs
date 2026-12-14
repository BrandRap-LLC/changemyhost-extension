import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");

const SHARED = ["popup.html", "popup.css", "popup.js", "background.js", "lib", "page", "popup", "icons"];

/** Manifest for each browser. Safari has no side panel; Firefox calls it a sidebar. */
export function buildManifests() {
  const base = JSON.parse(readFileSync(join(SRC, "manifest.base.json"), "utf8"));
  const serviceWorker = { service_worker: "background.js", type: "module" };
  return {
    chrome: {
      ...base,
      // The first version where contextMenus.removeAll() returns a promise.
      minimum_chrome_version: "123",
      permissions: [...base.permissions, "sidePanel"],
      side_panel: { default_path: "popup.html?mode=sidepanel" },
      background: serviceWorker,
    },
    firefox: {
      ...base,
      background: { scripts: ["background.js"], type: "module" },
      sidebar_action: {
        default_title: "Change My Host Inspector",
        default_panel: "popup.html?mode=sidepanel",
        default_icon: { 16: "icons/icon-16.png", 32: "icons/icon-32.png" },
        // Otherwise Firefox opens the sidebar by itself right after install.
        open_at_install: false,
      },
      browser_specific_settings: {
        gecko: {
          id: "site-inspector@changemyhost.com",
          strict_min_version: "140.0",
          // A lookup sends the checked domain to changemyhost.com. Mozilla counts domains as browsing activity.
          data_collection_permissions: { required: ["browsingActivity"] },
        },
        gecko_android: { strict_min_version: "142.0" },
      },
    },
    safari: {
      ...base,
      // Safari has no browsingData API. The popup then clears only what the page itself can.
      permissions: base.permissions.filter((name) => name !== "browsingData"),
      background: serviceWorker,
    },
  };
}

/** Writes dist/chrome, dist/firefox and dist/safari, plus the two store ZIPs. Touches nothing else. */
export function build() {
  for (const [browser, manifest] of Object.entries(buildManifests())) {
    const dir = join(DIST, browser);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const item of SHARED) {
      cpSync(join(SRC, item), join(dir, item), { recursive: true, filter: (path) => !path.endsWith(".DS_Store") });
    }
    writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  for (const [browser, name] of [["chrome", "changemyhost-chrome-edge.zip"], ["firefox", "changemyhost-firefox.zip"]]) {
    const zipPath = join(DIST, name);
    rmSync(zipPath, { force: true });
    execFileSync("zip", ["-r", "-q", "-X", zipPath, "."], { cwd: join(DIST, browser) });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  build();
  console.log("Built dist/chrome, dist/firefox and dist/safari, plus the Chrome/Edge and Firefox ZIPs.");
}
