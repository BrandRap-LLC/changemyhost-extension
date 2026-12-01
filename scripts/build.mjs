import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { semverToBuildNumber } from "./bump-version.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const SAFARI = join(ROOT, "safari");

const baseManifest = JSON.parse(
  readFileSync(join(SRC, "manifest.base.json"), "utf8"),
);

const sharedFiles = [
  "popup.html",
  "popup.css",
  "popup.js",
  "lib.js",
  "background.js",
  "icons",
];

function copyShared(targetDir) {
  mkdirSync(targetDir, { recursive: true });
  for (const item of sharedFiles) {
    cpSync(join(SRC, item), join(targetDir, item), { recursive: true });
  }
}

function zipDir(dir, zipPath) {
  rmSync(zipPath, { force: true });
  execFileSync("zip", ["-r", "-q", zipPath, "."], { cwd: dir });
}

for (const target of [
  join(DIST, "chrome"),
  join(DIST, "firefox"),
  join(DIST, "safari-src"),
  join(DIST, "changemyhost-chrome-edge.zip"),
  join(DIST, "changemyhost-firefox.zip"),
]) {
  rmSync(target, { recursive: true, force: true });
}

// 1. Chrome / Edge MV3 build (adds Side Panel support + MV3 service_worker)
const chromeDir = join(DIST, "chrome");
copyShared(chromeDir);
const chromeManifest = {
  ...baseManifest,
  permissions: [...new Set([...(baseManifest.permissions ?? []), "sidePanel"])],
  side_panel: {
    default_path: "popup.html?mode=sidepanel",
  },
  background: {
    service_worker: "background.js",
    type: "module",
  },
};
writeFileSync(
  join(chromeDir, "manifest.json"),
  `${JSON.stringify(chromeManifest, null, 2)}\n`,
);
zipDir(chromeDir, join(DIST, "changemyhost-chrome-edge.zip"));

// 2. Firefox MV3 build (gecko settings + sidebar_action + background scripts + zero data collection)
const firefoxDir = join(DIST, "firefox");
copyShared(firefoxDir);
const firefoxManifest = {
  ...baseManifest,
  background: {
    scripts: ["background.js"],
    type: "module",
  },
  sidebar_action: {
    default_title: "Change My Host Inspector",
    default_panel: "popup.html?mode=sidepanel",
    default_icon: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
    },
  },
  browser_specific_settings: {
    gecko: {
      id: "site-inspector@changemyhost.com",
      strict_min_version: "140.0",
      data_collection_permissions: {
        required: ["none"],
      },
    },
    gecko_android: {
      strict_min_version: "142.0",
    },
  },
};
writeFileSync(
  join(firefoxDir, "manifest.json"),
  `${JSON.stringify(firefoxManifest, null, 2)}\n`,
);
zipDir(firefoxDir, join(DIST, "changemyhost-firefox.zip"));

function hasSafariConverter() {
  try {
    execFileSync("xcrun", ["--find", "safari-web-extension-converter"], {
      stdio: "pipe",
      timeout: 4000,
    });
    return true;
  } catch {
    return false;
  }
}

// 3. Safari Web Extension Xcode project (stage without Chrome-only sidePanel)
const xcprojPath = join(
  SAFARI,
  "Change My Host Inspector",
  "Change My Host Inspector.xcodeproj",
  "project.xcproj",
);
const safariSrcDir = join(DIST, "safari-src");

