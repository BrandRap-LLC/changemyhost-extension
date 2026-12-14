// Read-only parts of the Advanced view. Buttons that act on a page live in tools.js.
import { buildSecurityChecks } from "../lib/report.js";
import { $, badge, cell, chip, copyText, h, listRow, mutedItem, notify, show } from "./dom.js";
import { liveNote, state } from "./state.js";

const PASS = { ok: "Pass", warn: "Check", risk: "Problem" };

function renderNotes() {
  const note = liveNote();
  for (const el of document.querySelectorAll(".live-note")) {
    el.textContent = note;
    show(el, Boolean(note));
  }
}

function renderPage(live) {
  const r = live?.responsive;
  show($("responsive-card"), Boolean(r));
  if (r) {
    const label = `${r.innerWidth}×${r.innerHeight} · ${r.breakpoint} · ${r.dpr}x`;
    $("viewport-badge").replaceWith(Object.assign(badge(label, r.status), { id: "viewport-badge" }));
    $("responsive-grid").replaceChildren(
      cell("Mobile setup", !r.hasViewport ? "Missing" : r.zoomLocked ? "Zoom is limited" : "OK", !r.hasViewport ? "risk" : r.zoomLocked ? "warn" : "ok"),
      cell("Page width", r.overflowPx > 2 ? `${r.overflowPx}px too wide` : "Fits", r.overflowPx > 2 ? "risk" : "ok"),
      cell("Body text", r.bodyFontPx === null ? "—" : `${r.bodyFontPx}px`, r.bodyFontOk ? "ok" : "warn"),
      cell("Small buttons", r.smallTapTargets ? `${r.smallTapTargets} under 36px` : "None", r.smallTapTargets ? "warn" : "ok"),
    );
    show($("overflow-list"), r.overflowSelectors.length > 0);
    $("overflow-list").replaceChildren(
      ...r.overflowSelectors.map((name) =>
        h("button", { type: "button", class: "btn btn-small mono", "data-overflowing": name, text: name, title: "Show on the page" }),
      ),
    );
  }

  const v = live?.vitals;
  show($("vitals-card"), Boolean(v));
  if (v) {
    $("vitals-meta").textContent = [v.protocol, v.transferLabel, v.requestCount ? `${v.requestCount} requests` : ""].filter(Boolean).join(" · ");
    $("vitals-grid").replaceChildren(
      cell("First byte", v.ttfbMs === null ? "—" : `${v.ttfbMs} ms`, v.ratings.ttfb),
      cell("LCP", v.lcpMs === null ? "—" : `${v.lcpMs} ms`, v.ratings.lcp),
      cell("CLS", v.cls === null ? "—" : String(v.cls), v.ratings.cls),
    );
    $("waterfall-bar").replaceChildren(
      ...v.waterfall.map((stage) => {
        const el = h("span", { class: `stage-${stage.id}` });
        el.style.width = `${stage.pct}%`;
        return el;
      }),
    );
    $("waterfall-legend").replaceChildren(
      ...v.waterfall.map((stage) => h("li", {}, h("i", { class: `stage-${stage.id}` }), `${stage.label} ${stage.ms} ms`)),
    );
  }

  const m = live?.media;
  show($("media-card"), Boolean(m?.total));
  if (m?.total) {
    $("media-meta").textContent = `${m.total} images · ${m.totalImageLabel}`;
    $("media-grid").replaceChildren(
      cell("Over 300 KB", String(m.heavyImages.length), m.heavyImages.length ? "poor" : "good"),
      cell("Old formats", String(m.legacyFormatCount), m.legacyFormatCount ? "warn" : "good"),
      cell("Not lazy", String(m.missingLazyCount), m.missingLazyCount > 4 ? "warn" : "good"),
    );
    $("media-heavy").replaceChildren(...m.heavyImages.map((img) => listRow(img.name, badge(img.sizeLabel, "poor"), { mono: true })));
  }
}

function trackingChips(t) {
  return [
    ...t.gtmIds.map((id) => chip(id)),
    ...t.sgtmHosts.map((host) => chip(`sGTM: ${host}`)),
    ...[...t.ga4Ids, ...t.googleAdsIds, ...t.floodlightIds].map((id) => chip(id)),
    ...t.legacyUaIds.map((id) => chip(`Old ${id}`, "warn")),
    ...[
      ["Meta", t.metaPixelIds],
      ["TikTok", t.tiktokIds],
      ["LinkedIn", t.linkedinIds],
      ["Bing", t.bingIds],
      ["Pinterest", t.pinterestIds],
      ["Reddit", t.redditIds],
      ["Snap", t.snapchatIds],
      ["X", t.xIds],
      ["Consent tool", t.cmps],
    ].flatMap(([name, ids]) => ids.map((id) => chip(`${name}: ${id}`))),
  ];
}

