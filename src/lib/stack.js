import { addUnique } from "./util.js";

/**
 * Extracts WordPress theme, plugin slugs, and mixed-content count from the assets a page loads.
 * Pass loaded assets only: a plain <link rel="profile" href="http://…"> is not mixed content.
 */
export function parseWpAssetsFromUrls(urls, pageProtocol = "") {
  if (!Array.isArray(urls)) return { wpTheme: null, wpPlugins: [], mixedContentCount: 0 };
  let wpTheme = null;
  const plugins = new Set();
  const isHttpsPage = pageProtocol === "https:";
  let mixedContentCount = 0;

  for (const raw of urls) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (isHttpsPage && /^http:\/\//i.test(trimmed)) {
      mixedContentCount += 1;
    }
    if (!wpTheme) {
      const tm = trimmed.match(/\/wp-content\/themes\/([a-z0-9_-]+)/i);
      if (tm?.[1]) wpTheme = tm[1];
    }
    const pm = trimmed.match(/\/wp-content\/plugins\/([a-z0-9_-]+)/i);
    if (pm?.[1] && plugins.size < 12) {
      plugins.add(pm[1]);
    }
  }

  return { wpTheme, wpPlugins: [...plugins], mixedContentCount };
}

/**
 * Detects frontend frameworks, CMS platforms, analytics/pixels, and common SaaS integrations
 * from a live page DOM snapshot without fetching any external third-party hosts.
 */