if (hasSafariConverter()) {
  copyShared(safariSrcDir);
  const safariManifest = {
    ...baseManifest,
    background: {
      service_worker: "background.js",
      type: "module",
    },
  };
  writeFileSync(
    join(safariSrcDir, "manifest.json"),
    `${JSON.stringify(safariManifest, null, 2)}\n`,
  );
  rmSync(SAFARI, { recursive: true, force: true });
  mkdirSync(SAFARI, { recursive: true });
  execFileSync(
    "xcrun",
    [
      "safari-web-extension-converter",
      safariSrcDir,
      "--project-location",
      SAFARI,
      "--app-name",
      "Change My Host Inspector",
      "--bundle-identifier",
      "com.changemyhost.inspector",
      "--swift",
      "--macos-only",
      "--no-open",
      "--no-prompt",
      "--force",
    ],
    { stdio: "inherit" },
  );
  rmSync(safariSrcDir, { recursive: true, force: true });

  const buildNum = String(semverToBuildNumber(baseManifest.version));
  // Xcode 27's converter uses the app name for the parent bundle ID while prefixing the extension with --bundle-identifier.
  const xcproj = readFileSync(xcprojPath, "utf8")
    .replaceAll(
      '"com.changemyhost.Change-My-Host-Inspector"',
      '"com.changemyhost.inspector"',
    )
    .replace(
      /"MARKETING_VERSION":\s*"[^"]+"/g,
      `"MARKETING_VERSION": "${baseManifest.version}"`,
    )
    .replace(
      /"CURRENT_PROJECT_VERSION":\s*"[^"]+"/g,
      `"CURRENT_PROJECT_VERSION": "${buildNum}"`,
    )
    .replaceAll(
      '"CODE_SIGN_STYLE": "Automatic",',
      '"CODE_SIGN_STYLE": "Automatic",\n        "DEVELOPMENT_TEAM": "3YL64932WU",',
    );
  writeFileSync(xcprojPath, xcproj);

  const appInfoPlistPath = join(
    SAFARI,
    "Change My Host Inspector",
    "Change My Host Inspector",
    "Info.plist",
  );
  const appInfoPlist = readFileSync(appInfoPlistPath, "utf8").replace(
    "</dict>",
    `\t<key>LSApplicationCategoryType</key>\n\t<string>public.app-category.developer-tools</string>\n\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n</dict>`,
  );
  writeFileSync(appInfoPlistPath, appInfoPlist);

  const safariResDir = join(
    SAFARI,
    "Change My Host Inspector",
    "Change My Host Inspector",
    "Resources",
  );
  writeFileSync(
    join(safariResDir, "Base.lproj", "Main.html"),
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
  <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
  <link rel="stylesheet" href="../Style.css">
  <script src="../Script.js" defer></script>
</head>
<body>
  <div class="badge">change<span>my</span>host</div>
  <img src="../Icon.png" width="96" height="96" alt="Change My Host Inspector Icon">
  <h1>Change My Host — Site Inspector</h1>
  <p class="state-unknown">Enable Change My Host Inspector in Safari Extensions settings, then click its toolbar icon on any site to inspect host, DNS, email MX + SPF/DMARC, CMS, and TTFB speed.</p>
  <p class="state-on">Change My Host Inspector is <strong>enabled</strong> in Safari. Click the toolbar icon in Safari on any website to run an instant audit.</p>
  <p class="state-off">Change My Host Inspector is currently <strong>off</strong>. Open Safari Settings → Extensions and tick Change My Host Inspector to turn it on.</p>
  <button class="open-preferences">Quit and Open Safari Extensions Settings…</button>
</body>
</html>
`,
  );
  writeFileSync(
    join(safariResDir, "Style.css"),
    `* { -webkit-user-select: none; -webkit-user-drag: none; cursor: default; box-sizing: border-box; }
:root { color-scheme: light dark; --violet: #5b21b6; --sun: #fde047; --ink: #111827; --bg: #fafafa; --muted: #4b5563; }
@media (prefers-color-scheme: dark) { :root { --ink: #f9fafb; --bg: #111827; --muted: #9ca3af; } }
html, body { height: 100%; margin: 0; background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
body { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 28px; text-align: center; }
.badge { padding: 6px 14px; border-radius: 999px; background: var(--violet); color: #fff; font-weight: 800; font-size: 14px; letter-spacing: -0.02em; }
.badge span { color: var(--sun); }
h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
p { margin: 0; max-width: 380px; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
body:not(.state-on, .state-off) :is(.state-on, .state-off) { display: none; }
body.state-on :is(.state-off, .state-unknown) { display: none; }
body.state-off :is(.state-on, .state-unknown) { display: none; }
button.open-preferences { padding: 10px 18px; border: 2px solid #111827; border-radius: 999px; background: var(--sun); color: #111827; font-size: 13px; font-weight: 700; cursor: pointer; }
`,
  );

  console.log("Built Chrome/Edge zip, Firefox zip, and Safari Xcode project.");
} else {
  rmSync(safariSrcDir, { recursive: true, force: true });
  const buildNum = String(semverToBuildNumber(baseManifest.version));
  if (existsSync(xcprojPath)) {
    const xcproj = readFileSync(xcprojPath, "utf8")
      .replace(
        /"MARKETING_VERSION":\s*"[^"]+"/g,
        `"MARKETING_VERSION": "${baseManifest.version}"`,
      )
      .replace(
        /"CURRENT_PROJECT_VERSION":\s*"[^"]+"/g,
        `"CURRENT_PROJECT_VERSION": "${buildNum}"`,
      );
    writeFileSync(xcprojPath, xcproj);
  }
  console.log(
    "Built Chrome/Edge zip and Firefox zip (skipped Safari regeneration: xcrun safari-web-extension-converter unavailable on this host).",
  );
}
