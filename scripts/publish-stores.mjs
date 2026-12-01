import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getStoreCredentials } from "./keychain.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function toBase64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Generates an HS256 JWT token for Mozilla AMO Add-ons API v5.
 */
export function createAmoJwt(issuer, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!issuer || !secret) {
    throw new Error("AMO_JWT_ISSUER and AMO_JWT_SECRET are required to sign an AMO JWT.");
  }
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = toBase64Url(
    JSON.stringify({
      iss: issuer,
      jti: randomUUID(),
      iat: nowSec,
      exp: nowSec + 180,
    }),
  );
  const sig = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${payload}.${sig}`;
}

async function readJsonOrText(res) {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    return txt;
  }
}

async function publishChrome(creds, version, dryRun) {
  const zipPath = join(ROOT, "dist", "changemyhost-chrome-edge.zip");
  const itemId = creds.values.CWS_EXTENSION_ID || "fcnnmcdolgmhakofjldfaaiidnehinna";
  if (dryRun) {
    return `[dry-run] Would exchange OAuth token, upload ${zipPath} to Chrome Web Store item ${itemId}, and submit v${version} for review.`;
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.values.CWS_CLIENT_ID,
      client_secret: creds.values.CWS_CLIENT_SECRET,
      refresh_token: creds.values.CWS_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const tokenData = await readJsonOrText(tokenRes);
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error(`CWS OAuth failed (${tokenRes.status}): ${JSON.stringify(tokenData)}`);
  }

  const zipBytes = readFileSync(zipPath);
  const uploadRes = await fetch(
    `https://www.googleapis.com/upload/chromewebstore/v1.1/items/${encodeURIComponent(itemId)}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "x-goog-api-version": "2",
        "Content-Type": "application/zip",
      },
      body: zipBytes,
    },
  );
  const uploadData = await readJsonOrText(uploadRes);
  if (!uploadRes.ok || uploadData?.uploadState === "FAILURE") {
    throw new Error(`CWS upload failed (${uploadRes.status}): ${JSON.stringify(uploadData)}`);
  }

  const pubRes = await fetch(
    `https://www.googleapis.com/chromewebstore/v1.1/items/${encodeURIComponent(itemId)}/publish`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "x-goog-api-version": "2",
        "Content-Length": "0",
      },
    },
  );
  const pubData = await readJsonOrText(pubRes);
  if (!pubRes.ok) {
    throw new Error(`CWS publish failed (${pubRes.status}): ${JSON.stringify(pubData)}`);
  }
  return `Uploaded & submitted v${version} to Chrome Web Store (${itemId}): ${JSON.stringify(pubData?.status || "OK")}`;
}

async function publishFirefox(creds, version, notes, dryRun) {
  const zipPath = join(ROOT, "dist", "changemyhost-firefox.zip");
  const addonId = creds.values.AMO_ADDON_ID || "site-inspector@changemyhost.com";
  if (dryRun) {
    return `[dry-run] Would sign AMO JWT, upload ${zipPath} (${addonId}), poll validation, and create listed version ${version}.`;
  }

  const authHeader = () =>
    `JWT ${createAmoJwt(creds.values.AMO_JWT_ISSUER, creds.values.AMO_JWT_SECRET)}`;

  const form = new FormData();
  form.append(
    "upload",
    new Blob([readFileSync(zipPath)], { type: "application/zip" }),
    "changemyhost-firefox.zip",
  );
  form.append("channel", "listed");

  const uploadRes = await fetch("https://addons.mozilla.org/api/v5/addons/upload/", {
    method: "POST",
    headers: { Authorization: authHeader() },
    body: form,
  });
  const uploadData = await readJsonOrText(uploadRes);
  if (!uploadRes.ok || !uploadData?.uuid) {
    throw new Error(`AMO upload failed (${uploadRes.status}): ${JSON.stringify(uploadData)}`);
  }

  let validated = false;
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 3000));
    const pollRes = await fetch(
      `https://addons.mozilla.org/api/v5/addons/upload/${encodeURIComponent(uploadData.uuid)}/`,
      { headers: { Authorization: authHeader() } },
    );
    const pollData = await readJsonOrText(pollRes);
    if (pollData?.processed) {
      if (!pollData.valid) {
        throw new Error(`AMO validation failed: ${JSON.stringify(pollData.validation)}`);
      }
      validated = true;
      break;
    }
  }
  if (!validated) {
    throw new Error("Timed out waiting for Mozilla AMO validation (60s).");
  }

  const verRes = await fetch(
    `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(addonId)}/versions/`,
    {
      method: "POST",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        upload: uploadData.uuid,
        release_notes: { "en-US": notes || `Release v${version}` },
      }),
    },
  );
  const verData = await readJsonOrText(verRes);
  if (!verRes.ok) {
    throw new Error(`AMO version creation failed (${verRes.status}): ${JSON.stringify(verData)}`);
  }
  return `Submitted v${version} to Firefox AMO (${verData?.version || version})`;
}

