import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bumpExtensionVersion, isValidSemver } from "./bump-version.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WEBSITE_ROOT = resolve(ROOT, "../changemyhost");

function parseCli(argv) {
  const opts = {
    version: "",
    headline: "",
    notes: "",
    dryRun: false,
    skipStores: false,
    skipGithubRelease: false,
    skipWebsite: false,
    allowDirty: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--skip-stores") opts.skipStores = true;
    else if (a === "--skip-github-release") opts.skipGithubRelease = true;
    else if (a === "--skip-website") opts.skipWebsite = true;
    else if (a === "--allow-dirty") opts.allowDirty = true;
    else if (a === "--headline" && argv[i + 1]) opts.headline = argv[++i];
    else if (a.startsWith("--headline=")) opts.headline = a.slice(11);
    else if (a === "--notes" && argv[i + 1]) opts.notes = argv[++i];
    else if (a.startsWith("--notes=")) opts.notes = a.slice(8);
    else if (!a.startsWith("-") && !opts.version) opts.version = a;
  }
  return opts;
}

function run(cmd, args, cwd = ROOT) {
  execFileSync(cmd, args, { cwd, stdio: "inherit" });
}

function runCapture(cmd, args, cwd = ROOT) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8" }).trim();
}

const opts = parseCli(process.argv.slice(2));
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const currentVersion = pkg.version;
const targetVersion = opts.version || currentVersion;

if (!isValidSemver(targetVersion)) {
  console.error(`Invalid version "${targetVersion}". Use X.Y.Z (e.g. 1.9.0).`);
  process.exit(1);
}

const dirtyStatus = runCapture("git", ["status", "--porcelain"], ROOT);
if (dirtyStatus && !opts.allowDirty && !opts.dryRun) {
  console.error(
    "Working tree has uncommitted changes. Commit first or pass --allow-dirty (or use --dry-run).\n" +
      dirtyStatus,
  );
  process.exit(1);
}

console.log(`\n=== Shipping Change My Host Extension v${targetVersion} (${opts.dryRun ? "DRY RUN" : "LIVE"}) ===\n`);

// This script pushes main. Run from another branch it would release code that main does not have.
const branch = runCapture("git", ["branch", "--show-current"]);
if (branch !== "main" && !opts.dryRun) {
  console.error(`Releases go out from main, but this is "${branch}". Merge first, or use --dry-run.`);
  process.exit(1);
}

console.log("1. Running tests (also checks syntax and builds the packages)...");
run("npm", ["test"]);

if (targetVersion !== currentVersion) {
  if (opts.dryRun) {
    console.log(`2. [dry-run] Would bump version from v${currentVersion} -> v${targetVersion}`);
  } else {
    console.log(`2. Bumping version v${currentVersion} -> v${targetVersion}...`);
    bumpExtensionVersion(targetVersion, ROOT);
  }
} else {
  console.log(`2. Keeping current version v${targetVersion}`);
}

console.log("3. Building the Chrome/Edge, Firefox and Safari packages...");
run("node", ["scripts/build.mjs"]);

const postBuildDirty = runCapture("git", ["status", "--porcelain"], ROOT);
if (opts.dryRun) {
  console.log("4. [dry-run] Skipping git commit/push.");
} else if (postBuildDirty) {
  console.log("4. Committing & pushing changemyhost-extension...");
  run("git", ["add", "package.json", "src/", "scripts/", "test/", "README.md", "STORE_LISTINGS.md", "safari", ".githooks"]);
  run("git", ["commit", "-m", `Release v${targetVersion}${opts.headline ? `: ${opts.headline}` : ""}`]);
  run("git", ["push", "origin", "main"]);
} else {
  console.log("4. Extension repo already clean — pushing origin main...");
  run("git", ["push", "origin", "main"]);
}

const tag = `v${targetVersion}`;
const chromeZip = join(ROOT, "dist", "changemyhost-chrome-edge.zip");
const firefoxZip = join(ROOT, "dist", "changemyhost-firefox.zip");

if (opts.skipGithubRelease) {
  console.log("5. Skipping GitHub Release (--skip-github-release).");
} else if (opts.dryRun) {
  console.log(`5. [dry-run] Would publish GitHub Release ${tag} with chrome & firefox ZIPs.`);
} else {
  console.log(`5. Publishing GitHub Release ${tag}...`);
  let releaseExists = false;
  try {
    execFileSync("gh", ["release", "view", tag], { cwd: ROOT, stdio: "pipe" });
    releaseExists = true;
  } catch {
    releaseExists = false;
  }
  const releaseNotes = opts.notes
    ? opts.notes.split("|").map((s) => `- ${s.trim()}`).join("\n")
    : opts.headline || `Change My Host — Site & Host Inspector ${tag}`;

  if (releaseExists) {
    run("gh", ["release", "upload", tag, chromeZip, firefoxZip, "--clobber"]);
  } else {
    run("gh", [
      "release",
      "create",
      tag,
      chromeZip,
      firefoxZip,
      "--title",
      opts.headline ? `${tag} — ${opts.headline}` : tag,
      "--notes",
      releaseNotes,
    ]);
  }
}

if (opts.skipStores) {
  console.log("6. Skipping browser store uploads (--skip-stores).");
} else {
  console.log("6. Uploading to browser extension stores (macOS Keychain)...");
  const pubArgs = ["scripts/publish-stores.mjs"];
  if (opts.dryRun) pubArgs.push("--dry-run");
  if (opts.notes) pubArgs.push(`--notes=${opts.notes.split("|").join("\n- ")}`);
  run("node", pubArgs);
}

const deployScript = join(WEBSITE_ROOT, "scripts", "deploy.mjs");
if (opts.skipWebsite) {
  console.log("7. Skipping website sync & deploy (--skip-website).");
} else if (!existsSync(deployScript)) {
  console.log(`7. Website deploy script not found at ${deployScript} — skipping.`);
} else {
  console.log("7. Syncing changemyhost.com & running post-deploy smoke test...");
  const deployArgs = ["scripts/deploy.mjs", "--sync-extension-version", targetVersion];
  if (opts.headline) deployArgs.push("--headline", opts.headline);
  if (opts.notes) deployArgs.push("--notes", opts.notes);
  if (opts.dryRun) deployArgs.push("--dry-run");
  run("node", deployArgs, WEBSITE_ROOT);
}

console.log(`\n✓ Ship pipeline complete for v${targetVersion}!`);
