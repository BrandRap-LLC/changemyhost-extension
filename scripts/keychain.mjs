import { execFileSync } from "node:child_process";

export const KEYCHAIN_SERVICE = "com.changemyhost.release";

export const STORE_SCHEMAS = {
  chrome: {
    label: "Chrome Web Store",
    dashboard: "https://chrome.google.com/webstore/devconsole",
    required: [
      { key: "CWS_CLIENT_ID", label: "Google OAuth Client ID", secret: false },
      { key: "CWS_CLIENT_SECRET", label: "Google OAuth Client Secret", secret: true },
      { key: "CWS_REFRESH_TOKEN", label: "Google OAuth Refresh Token", secret: true },
    ],
    optional: [
      {
        key: "CWS_EXTENSION_ID",
        label: "Chrome Extension ID",
        defaultValue: "fcnnmcdolgmhakofjldfaaiidnehinna",
        secret: false,
      },
    ],
  },
  firefox: {
    label: "Firefox Add-ons (AMO)",
    dashboard: "https://addons.mozilla.org/en-US/developers/addon/api/key/",
    required: [
      { key: "AMO_JWT_ISSUER", label: "AMO JWT Issuer (API key)", secret: false },
      { key: "AMO_JWT_SECRET", label: "AMO JWT Secret", secret: true },
    ],
    optional: [
      {
        key: "AMO_ADDON_ID",
        label: "Firefox Add-on ID / Slug",
        defaultValue: "site-inspector@changemyhost.com",
        secret: false,
      },
    ],
  },
  edge: {
    label: "Microsoft Edge Add-ons",
    dashboard: "https://partner.microsoft.com/dashboard/microsoftedge/overview",
    required: [
      { key: "EDGE_PRODUCT_ID", label: "Edge Product ID", secret: false },
      { key: "EDGE_CLIENT_ID", label: "Edge API Client ID", secret: false },
      { key: "EDGE_API_KEY", label: "Edge API Key", secret: true },
    ],
    optional: [],
  },
  safari: {
    label: "Safari / App Store Connect",
    dashboard: "https://appstoreconnect.apple.com/access/integrations/api",
    required: [
      { key: "ASC_KEY_ID", label: "App Store Connect Key ID", secret: false },
      { key: "ASC_ISSUER_ID", label: "App Store Connect Issuer ID", secret: false },
      { key: "ASC_KEY_P8_PATH", label: "Path to AuthKey_<KEYID>.p8 file", secret: false },
    ],
    optional: [],
  },
};

export function getSecret(account, service = KEYCHAIN_SERVICE) {
  if (process.platform !== "darwin") return process.env[account] || "";
  try {
    const out = execFileSync(
      "/usr/bin/security",
      ["find-generic-password", "-a", account, "-s", service, "-w"],
      { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" },
    );
    return out.trim();
  } catch {
    return "";
  }
}

export function setSecret(account, value, service = KEYCHAIN_SERVICE) {
  if (process.platform !== "darwin") {
    throw new Error("macOS Keychain (/usr/bin/security) is only available on macOS.");
  }
  const clean = String(value ?? "").trim();
  if (!clean) throw new Error(`Cannot store empty value for ${account}`);
  execFileSync(
    "/usr/bin/security",
    ["add-generic-password", "-U", "-a", account, "-s", service, "-w", clean],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
}

export function deleteSecret(account, service = KEYCHAIN_SERVICE) {
  if (process.platform !== "darwin") return false;
  try {
    execFileSync(
      "/usr/bin/security",
      ["delete-generic-password", "-a", account, "-s", service],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    return true;
  } catch {
    return false;
  }
}

export function getStoreCredentials(storeName) {
  const schema = STORE_SCHEMAS[storeName];
  if (!schema) throw new Error(`Unknown store: ${storeName}`);

  const values = {};
  const missing = [];
  for (const field of schema.required) {
    const val = getSecret(field.key);
    if (val) values[field.key] = val;
    else missing.push(field.key);
  }
  for (const field of schema.optional) {
    const val = getSecret(field.key) || field.defaultValue || "";
    values[field.key] = val;
  }

  return {
    store: storeName,
    label: schema.label,
    dashboard: schema.dashboard,
    ready: missing.length === 0,
    missing,
    values,
  };
}

export function getAllStoresStatus() {
  return Object.keys(STORE_SCHEMAS).map((name) => getStoreCredentials(name));
}
