import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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

rmSync(DIST, { recursive: true, force: true });

// 1. Chrome / Edge MV3 build
const chromeDir = join(DIST, "chrome");
copyShared(chromeDir);
writeFileSync(
  join(chromeDir, "manifest.json"),
  `${JSON.stringify(baseManifest, null, 2)}\n`,
);
zipDir(chromeDir, join(DIST, "changemyhost-chrome-edge.zip"));

// 2. Firefox MV3 build (gecko settings + zero-data-collection declaration)
const firefoxDir = join(DIST, "firefox");
copyShared(firefoxDir);
const firefoxManifest = {
  ...baseManifest,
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

// 3. Safari Web Extension Xcode project
rmSync(SAFARI, { recursive: true, force: true });
mkdirSync(SAFARI, { recursive: true });
execFileSync(
  "xcrun",
  [
    "safari-web-extension-converter",
    chromeDir,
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

// Xcode 27's converter uses the app name for the parent bundle ID while prefixing the extension with --bundle-identifier.
const xcprojPath = join(
  SAFARI,
  "Change My Host Inspector",
  "Change My Host Inspector.xcodeproj",
  "project.xcproj",
);
const xcproj = readFileSync(xcprojPath, "utf8")
  .replaceAll(
    '"com.changemyhost.Change-My-Host-Inspector"',
    '"com.changemyhost.inspector"',
  )
  .replaceAll(
    '"MARKETING_VERSION": "1.0"',
    `"MARKETING_VERSION": "${baseManifest.version}"`,
  );
writeFileSync(xcprojPath, xcproj);

console.log("Built Chrome/Edge zip, Firefox zip, and Safari Xcode project.");
