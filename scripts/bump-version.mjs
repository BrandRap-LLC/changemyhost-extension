import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export function isValidSemver(version) {
  return /^\d+\.\d+\.\d+$/.test(String(version ?? "").trim());
}

/**
 * Deterministic strictly increasing integer build number from semver (e.g. 1.8.0 -> 10800).
 */
export function semverToBuildNumber(version) {
  const clean = String(version ?? "").trim();
  if (!isValidSemver(clean)) {
    throw new Error(`Invalid semver version "${version}". Expected X.Y.Z (e.g. 1.9.0).`);
  }
  const [major, minor, patch] = clean.split(".").map(Number);
  return major * 10000 + minor * 100 + patch;
}

/**
 * Atomically updates extension version across package.json, manifest.base.json, popup.html, and Safari Xcode project.
 */
export function bumpExtensionVersion(nextVersion, rootDir = DEFAULT_ROOT) {
  const clean = String(nextVersion ?? "").trim();
  if (!isValidSemver(clean)) {
    throw new Error(`Invalid semver "${nextVersion}". Use X.Y.Z (e.g. 1.9.0).`);
  }
  const [major, minor] = clean.split(".");
  const shortLabel = `${major}.${minor}`;
  const buildNum = String(semverToBuildNumber(clean));
  const updatedFiles = [];

  const pkgPath = join(rootDir, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  pkg.version = clean;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  updatedFiles.push("package.json");

  const manifestPath = join(rootDir, "src", "manifest.base.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.version = clean;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  updatedFiles.push("src/manifest.base.json");

  const popupHtmlPath = join(rootDir, "src", "popup.html");
  if (existsSync(popupHtmlPath)) {
    const html = readFileSync(popupHtmlPath, "utf8");
    const nextHtml = html.replace(
      /(Site Inspector v)\d+\.\d+(?:\.\d+)?/,
      `$1${shortLabel}`,
    );
    if (nextHtml !== html) {
      writeFileSync(popupHtmlPath, nextHtml);
      updatedFiles.push("src/popup.html");
    }
  }

  const xcprojPath = join(
    rootDir,
    "safari",
    "Change My Host Inspector",
    "Change My Host Inspector.xcodeproj",
    "project.xcproj",
  );
  if (existsSync(xcprojPath)) {
    const nextXcproj = readFileSync(xcprojPath, "utf8")
      .replace(/"MARKETING_VERSION":\s*"[^"]+"/g, `"MARKETING_VERSION": "${clean}"`)
      .replace(/"CURRENT_PROJECT_VERSION":\s*"[^"]+"/g, `"CURRENT_PROJECT_VERSION": "${buildNum}"`);
    writeFileSync(xcprojPath, nextXcproj);
    updatedFiles.push("safari/.../project.xcproj");
  }

  return { version: clean, buildNumber: buildNum, updatedFiles };
}

const isCli =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isCli) {
  const targetVersion = process.argv[2];
  if (!targetVersion) {
    console.error("Usage: node scripts/bump-version.mjs <x.y.z>");
    process.exit(1);
  }
  const result = bumpExtensionVersion(targetVersion);
  console.log(
    `Bumped extension to v${result.version} (Safari build ${result.buildNumber}): ${result.updatedFiles.join(", ")}`,
  );
}
