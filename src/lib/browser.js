// The only module that talks to the extension APIs on behalf of both the popup and the background.

export const extApi = globalThis.browser ?? globalThis.chrome;

const PAGE_FILES = {
  forms: ["page/common.js", "page/forms.js"],
  tools: ["page/common.js", "page/tools.js"],
  scan: ["page/common.js", "page/tools.js", "page/scan.js"],
};

/**
 * Injects one of the page script groups and calls a method it registers.
 * Returns one result per frame reached. Throws when the browser does not allow access to the tab.
 */
async function callFrames(target, group, method, args) {
  await extApi.scripting.executeScript({ target, files: PAGE_FILES[group] });
  const results = await extApi.scripting.executeScript({
    target,
    func: (name, params) => globalThis.__cmh[name](...params),
    args: [method, args],
  });
  return results.map((r) => r.result).filter((r) => r !== undefined && r !== null);
}

/** Calls a page method in the tab's top frame and returns its result. */
export async function callPage(tabId, group, method, ...args) {
  return (await callFrames({ tabId }, group, method, args))[0] ?? null;
}

/** Runs fillForms or clearForms in every frame the extension may reach and adds up the results. */
export async function runOnForms(tabId, method, ...args) {
  let results;
  try {
    results = await callFrames({ tabId, allFrames: true }, "forms", method, args);
  } catch {
    // One frame that refuses scripts can fail the whole call, so fall back to the top frame.
    results = await callFrames({ tabId }, "forms", method, args);
  }
  return {
    count: results.reduce((sum, r) => sum + r.count, 0),
    foreignFrames: results.reduce((sum, r) => sum + r.foreignFrames, 0),
  };
}

/** Fills the field that has focus in one frame. */
export async function fillFocusedField(tabId, frameId, profile, options) {
  const target = { tabId, frameIds: [frameId ?? 0] };
  return (await callFrames(target, "forms", "fillFocusedField", [profile, options]))[0] ?? { filled: false, reason: "none" };
}

/**
 * Runs in the page's own world, where its globals live, so it must be fully self-contained.
 * Reads only: which libraries are present, tag IDs, and a bounded copy of dataLayer.
 */
function readPageGlobals(names) {
  const safe = (fn, fallback) => {
    try {
      return fn() ?? fallback;
    } catch {
      return fallback;
    }
  };
  const copy = (val, depth, seen) => {
    if (typeof val === "string") return val.length > 500 ? `${val.slice(0, 500)}…` : val;
    if (val === null || val === undefined) return null;
    if (typeof val === "number" || typeof val === "boolean") return val;
    if (typeof val === "function") return "[Function]";
    if (typeof val !== "object") return String(val);
    if (val instanceof Node) return `[${val.nodeName}]`;
    if (val === window) return "[Window]";
    if (seen.has(val)) return "[Circular]";
    if (depth >= 4) return Array.isArray(val) ? "[Array]" : "[Object]";
    seen.add(val);
    if (Array.isArray(val)) return val.slice(0, 25).map((v) => copy(v, depth + 1, seen));
    const out = {};
    for (const key of Object.keys(val).slice(0, 30)) out[key] = safe(() => copy(val[key], depth + 1, seen), null);
    return out;
  };
  // <form id="analytics"> creates window.analytics, which is not a library.
  const present = (key) => {
    const val = window[key];
    return Boolean(val) && !(val instanceof Element) && !(val instanceof HTMLCollection) && val.window !== val;
  };
  const list = (fn) => safe(() => [...fn()].map(String), []);

  const hints = new Set();
  for (const el of [...document.querySelectorAll("body, body > *, body > * > *")].slice(0, 300)) {
    for (const key of safe(() => Object.getOwnPropertyNames(el), [])) {
      if (/^(?:__react|_reactRoot)/.test(key)) hints.add("react");
      else if (key === "__vue__" || key === "__vue_app__") hints.add("vue");
    }
  }

  return {
    globals: names.filter((key) => safe(() => present(key), false)),
    hints: [...hints],
    runtime: {
      gtmIds: list(() => Object.keys(window.google_tag_manager || {}).filter((k) => /^(?:GTM|G|AW|DC)-/.test(k))),
      metaPixelIds: list(() => (window.fbq?.getState?.()?.pixels || []).map((p) => p.id)),
      tiktokIds: list(() => Object.keys(window.ttq?._i || {})),
      linkedinIds: list(() => [window._linkedin_partner_id, ...(window._linkedin_data_partner_ids || [])].filter(Boolean)),
      pinterestIds: list(() => [window.pintrk?.tagId].filter(Boolean)),
      cmps: Object.entries({
        OneTrust: "OneTrust",
        Cookiebot: "Cookiebot",
        cookieyes: "CookieYes",
        UC_UI: "Usercentrics",
        complianz: "Complianz",
        axeptioSettings: "Axeptio",
        Osano: "Osano",
      })
        .filter(([key]) => safe(() => present(key), false))
        .map(([, name]) => name),
    },
    dataLayer: safe(
      () => (Array.isArray(window.dataLayer) ? window.dataLayer.slice(0, 100).map((item) => copy(item, 0, new WeakSet())) : []),
      [],
    ),
  };
}

const GLOBAL_NAMES = [
  "__NEXT_DATA__", "__NUXT__", "__remixContext", "React", "Vue", "ng", "Shopify", "jQuery", "Alpine", "htmx",
  "gsap", "zE", "google_tag_manager", "fbq", "posthog", "plausible", "fathom", "hj", "clarity", "analytics",
  "mixpanel", "Stripe", "turnstile", "grecaptcha", "Intercom", "klaviyo", "__SENTRY__", "$crisp", "Calendly", "Cal",
];

/** Scans the open page. Resolves with raw data for lib/live.js. */
export async function scanTab(tabId) {
  const [page, main] = await Promise.all([
    callPage(tabId, "scan", "scanPage"),
    extApi.scripting
      .executeScript({ target: { tabId }, world: "MAIN", func: readPageGlobals, args: [GLOBAL_NAMES] })
      .then((res) => res[0]?.result)
      .catch(() => null),
  ]);
  return page && { ...page, main: main ?? { globals: [], hints: [], runtime: {}, dataLayer: [] } };
}