function dataLayerEntry(entry, index) {
  const name = Array.isArray(entry) ? `[${entry[0] ?? ""}]` : (entry?.event ?? entry?.[0] ?? "push");
  return h("details", { class: "event" }, h("summary", { text: `#${index + 1} ${name}` }), h("pre", { text: JSON.stringify(entry, null, 2) }));
}

function swatch(hex) {
  const dot = h("i", { class: "swatch" });
  dot.style.backgroundColor = hex;
  return h(
    "button",
    {
      type: "button",
      class: "btn btn-small mono",
      "aria-label": `Copy ${hex}`,
      onclick: () => copyText(hex).then(() => notify(`Copied ${hex}`), (err) => notify(err.message, "bad")),
    },
    dot,
    hex,
  );
}

function renderStack(report, live) {
  const build = report?.build;
  const names = live
    ? [...live.stack.frameworks, ...live.stack.analytics, ...live.stack.services]
    : build
      ? [`${build.name} ${build.version}`.trim(), ...build.addons]
      : [];
  $("stack-chips").replaceChildren(
    ...(names.length ? names.map((name) => chip(name)) : [h("p", { class: "muted", text: live || report ? "Nothing recognised." : "Nothing to show yet." })]),
  );

  const t = live?.tracking;
  show($("tracking-card"), Boolean(t));
  if (t) {
    const chips = trackingChips(t);
    $("tracking-chips").replaceChildren(...(chips.length ? chips : [h("p", { class: "muted", text: "No tags or pixels found." })]));
    const mode = t.consentMode;
    $("consent-chips").replaceChildren(
      ...(mode.detected
        ? [
            chip(mode.v2Complete ? "Consent Mode v2" : "Consent Mode incomplete", mode.v2Complete ? "ok" : "warn"),
            ...["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"]
              .filter((key) => mode[key])
              .map((key) => chip(`${key}: ${mode[key]}`)),
          ]
        : []),
    );
    $("tracking-issues").replaceChildren(...t.qaIssues.map((issue) => listRow(issue.text, badge(`-${issue.points} pts`, "warn"))));
    show($("copy-datalayer-btn"), t.dataLayerCount > 0);
    $("datalayer-events").replaceChildren(...t.dataLayerPreview.map(dataLayerEntry).slice(-20).reverse());
  }

  const d = live?.design;
  show($("design-card"), Boolean(d));
  if (d) {
    $("fonts-list").replaceChildren(...d.fonts.map((f) => listRow(`${f.role}: ${f.family}`, badge(`${f.size} · ${f.weight}`))));
    $("color-swatches").replaceChildren(...d.colors.map(swatch));
  }
}

/**
 * Loads the share image only while the SEO section is open, since it comes from the inspected site
 * or its image host.
 */
export function loadSocialImage() {
  const img = $("social-image");
  const url = state.live?.social.image ?? "";
  if (img.dataset.for === url) return;
  img.dataset.for = url;
  img.removeAttribute("src");
  show(img, false);
  const empty = $("social-empty");
  empty.textContent = !url ? "No share image" : url.startsWith("https:") ? "Loading image…" : "The share image is not on HTTPS";
  if (!url.startsWith("https:")) return;
  img.onload = () => {
    show(img, true);
    empty.textContent = "";
  };
  img.onerror = () => {
    empty.textContent = "The share image did not load";
  };
  img.src = url;
}