async function publishEdge(creds, version, notes, dryRun) {
  const zipPath = join(ROOT, "dist", "changemyhost-chrome-edge.zip");
  const productId = creds.values.EDGE_PRODUCT_ID;
  if (dryRun) {
    return `[dry-run] Would upload ${zipPath} to Edge Add-ons product ${productId} and submit v${version}.`;
  }

  const baseHeaders = {
    Authorization: `ApiKey ${creds.values.EDGE_API_KEY}`,
    "X-ClientID": creds.values.EDGE_CLIENT_ID,
  };
  const uploadRes = await fetch(
    `https://api.addons.microsoftedge.microsoft.com/v1/products/${encodeURIComponent(productId)}/submissions/draft/package`,
    {
      method: "POST",
      headers: { ...baseHeaders, "Content-Type": "application/zip" },
      body: readFileSync(zipPath),
    },
  );
  if (!uploadRes.ok) {
    throw new Error(`Edge package upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }
  const opId = uploadRes.headers.get("Location");
  if (opId) {
    for (let i = 0; i < 15; i += 1) {
      await new Promise((r) => setTimeout(r, 2500));
      const statusRes = await fetch(
        `https://api.addons.microsoftedge.microsoft.com/v1/products/${encodeURIComponent(productId)}/submissions/draft/package/operations/${encodeURIComponent(opId)}`,
        { headers: baseHeaders },
      );
      const statusData = await readJsonOrText(statusRes);
      if (statusData?.status === "Succeeded") break;
      if (statusData?.status === "Failed") {
        throw new Error(`Edge package processing failed: ${JSON.stringify(statusData)}`);
      }
    }
  }

  const subRes = await fetch(
    `https://api.addons.microsoftedge.microsoft.com/v1/products/${encodeURIComponent(productId)}/submissions`,
    {
      method: "POST",
      headers: { ...baseHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ notes: notes || `Release v${version}` }),
    },
  );
  if (!subRes.ok) {
    throw new Error(`Edge publish submission failed (${subRes.status}): ${await subRes.text()}`);
  }
  return `Submitted v${version} to Microsoft Edge Add-ons (${productId})`;
}

