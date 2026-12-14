// Recreates the Xcode project in safari/. Needed only when a top-level file or folder is added to
// the extension: the project points at dist/safari, so ordinary changes just need `npm run build`.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.mjs";
import { semverToBuildNumber } from "./bump-version.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SAFARI = join(ROOT, "safari");
const APP = join(SAFARI, "Change My Host Inspector");
const { version } = JSON.parse(readFileSync(join(ROOT, "src", "manifest.base.json"), "utf8"));

// Checked first, so a missing tool cannot cost us the project that is already there.
execFileSync("xcrun", ["--find", "safari-web-extension-converter"], { stdio: ["ignore", "ignore", "inherit"] });

build();
rmSync(SAFARI, { recursive: true, force: true });
mkdirSync(SAFARI, { recursive: true });
execFileSync(
  "xcrun",
  [
    "safari-web-extension-converter",
    join(ROOT, "dist", "safari"),
    "--project-location", SAFARI,
    "--app-name", "Change My Host Inspector",
    "--bundle-identifier", "com.changemyhost.inspector",
    "--swift",
    "--macos-only",
    "--no-open",
    "--no-prompt",
    "--force",
  ],
  { stdio: "inherit" },
);

const projectPath = join(APP, "Change My Host Inspector.xcodeproj", "project.xcproj");
writeFileSync(
  projectPath,
  readFileSync(projectPath, "utf8")
    // Xcode 27 names the app after its title while prefixing the extension with --bundle-identifier.
    .replaceAll('"com.changemyhost.Change-My-Host-Inspector"', '"com.changemyhost.inspector"')
    .replace(/"MARKETING_VERSION":\s*"[^"]+"/g, `"MARKETING_VERSION": "${version}"`)
    .replace(/"CURRENT_PROJECT_VERSION":\s*"[^"]+"/g, `"CURRENT_PROJECT_VERSION": "${semverToBuildNumber(version)}"`)
    .replaceAll('"CODE_SIGN_STYLE": "Automatic",', '"CODE_SIGN_STYLE": "Automatic",\n        "DEVELOPMENT_TEAM": "3YL64932WU",'),
);

const plistPath = join(APP, "Change My Host Inspector", "Info.plist");
writeFileSync(
  plistPath,
  readFileSync(plistPath, "utf8").replace(
    "</dict>",
    "\t<key>LSApplicationCategoryType</key>\n\t<string>public.app-category.developer-tools</string>\n\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n</dict>",
  ),
);

const safariResDir = join(APP, "Change My Host Inspector", "Resources");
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

console.log("Safari Xcode project recreated in safari/.");