export function detectTechAndPixels(snapshot = {}) {
  const urls = Array.isArray(snapshot?.urls) ? snapshot.urls : [];
  const globals = new Set(Array.isArray(snapshot?.globals) ? snapshot.globals : []);
  const hints = new Set(Array.isArray(snapshot?.htmlHints) ? snapshot.htmlHints : []);
  const gen = String(snapshot?.metaGenerator || "").toLowerCase();
  const joined = urls.join("\n");

  const frameworks = [];
  const analytics = [];
  const services = [];

  if (globals.has("__NEXT_DATA__") || /\/_next\/static\//i.test(joined) || hints.has("next")) addUnique(frameworks, "Next.js");
  if (globals.has("__NUXT__") || /\/_nuxt\//i.test(joined)) addUnique(frameworks, "Nuxt");
  if (/astro/i.test(gen) || /\/_astro\//i.test(joined) || hints.has("astro")) addUnique(frameworks, "Astro");
  if (globals.has("__remixContext")) addUnique(frameworks, "Remix");
  if (globals.has("React") || hints.has("react") || frameworks.includes("Next.js") || frameworks.includes("Remix")) addUnique(frameworks, "React");
  if (globals.has("Vue") || hints.has("vue") || frameworks.includes("Nuxt")) addUnique(frameworks, "Vue");
  if (hints.has("svelte") || /svelte/i.test(joined)) addUnique(frameworks, "Svelte");
  if (hints.has("ng") || globals.has("ng")) addUnique(frameworks, "Angular");
  if (/wordpress/i.test(gen) || /\/wp-content\//i.test(joined) || /\/wp-includes\//i.test(joined)) addUnique(frameworks, "WordPress");
  if (/woocommerce/i.test(gen) || /\/wp-content\/plugins\/woocommerce\//i.test(joined) || hints.has("woocommerce")) addUnique(frameworks, "WooCommerce");
  if (/\/wp-content\/plugins\/elementor\//i.test(joined) || hints.has("elementor")) addUnique(frameworks, "Elementor");
  if (/\/themes\/Divi\//i.test(joined)) addUnique(frameworks, "Divi");
  if (/\/wp-content\/plugins\/wp-rocket\//i.test(joined) || /wp-rocket/i.test(joined)) addUnique(frameworks, "WP Rocket");
  if (/yoast/i.test(gen) || /yoast/i.test(joined)) addUnique(frameworks, "Yoast SEO");
  if (/rank-math/i.test(gen) || /rank-math/i.test(joined)) addUnique(frameworks, "Rank Math");
  if (/litespeed/i.test(joined)) addUnique(frameworks, "LiteSpeed Cache");
  if (globals.has("Shopify") || /cdn\.shopify\.com/i.test(joined)) addUnique(frameworks, "Shopify");
  if (/webflow/i.test(gen) || hints.has("webflow") || /website-files\.com/i.test(joined)) addUnique(frameworks, "Webflow");
  if (/wix\.com/i.test(gen) || /static\.wixstatic\.com/i.test(joined)) addUnique(frameworks, "Wix");
  if (/squarespace/i.test(gen) || /squarespace\.com/i.test(joined)) addUnique(frameworks, "Squarespace");
  if (hints.has("tailwind") || /tailwind/i.test(joined)) addUnique(frameworks, "Tailwind CSS");
  if (/bootstrap(\.min)?\.(css|js)/i.test(joined)) addUnique(frameworks, "Bootstrap");
  if (globals.has("Alpine") || hints.has("alpine") || /alpinejs/i.test(joined)) addUnique(frameworks, "Alpine.js");
  if (globals.has("htmx") || hints.has("htmx") || /htmx\.org/i.test(joined)) addUnique(frameworks, "HTMX");
  if (globals.has("gsap") || /gsap(\.min)?\.js/i.test(joined)) addUnique(frameworks, "GSAP");
  if (globals.has("jQuery") || /jquery([.-]\d|\b)/i.test(joined)) addUnique(frameworks, "jQuery");
  if (/fonts\.googleapis\.com/i.test(joined)) addUnique(frameworks, "Google Fonts");
  if (/use\.typekit\.net/i.test(joined)) addUnique(frameworks, "Adobe Fonts");
  if (/fontawesome|font-awesome|kit\.fontawesome\.com/i.test(joined)) addUnique(frameworks, "Font Awesome");

  const gtmMatch = joined.match(/GTM-[A-Z0-9]{4,10}/);
  if (gtmMatch || /googletagmanager\.com\/gtm\.js/i.test(joined) || globals.has("google_tag_manager")) {
    addUnique(analytics, gtmMatch ? `Google Tag Manager (${gtmMatch[0]})` : "Google Tag Manager");
  }
  const ga4Match = joined.match(/\bG-[A-Z0-9]{6,12}\b/);
  if (ga4Match || /googletagmanager\.com\/gtag\/js|google-analytics\.com/i.test(joined)) {
    addUnique(analytics, ga4Match ? `GA4 (${ga4Match[0]})` : "GA4");
  }
  if (/connect\.facebook\.net\/.*fbevents\.js/i.test(joined) || globals.has("fbq")) addUnique(analytics, "Meta Pixel");
  if (/posthog\.com|i\.posthog\.com/i.test(joined) || globals.has("posthog")) addUnique(analytics, "PostHog");
  if (/plausible\.io\/js\//i.test(joined) || globals.has("plausible")) addUnique(analytics, "Plausible");
  if (/cdn\.usefathom\.com/i.test(joined) || globals.has("fathom")) addUnique(analytics, "Fathom");
  if (/static\.hotjar\.com/i.test(joined) || globals.has("hj")) addUnique(analytics, "Hotjar");
  if (/clarity\.ms\/tag\//i.test(joined) || globals.has("clarity")) addUnique(analytics, "Microsoft Clarity");
  if (/static\.cloudflareinsights\.com/i.test(joined)) addUnique(analytics, "Cloudflare Insights");
  if (/cdn\.segment\.com/i.test(joined) || globals.has("analytics")) addUnique(analytics, "Segment");
  if (/cdn\.mxpnl\.com|mixpanel/i.test(joined) || globals.has("mixpanel")) addUnique(analytics, "Mixpanel");

  if (/js\.stripe\.com/i.test(joined) || globals.has("Stripe")) addUnique(services, "Stripe");
  if (/challenges\.cloudflare\.com\/turnstile/i.test(joined) || globals.has("turnstile")) addUnique(services, "Cloudflare Turnstile");
  if (/google\.com\/recaptcha|gstatic\.com\/recaptcha/i.test(joined) || globals.has("grecaptcha")) addUnique(services, "reCAPTCHA");
  if (/js\.hs-scripts\.com|hsforms\.net/i.test(joined)) addUnique(services, "HubSpot");
  if (/widget\.intercom\.io/i.test(joined) || globals.has("Intercom")) addUnique(services, "Intercom");
  if (/static\.klaviyo\.com/i.test(joined) || globals.has("klaviyo")) addUnique(services, "Klaviyo");
  if (/browser\.sentry-cdn\.com|sentry\.io/i.test(joined) || globals.has("__SENTRY__")) addUnique(services, "Sentry");
  if (/client\.crisp\.chat/i.test(joined) || globals.has("$crisp")) addUnique(services, "Crisp");
  if (/static\.zdassets\.com|zendesk/i.test(joined) || globals.has("zE")) addUnique(services, "Zendesk");
  if (/chimpstatic\.com|list-manage\.com/i.test(joined)) addUnique(services, "Mailchimp");
  if (/embed\.typeform\.com/i.test(joined)) addUnique(services, "Typeform");
  if (/assets\.calendly\.com/i.test(joined) || globals.has("Calendly")) addUnique(services, "Calendly");
  if (/app\.cal\.com|cal\.com\/embed/i.test(joined) || globals.has("Cal")) addUnique(services, "Cal.com");

  return { frameworks, analytics, services };
}

function collectMatches(text, regex, out) {
  if (!text) return;
  for (const m of text.match(regex) || []) addUnique(out, m);
}

function collectCaptureMatches(text, regex, out) {
  if (!text) return;
  const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) addUnique(out, m[1]);
  }
}

function isStandardGoogleTrackingHost(hostname) {
  const h = (hostname || "").toLowerCase();
  return (
    h === "googletagmanager.com" ||
    h.endsWith(".googletagmanager.com") ||
    h === "google-analytics.com" ||
    h.endsWith(".google-analytics.com") ||
    h === "googleadservices.com" ||
    h.endsWith(".googleadservices.com")
  );
}

const CONSENT_SIGNALS = ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"];

/**
 * Parses MAIN-world tracking signals: Google tag IDs, sGTM endpoints, paid pixels,
 * CMPs, window.dataLayer events, Consent Mode v2 state, and tracking QA issues.
 */
export function analyzeTracking(input = {}) {
  const urls = Array.isArray(input.urls) ? input.urls : [];
  const resourceUrls = Array.isArray(input.resourceUrls) ? input.resourceUrls : [];
  const gtmScriptUrls = Array.isArray(input.gtmScriptUrls) ? input.gtmScriptUrls : [];
  const inlineText = typeof input.inlineText === "string" ? input.inlineText : "";
  const dataLayer = Array.isArray(input.dataLayer) ? input.dataLayer : [];
  const runtime = input.runtime && typeof input.runtime === "object" ? input.runtime : {};

  const allUrls = [...urls, ...resourceUrls, ...gtmScriptUrls].filter((u) => typeof u === "string");
  const urlText = allUrls.join("\n");
  const combinedText = `${urlText}\n${inlineText}`;

  const gtmIds = [];
  for (const id of runtime.gtmIds || []) if (/^GTM-[A-Z0-9]{4,12}$/.test(id)) addUnique(gtmIds, id);
  collectMatches(combinedText, /\bGTM-[A-Z0-9]{4,12}\b/g, gtmIds);

  let gtmLoadCount = 0;
  for (const src of gtmScriptUrls) {
    if (typeof src === "string" && /gtm\.js\?id=GTM-/i.test(src)) gtmLoadCount += 1;
  }
  if (!gtmScriptUrls.length) {
    const seenRes = new Set();
    for (const u of allUrls) {
      if (/gtm\.js\?id=GTM-/i.test(u) && !seenRes.has(u)) {
        seenRes.add(u);
        gtmLoadCount += 1;
      }
    }
  }

  const sgtmHosts = [];
  for (const u of [...gtmScriptUrls, ...resourceUrls, ...urls]) {
    if (typeof u !== "string" || !/gtm\.js\?id=GTM-|\/g\/collect\b/i.test(u)) continue;
    try {
      const host = new URL(u).hostname.toLowerCase();
      if (host && !isStandardGoogleTrackingHost(host)) addUnique(sgtmHosts, host);
    } catch {
      // Ignore malformed URLs.
    }
  }

  const ga4Ids = [];
  const googleAdsIds = [];
  const floodlightIds = [];
  for (const id of runtime.gtmIds || []) {
    if (/^G-[A-Z0-9]{6,12}$/.test(id)) addUnique(ga4Ids, id);
    else if (/^AW-\d{6,12}$/.test(id)) addUnique(googleAdsIds, id);
    else if (/^DC-\d{5,12}$/.test(id)) addUnique(floodlightIds, id);
  }
  collectMatches(combinedText, /\bG-[A-Z0-9]{6,12}\b/g, ga4Ids);
  collectMatches(combinedText, /\bAW-\d{6,12}\b/g, googleAdsIds);
  collectMatches(combinedText, /\bDC-\d{5,12}\b/g, floodlightIds);

  const legacyUaIds = [];
  collectMatches(combinedText, /\bUA-\d{4,12}-\d{1,4}\b/g, legacyUaIds);

  const metaPixelIds = [];
  for (const id of runtime.metaPixelIds || []) if (/^\d{10,20}$/.test(String(id))) addUnique(metaPixelIds, String(id));
  collectCaptureMatches(urlText, /facebook\.com\/tr\/?\?[^#\n]*?\bid=(\d{10,20})/i, metaPixelIds);
  collectCaptureMatches(inlineText, /fbq\s*\(\s*['"]init['"]\s*,\s*['"](\d{10,20})['"]/i, metaPixelIds);

  const tiktokIds = [];
  for (const id of runtime.tiktokIds || []) if (id) addUnique(tiktokIds, String(id));
  collectCaptureMatches(urlText, /analytics\.tiktok\.com\/[^#\n]*?[?&]sdkid=([A-Z0-9]{10,30})/i, tiktokIds);
  collectCaptureMatches(inlineText, /ttq\.load\s*\(\s*['"]([A-Z0-9]{10,30})['"]/i, tiktokIds);

  const linkedinIds = [];
  for (const id of runtime.linkedinIds || []) if (/^\d{4,12}$/.test(String(id))) addUnique(linkedinIds, String(id));
  collectCaptureMatches(urlText, /px\.ads\.linkedin\.com\/[^#\n]*?[?&]pid=(\d{4,12})/i, linkedinIds);
  collectCaptureMatches(inlineText, /_linkedin_partner_id\s*=\s*['"]?(\d{4,12})['"]?/i, linkedinIds);

  const bingIds = [];
  collectCaptureMatches(urlText, /bat\.bing\.com\/[^#\n]*?[?&]ti=(\d{6,12})/i, bingIds);

  const pinterestIds = [];
  for (const id of runtime.pinterestIds || []) if (/^\d{8,16}$/.test(String(id))) addUnique(pinterestIds, String(id));
  collectCaptureMatches(urlText, /ct\.pinterest\.com\/[^#\n]*?[?&]tid=(\d{8,16})/i, pinterestIds);
  collectCaptureMatches(inlineText, /pintrk\s*\(\s*['"]load['"]\s*,\s*['"](\d{8,16})['"]/i, pinterestIds);

  const redditIds = [];
  collectCaptureMatches(urlText, /alb\.reddit\.com\/[^#\n]*?[?&]id=(t2_[a-z0-9]+|[a-z0-9_-]{6,32})/i, redditIds);
  collectCaptureMatches(inlineText, /rdt\s*\(\s*['"]init['"]\s*,\s*['"]([a-z0-9_-]{6,32})['"]/i, redditIds);

  const snapchatIds = [];
  collectCaptureMatches(inlineText, /snaptr\s*\(\s*['"]init['"]\s*,\s*['"]([a-f0-9-]{8,40})['"]/i, snapchatIds);

  const xIds = [];
  collectCaptureMatches(urlText, /analytics\.twitter\.com\/[^#\n]*?[?&]txn_id=([a-z0-9]{4,16})|t\.co\/i\/adsct\?[^#\n]*?txn_id=([a-z0-9]{4,16})/i, xIds);
  collectCaptureMatches(inlineText, /twq\s*\(\s*['"](?:init|config)['"]\s*,\s*['"]([a-z0-9]{4,16})['"]/i, xIds);

  const cmps = [];
  for (const c of runtime.cmps || []) addUnique(cmps, c);
  if (/cdn\.cookielaw\.org|optanon/i.test(urlText)) addUnique(cmps, "OneTrust");
  if (/consent\.cookiebot\.com/i.test(urlText)) addUnique(cmps, "Cookiebot");
  if (/cdn-cookieyes\.com/i.test(urlText)) addUnique(cmps, "CookieYes");
  if (/complianz/i.test(urlText)) addUnique(cmps, "Complianz");
  if (/app\.termly\.io/i.test(urlText)) addUnique(cmps, "Termly");
  if (/usercentrics\.eu/i.test(urlText)) addUnique(cmps, "Usercentrics");
  if (/static\.axept\.io/i.test(urlText)) addUnique(cmps, "Axeptio");
  if (/cmp\.osano\.com/i.test(urlText)) addUnique(cmps, "Osano");
  if (/klaro/i.test(urlText)) addUnique(cmps, "Klaro");

  const events = [];
  const consentState = {
    ad_storage: null,
    analytics_storage: null,
    ad_user_data: null,
    ad_personalization: null,
  };
  for (const item of dataLayer) {
    if (!item || typeof item !== "object") continue;
    if (Array.isArray(item)) {
      if (item[0] === "consent" && (item[1] === "default" || item[1] === "update") && item[2] && typeof item[2] === "object") {
        for (const sig of CONSENT_SIGNALS) {
          if (item[2][sig] === "granted" || item[2][sig] === "denied") consentState[sig] = item[2][sig];
        }
      }
      continue;
    }
    if (typeof item.event === "string" && item.event.trim() && events.length < 25) {
      addUnique(events, item.event.trim());
    }
    if (item["0"] === "consent" && (item["1"] === "default" || item["1"] === "update") && item["2"] && typeof item["2"] === "object") {
      for (const sig of CONSENT_SIGNALS) {
        if (item["2"][sig] === "granted" || item["2"][sig] === "denied") consentState[sig] = item["2"][sig];
      }
    } else {
      for (const sig of CONSENT_SIGNALS) {
        if (item[sig] === "granted" || item[sig] === "denied") consentState[sig] = item[sig];
      }
    }
  }

  const detectedConsent = CONSENT_SIGNALS.some((s) => consentState[s] !== null);
  const v2Complete = CONSENT_SIGNALS.every((s) => consentState[s] !== null);
  const consentMode = { ...consentState, detected: detectedConsent, v2Complete };

  const qaIssues = [];
  if (legacyUaIds.length > 0) {
    qaIssues.push({
      id: "legacy-ua",
      label: "Legacy UA tag",
      points: 5,
      text: `Legacy Universal Analytics (${legacyUaIds.join(", ")}) is still firing — sunset by Google.`,
    });
  }
  if (gtmIds.length > 1 || (gtmIds.length >= 1 && gtmLoadCount > gtmIds.length)) {
    qaIssues.push({
      id: "duplicate-gtm",
      label: "Duplicate GTM",
      points: 5,
      text: `Duplicate GTM container load (${gtmIds.join(", ")}) — risks double-counted events.`,
    });
  }
  if ((gtmIds.length > 0 || ga4Ids.length > 0 || googleAdsIds.length > 0) && !v2Complete) {
    qaIssues.push({
      id: "missing-consent-v2",
      label: "Missing Consent Mode v2",
      points: 5,
      text: "Google tags detected without full Consent Mode v2 (missing ad_user_data / ad_personalization).",
    });
  }
  if (gtmIds.length > 0 && dataLayer.length === 0) {
    qaIssues.push({
      id: "empty-datalayer",
      label: "Empty dataLayer",
      points: 5,
      text: "GTM container loaded but window.dataLayer is empty or blocked.",
    });
  }

  return {
    gtmIds,
    sgtmHosts,
    ga4Ids,
    googleAdsIds,
    floodlightIds,
    legacyUaIds,
    metaPixelIds,
    tiktokIds,
    linkedinIds,
    bingIds,
    pinterestIds,
    redditIds,
    snapchatIds,
    xIds,
    cmps,
    dataLayerCount: dataLayer.length,
    events,
    consentMode,
    qaIssues,
    dataLayerPreview: dataLayer.slice(0, 100),
  };
}

/**
 * Converts CSS rgb()/rgba() or #hex colors into normalized 6-char hex; returns "" for transparent.
 */
export function rgbToHex(color) {
  if (!color || typeof color !== "string") return "";
  const trimmed = color.trim().toLowerCase();
  if (trimmed === "transparent") return "";
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  const m = trimmed.match(/^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);
  if (!m) return "";
  if (m[4] !== undefined && Number(m[4]) === 0) return "";
  const hex = [m[1], m[2], m[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}

/**
 * Deduplicates primary font families by role and normalizes top hex color swatches.
 */
export function analyzeTypographyAndColors(design = {}) {
  const fonts = [];
  const seenFont = new Set();
  for (const f of Array.isArray(design?.fonts) ? design.fonts : []) {
    const primary = String(f?.family || "").split(",")[0].replace(/["']/g, "").trim();
    if (!primary) continue;
    const role = String(f?.role || "Text");
    const size = String(f?.size || "");
    const weight = String(f?.weight || "");
    const key = `${role}:${primary}:${size}`;
    if (seenFont.has(key)) continue;
    seenFont.add(key);
    fonts.push({ role, family: primary, size, weight });
    if (fonts.length >= 6) break;
  }

  const colors = [];
  for (const raw of Array.isArray(design?.colors) ? design.colors : []) {
    const hex = rgbToHex(raw);
    if (hex) addUnique(colors, hex);
    if (colors.length >= 10) break;
  }

  return { fonts, colors };
}