async function publishSafari(creds, version, dryRun) {
  const projectPath = join(
    ROOT,
    "safari",
    "Change My Host Inspector",
    "Change My Host Inspector.xcodeproj",
  );
  const p8Path = creds.values.ASC_KEY_P8_PATH;
  if (!existsSync(projectPath)) {
    throw new Error(`Safari Xcode project missing at ${projectPath}`);
  }
  if (!dryRun && !existsSync(p8Path)) {
    throw new Error(`App Store Connect .p8 key file not found at: ${p8Path}`);
  }

  if (dryRun) {
    return `[dry-run] Would archive Safari Xcode scheme "Change My Host Inspector" and upload v${version} to App Store Connect (Key ID ${creds.values.ASC_KEY_ID}).`;
  }

  try {
    execFileSync("xcodebuild", ["-version"], { stdio: "pipe", timeout: 5000 });
  } catch {
    return "Skipped Safari upload: Xcode CLI / license not ready on this host (run: sudo xcodebuild -license accept).";
  }

  const buildRoot = join(ROOT, "dist", "safari-build");
  const archivePath = join(buildRoot, "CMH.xcarchive");
  const exportDir = join(buildRoot, "export");
  const tempDir = mkdtempSync(join(tmpdir(), "cmh-export-"));
  const plistPath = join(tempDir, "ExportOptions.plist");

  rmSync(buildRoot, { recursive: true, force: true });

  writeFileSync(
    plistPath,
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>destination</key>
  <string>upload</string>
  <key>teamID</key>
  <string>3YL64932WU</string>
  <key>signingStyle</key>
  <string>automatic</string>
</dict>
</plist>
`,
  );

  try {
    execFileSync(
      "xcodebuild",
      [
        "-project",
        projectPath,
        "-scheme",
        "Change My Host Inspector",
        "-configuration",
        "Release",
        "-destination",
        "generic/platform=macOS",
        "-archivePath",
        archivePath,
        "archive",
      ],
      { stdio: "inherit" },
    );

    execFileSync(
      "xcodebuild",
      [
        "-exportArchive",
        "-archivePath",
        archivePath,
        "-exportOptionsPlist",
        plistPath,
        "-exportPath",
        exportDir,
        "-allowProvisioningUpdates",
        "-authenticationKeyPath",
        p8Path,
        "-authenticationKeyID",
        creds.values.ASC_KEY_ID,
        "-authenticationKeyIssuerID",
        creds.values.ASC_ISSUER_ID,
      ],
      { stdio: "inherit" },
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  return `Archived & uploaded Safari v${version} to App Store Connect.`;
}

function parseArgs(argv) {
  const flags = {
    dryRun: false,
    only: null,
    skip: new Set(),
    notes: "",
  };
  for (const arg of argv) {
    if (arg === "--dry-run") flags.dryRun = true;
    else if (arg.startsWith("--only=")) {
      flags.only = new Set(arg.slice(7).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
    } else if (arg.startsWith("--skip=")) {
      for (const s of arg.slice(7).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)) {
        flags.skip.add(s);
      }
    } else if (arg.startsWith("--notes=")) {
      flags.notes = arg.slice(8);
    }
  }
  return flags;
}

const isCli =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isCli) {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const version = pkg.version;
  const flags = parseArgs(process.argv.slice(2));
  const targetStores = ["chrome", "firefox", "edge", "safari"].filter(
    (s) => (!flags.only || flags.only.has(s)) && !flags.skip.has(s),
  );

  console.log(`\nPublishing Change My Host v${version} to stores (${flags.dryRun ? "DRY RUN" : "LIVE"})...\n`);
  let hadFailure = false;

  for (const store of targetStores) {
    const creds = getStoreCredentials(store);
    if (!creds.ready) {
      console.log(`  ○ ${creds.label}: skipped (missing Keychain keys: ${creds.missing.join(", ")})`);
      console.log(`    ↳ Run: npm run setup-secrets -- ${store}`);
      continue;
    }

    try {
      let msg = "";
      if (store === "chrome") msg = await publishChrome(creds, version, flags.dryRun);
      else if (store === "firefox") msg = await publishFirefox(creds, version, flags.notes, flags.dryRun);
      else if (store === "edge") msg = await publishEdge(creds, version, flags.notes, flags.dryRun);
      else if (store === "safari") msg = await publishSafari(creds, version, flags.dryRun);
      console.log(`  ✓ ${creds.label}: ${msg}`);
    } catch (err) {
      hadFailure = true;
      console.error(`  ✗ ${creds.label}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (hadFailure) process.exit(1);
}