function renderSeo(live) {
  show($("seo-body"), Boolean(live));
  if (!live) return;

  const index = live.indexability;
  const [text, tone] = {
    blocked: ["Blocked", "risk"],
    canonicalized: ["Points elsewhere", "warn"],
    indexable: ["Can be indexed", "ok"],
  }[index.status];
  $("index-badge").replaceWith(Object.assign(badge(text, tone), { id: "index-badge" }));
  $("index-summary").textContent = index.summary;
  $("index-signals").replaceChildren(...index.signals.map((s) => listRow(`${s.label}: ${s.value}`, badge(PASS[s.status], s.status))));
  const isPublic = !state.report?.isLocal;
  const links = [
    isPublic && ["Page in Google", index.links.googleUrlIndex],
    isPublic && ["Site in Google", index.links.googleDomainIndex],
    isPublic && ["Rich results", index.links.richResults],
    isPublic && ["Wayback", index.links.wayback],
    ["robots.txt", index.links.robotsTxtUrl],
    ["sitemap.xml", index.links.sitemapXmlUrl],
  ].filter(Boolean);
  $("index-links").replaceChildren(
    ...links.map(([label, href]) => h("a", { href, target: "_blank", rel: "noopener noreferrer", text: `${label} ↗` })),
  );

  $("guardrails").replaceChildren(...live.audit.guardrails.map((g) => listRow(`${g.label}: ${g.detail}`, badge(PASS[g.status], g.status))));

  const seo = live.seo;
  $("serp-url").textContent = seo.serp.url;
  $("serp-title").textContent = seo.serp.title;
  $("serp-desc").textContent = seo.serp.description;

  const social = live.social;
  $("social-type").textContent = social.card;
  $("social-domain").textContent = social.domain;
  $("social-title").textContent = social.title;
  $("social-desc").textContent = social.description;
  $("social-warnings").replaceChildren(...(social.warnings.length ? social.warnings.map((w) => chip(w, "warn")) : [chip("Complete", "ok")]));

  $("seo-stats").replaceChildren(
    cell("Words", seo.wordCount.toLocaleString("en-US")),
    cell("Links", `${seo.links.internal} in · ${seo.links.external} out`),
    cell("No alt text", String(seo.images.missingAlt), seo.images.missingAlt ? "warn" : "ok"),
    cell("Heading gaps", seo.skippedLevels[0] ?? "None", seo.skippedLevels.length ? "warn" : "ok"),
  );
  $("outline-title").textContent = `Heading outline (${seo.outline.length})`;
  $("outline").replaceChildren(...seo.outline.map((item) => listRow(item.text || "(empty)", badge(item.tag))));

  const { schemaTypes, invalidJsonLdCount } = live.audit;
  $("schema-chips").replaceChildren(
    ...schemaTypes.map((type) => chip(type)),
    ...(invalidJsonLdCount ? [chip(`${invalidJsonLdCount} invalid`, "risk")] : []),
    ...(schemaTypes.length || invalidJsonLdCount ? [] : [h("p", { class: "muted", text: "None found." })]),
  );
}

const headerRow = ([name, value]) => listRow(name, h("span", { class: "mono", text: value }));

function renderSecurity(report, live) {
  const headers = live?.liveHeaders;
  show($("headers-card"), Boolean(headers?.all.length));
  if (headers?.all.length) {
    const cache = headers.cacheStatus;
    const el = badge(cache ? `${cache.header}: ${cache.value}` : "", cache?.hit ? "good" : "warn");
    el.id = "cache-badge";
    show(el, Boolean(cache));
    $("cache-badge").replaceWith(el);
    $("headers-list").replaceChildren(...(headers.highlights.length ? headers.highlights : headers.all.slice(0, 6)).map(headerRow));
    $("headers-all").replaceChildren(...headers.all.map(headerRow));
  }

  const checks = buildSecurityChecks(report, live);
  const waiting =
    state.reportStatus === "loading"
      ? "Checking…"
      : report?.isLocal
        ? "Not checked for local sites."
        : report
          ? "No answer from the site to check."
          : "Nothing to show yet.";
  $("security-chips").replaceChildren(
    ...(checks.headers.length
      ? checks.headers.map((item) => chip(`${item.ok ? "✓" : "✗"} ${item.label}`, item.ok ? "ok" : "warn"))
      : [h("p", { class: "muted", text: waiting })]),
  );
  $("redirects").replaceChildren(
    ...(checks.redirects.length
      ? checks.redirects.map((hop) => listRow(hop.url, badge(`${hop.status} · ${hop.ms} ms`, hop.status >= 200 && hop.status < 400 ? "ok" : "risk"), { mono: true }))
      : [mutedItem(waiting)]),
  );
  show($("exposure-card"), checks.exposures.length > 0);
  $("exposures").replaceChildren(...checks.exposures.map((item) => listRow(`${item.label}: ${item.detail}`, badge(item.ok ? "Safe" : "Risk", item.ok ? "ok" : "risk"))));
}

export function renderAdvanced() {
  const { report, live } = state;
  renderNotes();
  renderPage(live);
  renderStack(report, live);
  renderSeo(live);
  renderSecurity(report, live);
}
