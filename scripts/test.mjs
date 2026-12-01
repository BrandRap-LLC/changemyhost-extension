import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isValidSemver, semverToBuildNumber } from "./bump-version.mjs";
import { STORE_SCHEMAS } from "./keychain.mjs";
import { createAmoJwt } from "./publish-stores.mjs";
import {
  analyzeIndexability,
  analyzeMediaAssets,
  analyzeMobileReadiness,
  analyzePageSeo,
  analyzePerformanceVitals,
  analyzeSiteAudit,
  analyzeTracking,
  analyzeTypographyAndColors,
  buildBulkAuditUrl,
  buildMigrationSnapshot,
  buildRows,
  buildSecurityChecks,
  classifyCookie,
  classifyFormField,
  computeMigrationDiff,
  computeRenewalOpportunity,
  computeRiskAlerts,
  computeSiteGrade,
  detectTechAndPixels,
  evaluateRobotsTxtForPath,
  evaluateSocialPreview,
  externalToolLinks,
  extractHostname,
  extractLocalDevHost,
  fillSingleFieldInPage,
  formatBrokenLinksExport,
  formatCurlCommand,
  formatHistoryCsv,
  formatMarkdownReport,
  formatMigrationProofMarkdown,
  formatPlainTextReport,
  generateQaFormProfile,
  gradeCtaCopy,
  hostMigrationFor,
  parseResponseHeaders,
  parseSitemapXml,
  parseWpAssetsFromUrls,
  rgbToHex,
  shareReportUrl,
  upsertHistory,
} from "../src/lib.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PKG = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));

test("extractHostname parses public URLs and rejects internal/private targets", () => {
  assert.equal(extractHostname("https://www.Example.com/pricing/"), "www.example.com");
  assert.equal(extractHostname("mybakery.com"), "mybakery.com");
  assert.equal(extractHostname("chrome://extensions"), null);
  assert.equal(extractHostname("about:blank"), null);
  assert.equal(extractHostname("http://localhost:3000"), null);
  assert.equal(extractHostname("http://192.168.1.1"), null);
  assert.equal(extractHostname("notadomain"), null);
});

test("hostMigrationFor maps all 13 supported hosts to Change My Host guides", () => {
  const cases = [
    ["GoDaddy", "godaddy"],
    ["Bluehost", "bluehost"],
    ["HostGator", "hostgator"],
    ["SiteGround", "siteground"],
    ["WP Engine", "wp-engine"],
    ["DreamHost", "dreamhost"],
    ["Hostinger", "hostinger"],
    ["IONOS", "ionos"],
    ["Namecheap", "namecheap"],
    ["Flywheel", "flywheel"],
    ["A2 Hosting", "a2-hosting"],
    ["InMotion Hosting", "inmotion"],
    ["Network Solutions", "network-solutions"],
  ];
  for (const [host, slug] of cases) {
    assert.equal(
      hostMigrationFor(host)?.url,
      `https://changemyhost.com/migration/${slug}/`,
    );
  }
  assert.equal(hostMigrationFor("Amazon AWS"), null);
});

test("computeRiskAlerts flags email-on-host, missing DMARC, expiring domain, slow TTFB, HTTPS issues", () => {
  const report = {
    domain: "example.com",
    email: { name: "Their own or their web host's mail server" },
    emailAuth: { spf: true, dmarc: false },
    registrar: { name: "GoDaddy", expires: "2026-12-15T00:00:00Z" },
    speed: { ms: 920, https: false, redirectsToHttps: false },
  };
  const alerts = computeRiskAlerts(report, new Date("2026-11-26T00:00:00Z"));
  assert.deepEqual(
    alerts.map((a) => a.id),
    ["email-on-host", "email-auth", "domain-expiry", "slow-ttfb", "no-https"],
  );
  assert.match(alerts[1].text, /DMARC/);
  assert.match(alerts[2].text, /19 days/);
});

test("computeSiteGrade scores A, C, and F accurately and tailors CTA copy", () => {
  const gradeA = computeSiteGrade({
    domain: "fast.com",
    speed: { ms: 120, https: true, redirectsToHttps: true },
    email: { name: "Google Workspace" },
    emailAuth: { spf: true, dmarc: true },
    security: {
      redirects: [],
      headers: {
        hsts: true,
        csp: true,
        xFrameOptions: true,
        xContentTypeOptions: true,
        referrerPolicy: true,
        permissionsPolicy: true,
      },
    },
  });
  assert.equal(gradeA.grade, "A");
  assert.equal(gradeA.score, 100);
  assert.equal(gradeCtaCopy(gradeA, "fast.com"), "Get a free moving plan for fast.com");

  const gradeC = computeSiteGrade({
    domain: "medium.com",
    speed: { ms: 1100, https: true, redirectsToHttps: false },
    email: { name: "Google Workspace" },
    emailAuth: { spf: true, dmarc: false },
    security: {
      redirects: [],
      headers: {
        hsts: true,
        csp: true,
        xFrameOptions: true,
        xContentTypeOptions: true,
        referrerPolicy: true,
        permissionsPolicy: false,
      },
    },
  });
  assert.equal(gradeC.grade, "C");
  assert.match(gradeCtaCopy(gradeC, "medium.com"), /^Grade C — Speed up & harden/);

  const shopify = computeSiteGrade({
    domain: "shopify.com",
    speed: { ms: 199, https: true, redirectsToHttps: true },
    email: { name: "Google Workspace" },
    emailAuth: { spf: true, dmarc: true },
    security: {
      redirects: [],
      headers: { hsts: true, csp: false, xFrameOptions: false, xContentTypeOptions: true, referrerPolicy: false, permissionsPolicy: false },
    },
  });
  assert.equal(shopify.grade, "A");
  assert.equal(shopify.score, 95);

  const wpOrg = computeSiteGrade({
    domain: "wordpress.org",
    speed: { ms: 520, https: true, redirectsToHttps: true },
    email: { name: "Their own or their web host's mail server" },
    emailAuth: { spf: true, dmarc: true },
    security: {
      redirects: [],
      headers: { hsts: true, csp: false, xFrameOptions: true, xContentTypeOptions: false, referrerPolicy: false, permissionsPolicy: false },
      wpExposed: { xmlrpc: true, usersApi: true },
    },
  });
  assert.equal(wpOrg.grade, "B");
  assert.equal(wpOrg.score, 87);

  const gradeF = computeSiteGrade(
    {
      domain: "risky.com",
      speed: { ms: 1200, https: false, redirectsToHttps: false },
      email: { name: "cPanel mail" },
      emailAuth: { spf: false, dmarc: false },
      security: {
        redirects: [],
        headers: {
          hsts: false,
          csp: false,
          xFrameOptions: false,
          xContentTypeOptions: false,
          referrerPolicy: false,
          permissionsPolicy: false,
        },
        wpExposed: { xmlrpc: true, usersApi: true },
      },
    },
    { mixedContentCount: 3 },
  );
  assert.equal(gradeF.grade, "F");
  assert.match(gradeCtaCopy(gradeF, "risky.com"), /^Grade F — Move risky\.com to faster hosting/);
});

test("parseWpAssetsFromUrls extracts theme, plugins, and mixed-content count", () => {
  const live = parseWpAssetsFromUrls(
    [
      "https://site.com/wp-content/themes/astra/assets/css/main.css",
      "https://site.com/wp-content/plugins/woocommerce/assets/js/cart.js",
      "http://site.com/wp-content/plugins/elementor/assets/js/frontend.js",
      "https://site.com/wp-content/plugins/woocommerce/assets/js/checkout.js",
    ],
    "https:",
  );
  assert.deepEqual(live, {
    wpTheme: "astra",
    wpPlugins: ["woocommerce", "elementor"],
    mixedContentCount: 1,
  });

  const rows = buildRows({ domain: "site.com", reachable: true }, live);
  assert.equal(rows[0].id, "wp-live");
  assert.equal(rows[0].value, "Theme: astra · Plugins: woocommerce, elementor");
});

test("buildSecurityChecks formats redirect hops, 6 headers, and exposures", () => {
  const sec = buildSecurityChecks(
    {
      security: {
        redirects: [
          { url: "http://example.com/", status: 301, ms: 15 },
          { url: "https://example.com/", status: 200, ms: 32 },
        ],
        headers: {
          hsts: true,
          csp: false,
          xFrameOptions: true,
          xContentTypeOptions: true,
          referrerPolicy: false,
          permissionsPolicy: false,
        },
        wpExposed: { xmlrpc: true, usersApi: false },
      },
    },
    { mixedContentCount: 0 },
  );
  assert.equal(sec.redirects.length, 2);
  assert.equal(sec.headers.length, 6);
  assert.equal(sec.headers.find((h) => h.key === "hsts")?.ok, true);
  assert.equal(sec.headers.find((h) => h.key === "csp")?.ok, false);
  assert.equal(sec.exposures.length, 3);
  assert.equal(sec.exposures.find((e) => e.id === "wp-xmlrpc")?.ok, false);
});

test("buildRows and Markdown/share exports format reports accurately", () => {
  const cfReport = {
    domain: "changemyhost.com",
    reachable: true,
    hiddenBehind: "Cloudflare",
    cdn: { name: "Cloudflare", evidence: ["IP 104.21.36.150 is on the Cloudflare network"] },
    build: { name: "Next.js", confidence: "confirmed", addons: [], evidence: ["/_next/static/"] },
    dns: {
      name: "Cloudflare",
      nameservers: ["apollo.ns.cloudflare.com", "sharon.ns.cloudflare.com", "ns3.x", "ns4.x"],
    },
    email: { name: "Cloudflare Email Routing", evidence: ["route2.mx.cloudflare.net"] },
    emailAuth: { spf: true, dmarc: true },
    registrar: { name: "GoDaddy.com, LLC", expires: "2027-09-27T00:58:08Z" },
    speed: { ms: 42, https: true, redirectsToHttps: true },
    server: { ip: "104.21.36.150", network: "Cloudflare, Inc." },
  };
  const cfRows = buildRows(cfReport);
  assert.equal(cfRows[0].value, "Hidden behind Cloudflare");
  assert.equal(cfRows.find((r) => r.id === "https")?.badge, "Secure");
  assert.match(cfRows.find((r) => r.id === "email")?.detail ?? "", /SPF ✓ · DMARC ✓/);
  assert.match(cfRows.find((r) => r.id === "dns")?.detail ?? "", /\(\+1 more\)$/);

  assert.equal(
    shareReportUrl("changemyhost.com"),
    "https://changemyhost.com/audit/?site=changemyhost.com",
  );
  assert.equal(
    externalToolLinks("changemyhost.com").compare,
    "https://changemyhost.com/tools/compare-sites/?a=changemyhost.com",
  );
  assert.match(externalToolLinks("changemyhost.com").mxtoolbox, /changemyhost\.com/);

  const md = formatMarkdownReport(cfReport);
  assert.match(md, /^## Site Audit — changemyhost\.com \(Grade [A-F]/);
  assert.match(md, /\| Web host \| Hidden behind Cloudflare \|/);

  const plain = formatPlainTextReport(cfReport);
  assert.match(plain, /Site Inspector Report — changemyhost\.com/);
  assert.match(plain, /Grade: [A-F] \(/);
});

test("upsertHistory dedupes & caps at 20, and formatHistoryCsv escapes cleanly", () => {
  let hist = [];
  for (let i = 0; i < 25; i += 1) {
    hist = upsertHistory(hist, { domain: `site${i}.com`, host: { name: 'Host, "Co"' } }, 20);
  }
  assert.equal(hist.length, 20);
  assert.equal(hist[0].domain, "site24.com");
  const csv = formatHistoryCsv(hist.slice(0, 1));
  assert.match(csv, /site24\.com,"Host, ""Co"""/);
});

test("detectTechAndPixels finds frameworks, analytics IDs, and SaaS services", () => {
  const stack = detectTechAndPixels({
    urls: [
      "https://example.com/_next/static/chunks/main.js",
      "https://www.googletagmanager.com/gtm.js?id=GTM-ABCD123",
      "https://www.googletagmanager.com/gtag/js?id=G-XYZ98765",
      "https://js.stripe.com/v3/",
      "https://challenges.cloudflare.com/turnstile/v0/api.js",
    ],
    globals: ["__NEXT_DATA__", "posthog"],
    htmlHints: ["tailwind"],
    metaGenerator: "",
  });
  assert.deepEqual(stack.frameworks, ["Next.js", "React", "Tailwind CSS"]);
  assert.deepEqual(stack.analytics, ["Google Tag Manager (GTM-ABCD123)", "GA4 (G-XYZ98765)", "PostHog"]);
  assert.deepEqual(stack.services, ["Stripe", "Cloudflare Turnstile"]);
});

test("analyzeSiteAudit flags noindex and robots.txt Disallow:/ traps and parses JSON-LD", () => {
  const audit = analyzeSiteAudit(
    {
      url: "https://example.com/pricing/",
      title: "Short",
      description: "Clean hosting migration with 24/7 WordPress support and managed backups for growing stores.",
      canonical: "https://example.com/other/",
      robots: "noindex, nofollow",
      h1Count: 2,
      ogTitle: "Pricing",
      ogImage: "",
      jsonLdRaw: [
        '{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":["WebPage","FAQPage"]}]}',
        "{broken",
      ],
    },
    {
      robotsTxt: { status: 200, text: "User-agent: *\nDisallow: /\n" },
      sitemapXml: { status: 200 },
      llmsTxt: { status: 404 },
    },
  );
  assert.equal(audit.criticalTraps.length, 2);
  assert.deepEqual(audit.schemaTypes, ["Organization", "WebPage", "FAQPage"]);
  assert.equal(audit.invalidJsonLdCount, 1);
  assert.equal(audit.social.ogTitle, true);
  assert.equal(audit.social.ogImage, false);
  assert.equal(audit.guardrails.find((g) => g.id === "robots-txt")?.status, "risk");
  assert.equal(audit.guardrails.find((g) => g.id === "indexability")?.status, "risk");
  assert.equal(audit.guardrails.find((g) => g.id === "canonical")?.status, "warn");
  assert.equal(audit.guardrails.find((g) => g.id === "llms-txt")?.status, "warn");

  const alerts = computeRiskAlerts(
    { domain: "example.com", speed: { ms: 120, https: true, redirectsToHttps: true } },
    new Date(),
    { audit },
  );
  assert.equal(alerts.filter((a) => a.id === "launch-trap").length, 2);

  const md = formatMarkdownReport(
    { domain: "example.com", speed: { ms: 120, https: true, redirectsToHttps: true } },
    {
      stack: { frameworks: ["Next.js"], analytics: ["PostHog"], services: ["Stripe"] },
      audit,
    },
  );
  assert.match(md, /\| Tech & pixels \| 3 detected \| Next\.js, PostHog, Stripe \|/);
  assert.match(md, /\| JSON-LD schema \| 3 types \| Organization, WebPage, FAQPage \|/);
});

test("analyzeTracking extracts GTM, sGTM, ad pixel IDs, dataLayer, Consent Mode v2, and QA issues", () => {
  const tr = analyzeTracking({
    gtmScriptUrls: [
      "https://sst.example.com/gtm.js?id=GTM-AAA111",
      "https://www.googletagmanager.com/gtm.js?id=GTM-AAA111",
    ],
    urls: [
      "https://www.googletagmanager.com/gtag/js?id=G-12345678",
      "https://www.facebook.com/tr?id=99887766554433&ev=PageView",
      "https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=C1234567890ABCD",
      "https://px.ads.linkedin.com/collect/?pid=7654321",
      "https://bat.bing.com/bat.js?ti=11223344",
      "https://ct.pinterest.com/v3/?tid=2612345678901",
      "https://alb.reddit.com/rp.gif?id=t2_abc123",
      "https://cdn.cookielaw.org/scripttemplates/otSDKStub.js",
    ],
    inlineText: "gtag('config','AW-987654321'); ga('create','UA-123456-1','auto');",
    dataLayer: [
      ["consent", "default", { ad_storage: "denied", analytics_storage: "denied" }],
      { event: "gtm.js" },
      { event: "view_item" },
    ],
    runtime: { gtmIds: ["GTM-AAA111"], cmps: ["OneTrust"] },
  });

  assert.deepEqual(tr.gtmIds, ["GTM-AAA111"]);
  assert.equal(tr.gtmLoadCount, 2);
  assert.deepEqual(tr.sgtmHosts, ["sst.example.com"]);
  assert.deepEqual(tr.ga4Ids, ["G-12345678"]);
  assert.deepEqual(tr.googleAdsIds, ["AW-987654321"]);
  assert.deepEqual(tr.legacyUaIds, ["UA-123456-1"]);
  assert.deepEqual(tr.metaPixelIds, ["99887766554433"]);
  assert.deepEqual(tr.tiktokIds, ["C1234567890ABCD"]);
  assert.deepEqual(tr.linkedinIds, ["7654321"]);
  assert.deepEqual(tr.bingIds, ["11223344"]);
  assert.deepEqual(tr.pinterestIds, ["2612345678901"]);
  assert.deepEqual(tr.redditIds, ["t2_abc123"]);
  assert.deepEqual(tr.cmps, ["OneTrust"]);
  assert.deepEqual(tr.events, ["gtm.js", "view_item"]);
  assert.equal(tr.consentMode.detected, true);
  assert.equal(tr.consentMode.v2Complete, false);
  assert.deepEqual(
    tr.qaIssues.map((q) => q.id),
    ["legacy-ua", "duplicate-gtm", "missing-consent-v2"],
  );

  const report = { domain: "example.com", speed: { ms: 120, https: true, redirectsToHttps: true } };
  const graded = computeSiteGrade(report, { tracking: tr });
  assert.equal(graded.score, 85);
  assert.ok(graded.reasons.includes("Missing Consent Mode v2"));

  const alerts = computeRiskAlerts(report, new Date(), { tracking: tr });
  assert.equal(alerts.filter((a) => a.id === "tracking-qa").length, 3);

  const md = formatMarkdownReport(report, { tracking: tr });
  assert.match(md, /\| GTM & tracking \| 1 GTM · 3 dataLayer \|/);
  assert.match(md, /sGTM:sst\.example\.com/);
});

test("parseResponseHeaders detects Cloudflare/LiteSpeed cache HIT and key headers", () => {
  const cf = parseResponseHeaders({
    "CF-Cache-Status": "HIT",
    Server: "cloudflare",
    "Cache-Control": "public, max-age=3600",
    "X-Custom-Debug": "1",
  });
  assert.deepEqual(cf.cacheStatus, { header: "Cloudflare (cf-cache-status)", value: "HIT", hit: true });
  assert.equal(cf.highlights.length, 3);
  assert.equal(cf.all.length, 4);

  const ls = parseResponseHeaders({ "x-litespeed-cache": "miss" });
  assert.equal(ls.cacheStatus?.hit, false);
});

test("analyzePageSeo computes SERP card, skipped H1-H3, internal/external/nofollow links, and alt gaps", () => {
  const seo = analyzePageSeo({
    url: "https://example.com/pricing/",
    title: "Fast WordPress Hosting",
    description: "Move off slow shared hosting with zero downtime.",
    headings: [
      { tag: "H1", text: "Pricing" },
      { tag: "H3", text: "Plans" },
    ],
    links: [
      { href: "https://example.com/contact/", rel: "" },
      { href: "https://other.org/ref", rel: "nofollow sponsored" },
    ],
    images: [
      { alt: "", width: "", height: "" },
      { alt: "Hero", width: "800", height: "400" },
    ],
    wordCount: 450,
  });
  assert.equal(seo.serp.title, "Fast WordPress Hosting");
  assert.deepEqual(seo.skippedLevels, ["H1 → H3"]);
  assert.equal(seo.links.internal, 1);
  assert.equal(seo.links.external, 1);
  assert.equal(seo.links.nofollow, 1);
  assert.equal(seo.images.missingAlt, 1);
  assert.equal(seo.images.missingDimensions, 1);
  assert.equal(seo.readingMinutes, 2);
});

test("analyzeTypographyAndColors converts rgb to hex, drops transparent, and dedupes fonts", () => {
  assert.equal(rgbToHex("rgb(91, 33, 182)"), "#5b21b6");
  assert.equal(rgbToHex("rgba(0, 0, 0, 0)"), "");
  const out = analyzeTypographyAndColors({
    fonts: [
      { role: "H1", family: '"Plus Jakarta Sans", sans-serif', size: "48px", weight: "800" },
      { role: "Body", family: "Inter, sans-serif", size: "16px", weight: "400" },
    ],
    colors: ["rgb(91, 33, 182)", "#5b21b6", "rgba(0, 0, 0, 0)", "rgb(253, 224, 71)"],
  });
  assert.deepEqual(out.fonts, [
    { role: "H1", family: "Plus Jakarta Sans", size: "48px", weight: "800" },
    { role: "Body", family: "Inter", size: "16px", weight: "400" },
  ]);
  assert.deepEqual(out.colors, ["#5b21b6", "#fde047"]);
  assert.equal(formatCurlCommand('https://example.com/?a=1\n"bad'), 'curl -ILs "https://example.com/?a=1bad"');
});

test("buildBulkAuditUrl dedupes, filters private URLs, and caps at 25 domains", () => {
  const empty = buildBulkAuditUrl(["chrome://extensions", "http://localhost:3000", "http://192.168.1.1"]);
  assert.equal(empty.url, null);
  assert.deepEqual(empty.domains, []);
  assert.equal(empty.truncated, false);

  const urls = ["https://www.Example.com/a", "https://example.com/b", "https://stripe.com/docs"];
  for (let i = 1; i <= 26; i += 1) {
    urls.push(`https://client${i}.com/`);
  }
  const bulk = buildBulkAuditUrl(urls, 25);
  assert.equal(bulk.domains.length, 25);
  assert.equal(bulk.domains[0], "www.example.com");
  assert.equal(bulk.domains[1], "stripe.com");
  assert.equal(bulk.truncated, true);
  assert.match(bulk.url ?? "", /^https:\/\/changemyhost\.com\/tools\/bulk-audit\/\?sites=/);
});

test("analyzePerformanceVitals computes Core Web Vitals ratings and timing waterfall", () => {
  assert.equal(analyzePerformanceVitals({}), null);

  const v = analyzePerformanceVitals({
    dnsMs: 18,
    tcpMs: 24,
    tlsMs: 36,
    ttfbMs: 145,
    domInteractiveMs: 620,
    loadMs: 1180,
    lcpMs: 1920,
    cls: 0.04,
    requestCount: 38,
    totalTransferBytes: 1_572_864,
    protocol: "h3",
  });
  assert.equal(v.ratings.ttfb, "good");
  assert.equal(v.ratings.lcp, "good");
  assert.equal(v.ratings.cls, "good");
  assert.equal(v.transferLabel, "1.5 MB");
  assert.equal(v.waterfall.length, 6);
  assert.equal(v.waterfall.find((w) => w.id === "load")?.pct, 100);

  const poor = analyzePerformanceVitals({ ttfbMs: 740, lcpMs: 4300, cls: 0.31 });
  assert.equal(poor.ratings.ttfb, "poor");
  assert.equal(poor.ratings.lcp, "poor");
  assert.equal(poor.ratings.cls, "poor");
});

test("buildMigrationSnapshot, computeMigrationDiff, and formatMigrationProofMarkdown track before/after wins", () => {
  const before = buildMigrationSnapshot(
    {
      domain: "acme-dental.com",
      host: { name: "GoDaddy Shared" },
      server: { ip: "198.51.100.10" },
      speed: { ms: 860, https: true, redirectsToHttps: true },
      emailAuth: { spf: true, dmarc: false },
      security: { redirects: [], headers: { hsts: false, csp: false, xFrameOptions: true, xContentTypeOptions: false, referrerPolicy: false, permissionsPolicy: false } },
    },
    null,
    new Date("2026-11-01T00:00:00Z"),
  );
  const after = buildMigrationSnapshot(
    {
      domain: "acme-dental.com",
      host: { name: "Change My Host Cloud" },
      server: { ip: "104.21.48.12" },
      speed: { ms: 92, https: true, redirectsToHttps: true },
      emailAuth: { spf: true, dmarc: true },
      security: { redirects: [], headers: { hsts: true, csp: true, xFrameOptions: true, xContentTypeOptions: true, referrerPolicy: true, permissionsPolicy: true } },
    },
    null,
    new Date("2026-11-30T00:00:00Z"),
  );
  const diff = computeMigrationDiff(before, after);
  assert.equal(diff.verdict, "improved");
  assert.equal(diff.hostChanged, true);
  assert.equal(diff.ipChanged, true);
  assert.equal(diff.dmarcStatus, "fixed");
  assert.ok(diff.ttfbDeltaMs < -700);
  assert.ok(diff.scoreDelta > 0);

  const md = formatMigrationProofMarkdown(before, after, diff);
  assert.match(md, /^## Migration Proof — acme-dental\.com/);
  assert.match(md, /Cutover ✓/);
  assert.match(md, /Verdict: \*\*IMPROVED\*\*/);
});

test("computeRenewalOpportunity flags shock hosts and slow sites while staying silent on fast non-trap hosts", () => {
  const fastSite = computeRenewalOpportunity(
    { domain: "stripe.com", host: { name: "Fastly / Cloud" }, speed: { ms: 85 } },
    { grade: "A", score: 100 },
  );
  assert.equal(fastSite, null);

  const cmh = computeRenewalOpportunity(
    { domain: "changemyhost.com", host: { name: "GoDaddy" }, speed: { ms: 60 } },
    { grade: "A", score: 100 },
  );
  assert.equal(cmh, null);

  const godaddy = computeRenewalOpportunity(
    { domain: "acme-dental.com", host: { name: "GoDaddy Shared" }, speed: { ms: 640 } },
    { grade: "C", score: 74 },
  );
  assert.match(godaddy?.badge ?? "", /GoDaddy/);
  assert.match(godaddy?.ctaUrl ?? "", /from=extension/);
  assert.equal(godaddy?.migrationUrl, "https://changemyhost.com/migration/godaddy/");

  const slowCustom = computeRenewalOpportunity(
    { domain: "slowbox.org", host: { name: "Legacy VPS" }, speed: { ms: 920 } },
    { grade: "B", score: 85 },
  );
  assert.match(slowCustom?.badge ?? "", /920 ms TTFB/);
});

test("extractLocalDevHost accepts localhost/private staging URLs and rejects public or browser URLs", () => {
  assert.deepEqual(extractLocalDevHost("http://localhost:3000/checkout"), {
    host: "localhost",
    label: "localhost:3000",
    origin: "http://localhost:3000",
  });
  assert.equal(extractLocalDevHost("https://myclient.local/pricing")?.host, "myclient.local");
  assert.equal(extractLocalDevHost("http://127.0.0.1:8080")?.host, "127.0.0.1");
  assert.equal(extractLocalDevHost("https://stripe.com"), null);
  assert.equal(extractLocalDevHost("chrome://extensions"), null);
});

test("generateQaFormProfile and classifyFormField support personas, search/hidden filtering, and opt-in password", () => {
  const fixedDate = new Date("2026-11-30T15:05:00Z");
  const def = generateQaFormProfile("https://www.AcmeDental.com/contact/", "", fixedDate);
  assert.equal(def.email, "qa+acmedental.com@example.com");
  assert.equal(def.website, "https://acmedental.com");

  const custom = generateQaFormProfile("client.io", "samyar+{{domain}}+{{ts}}@agency.com", fixedDate);
  assert.equal(custom.email, "samyar+client.io+202611301505@agency.com");

  const randomized = generateQaFormProfile("client.io", "qa@agency.com", fixedDate, {
    randomize: true,
    seed: 1235,
  });
  assert.equal(randomized.firstName, "Riley");
  assert.match(randomized.email, /^qa-\d{4}@agency\.com$/);
  assert.ok(randomized.password.length >= 10);

  assert.equal(classifyFormField({ type: "email", name: "your-email" }), "email");
  assert.equal(classifyFormField({ type: "text", name: "fname", label: "First Name" }), "firstName");
  assert.equal(classifyFormField({ type: "tel", name: "phone_num" }), "phone");
  assert.equal(classifyFormField({ tag: "SELECT", name: "service" }), "select");
  assert.equal(classifyFormField({ type: "checkbox", name: "agree_terms" }), "checkbox");
  assert.equal(classifyFormField({ type: "password", name: "pw" }), "skip");
  assert.equal(classifyFormField({ type: "password", name: "pw" }, { fillPasswords: true }), "password");
  assert.equal(classifyFormField({ type: "search", name: "s" }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "s", placeholder: "Search site…" }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "email", ariaHidden: true }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "email", offsetHidden: true }), "skip");
  assert.equal(classifyFormField({ type: "hidden", name: "token" }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "cf-turnstile-response" }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "cc-number", autocomplete: "cc-number" }), "skip");
  assert.equal(classifyFormField({ type: "text", name: "honeypot", hidden: false }), "skip");
});

test("evaluateRobotsTxtForPath and analyzeIndexability handle meta noindex, X-Robots-Tag, longest-match Allow, metaRefresh, and canonicals", () => {
  const txt = [
    "User-agent: *",
    "Disallow: /wp-admin/",
    "Disallow: /staging",
    "Allow: /staging/public-demo",
  ].join("\n");

  assert.equal(evaluateRobotsTxtForPath(txt, "/wp-admin/post.php").allowed, false);
  assert.equal(evaluateRobotsTxtForPath(txt, "/staging/secret").allowed, false);
  assert.equal(evaluateRobotsTxtForPath(txt, "/staging/public-demo/page").allowed, true);
  assert.equal(evaluateRobotsTxtForPath(txt, "/pricing/").allowed, true);

  const hdrBlocked = analyzeIndexability(
    { url: "https://example.com/pricing/", canonical: "https://example.com/pricing" },
    { status: 200, text: txt },
    { all: [["x-robots-tag", "noindex, nofollow"]] },
  );
  assert.equal(hdrBlocked.status, "blocked");
  assert.equal(hdrBlocked.badge, "BLOCKED");
  assert.match(hdrBlocked.summary, /X-Robots-Tag/);
  assert.match(hdrBlocked.links.googleUrlIndex, /site%3Ahttps/);
  assert.equal(hdrBlocked.links.robotsTxtUrl, "https://example.com/robots.txt");
  assert.equal(hdrBlocked.links.sitemapXmlUrl, "https://example.com/sitemap.xml");

  const canonicalized = analyzeIndexability(
    {
      url: "https://www.example.com/landing/?utm=1",
      canonical: "https://example.com/landing/",
      metaRefresh: "0;url=https://example.com/new/",
      hreflangs: ["en", "es"],
    },
    { status: 200, text: txt },
    null,
  );
  assert.equal(canonicalized.status, "canonicalized");
  assert.ok(canonicalized.signals.some((s) => s.id === "meta-refresh"));
  assert.ok(canonicalized.signals.some((s) => s.id === "hreflang" && s.value.includes("2 alternate")));

  const ok = analyzeIndexability(
    { url: "https://example.com/about/", canonical: "https://example.com/about" },
    { status: 200, text: txt },
    null,
  );
  assert.equal(ok.status, "indexable");
});

test("analyzeMobileReadiness detects overflow, missing viewport, small fonts, and tap targets", () => {
  const clean = analyzeMobileReadiness({
    innerWidth: 390,
    innerHeight: 844,
    scrollWidth: 390,
    dpr: 2,
    viewportMeta: "width=device-width, initial-scale=1",
    bodyFontPx: 16,
    smallTapTargets: 0,
    overflowSelectors: ["ignored-when-no-overflow"],
  });
  assert.equal(clean.status, "ok");
  assert.equal(clean.breakpoint, "xs");
  assert.equal(clean.overflowPx, 0);
  assert.deepEqual(clean.overflowSelectors, []);

  const broken = analyzeMobileReadiness({
    innerWidth: 390,
    innerHeight: 844,
    scrollWidth: 448,
    dpr: 2,
    viewportMeta: "",
    bodyFontPx: 12,
    smallTapTargets: 4,
    overflowSelectors: ["table.pricing"],
  });
  assert.equal(broken.status, "risk");
  assert.equal(broken.hasViewport, false);
  assert.equal(broken.overflowPx, 58);
  assert.equal(broken.bodyFontOk, false);
  assert.equal(broken.smallTapTargets, 4);
  assert.equal(broken.overflowSelectors[0], "table.pricing");
});

test("analyzeMediaAssets and classifyCookie flag heavy media and cache-bypass cookies", () => {
  const media = analyzeMediaAssets(
    [
      { src: "https://ex.com/hero.webp", loading: "eager" },
      { src: "https://ex.com/logo.svg", loading: "eager" },
      { src: "https://ex.com/photo.jpg", loading: "" },
      { src: "https://ex.com/banner.png", loading: "lazy" },
    ],
    {
      "https://ex.com/hero.webp": 50_000,
      "https://ex.com/photo.jpg": 420_000,
      "https://ex.com/banner.png": 150_000,
    },
  );
  assert.equal(media.total, 4);
  assert.equal(media.heavyImages.length, 1);
  assert.equal(media.heavyImages[0].name, "photo.jpg");
  assert.equal(media.legacyFormatCount, 2);
  assert.equal(media.missingLazyCount, 1);

  assert.equal(classifyCookie({ name: "woocommerce_cart_hash", httpOnly: true, secure: true }).bypassesCache, true);
  assert.equal(classifyCookie({ name: "wordpress_logged_in_abc" }).bypassesCache, true);
  assert.equal(classifyCookie({ name: "_ga", sameSite: "lax" }).bypassesCache, false);
});

test("parseSitemapXml, evaluateSocialPreview, formatBrokenLinksExport, and fillSingleFieldInPage work cleanly", () => {
  assert.equal(typeof fillSingleFieldInPage, "function");

  const urlsetXml = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://changemyhost.com/</loc></url>
      <url><loc>https://changemyhost.com/extension/</loc></url>
    </urlset>`;
  const parsedUrlset = parseSitemapXml(urlsetXml, "https://www.changemyhost.com/extension");
  assert.equal(parsedUrlset.kind, "urlset");
  assert.equal(parsedUrlset.count, 2);
  assert.equal(parsedUrlset.containsCurrentUrl, true);

  const indexXml = `<sitemapindex><sitemap><loc>https://changemyhost.com/post-sitemap.xml</loc></sitemap></sitemapindex>`;
  const parsedIndex = parseSitemapXml(indexXml, "https://changemyhost.com/");
  assert.equal(parsedIndex.kind, "index");
  assert.equal(parsedIndex.count, 1);

  const socialGood = evaluateSocialPreview({
    url: "https://www.changemyhost.com/extension/",
    ogTitle: "Site & Host Inspector",
    ogDesc: "Inspect web host, speed & SEO in one click.",
    ogImage: "/og.png",
  });
  assert.equal(socialGood.domain, "changemyhost.com");
  assert.equal(socialGood.image, "https://www.changemyhost.com/og.png");
  assert.deepEqual(socialGood.warnings, []);

  const socialWarn = evaluateSocialPreview({ url: "https://example.com", title: "Fallback" });
  assert.ok(socialWarn.warnings.includes("Missing og:title"));
  assert.ok(socialWarn.warnings.includes("Missing og:image"));

  const items = [
    { status: 404, url: "/missing", text: "Broken page" },
    { status: "3xx", url: "/old", text: 'Old "link"' },
  ];
  const mdOut = formatBrokenLinksExport(items, "example.com", "md");
  assert.match(mdOut, /# Link Audit: example\.com/);
  assert.match(mdOut, /\| 404 \| `\/missing` \| Broken page \|/);
  const csvOut = formatBrokenLinksExport(items, "example.com", "csv");
  assert.match(csvOut, /status,url,text/);
  assert.match(csvOut, /3xx,\/old,"Old ""link"""/);
});

test("build artifacts exist and manifests are valid for Chrome, Firefox, and Safari", () => {
  const chromeManifest = JSON.parse(readFileSync(join(ROOT, "dist/chrome/manifest.json"), "utf8"));
  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(chromeManifest.version, PKG.version);
  assert.ok(chromeManifest.description.length <= 132);
  assert.deepEqual(chromeManifest.permissions, [
    "activeTab",
    "scripting",
    "storage",
    "browsingData",
    "cookies",
    "contextMenus",
    "sidePanel",
  ]);
  assert.deepEqual(chromeManifest.optional_permissions, ["tabs"]);
  assert.equal(chromeManifest.side_panel?.default_path, "popup.html?mode=sidepanel");
  assert.equal(chromeManifest.background?.service_worker, "background.js");

  const ffManifest = JSON.parse(readFileSync(join(ROOT, "dist/firefox/manifest.json"), "utf8"));
  assert.equal(ffManifest.version, PKG.version);
  assert.deepEqual(ffManifest.optional_permissions, ["tabs"]);
  assert.equal(ffManifest.permissions.includes("contextMenus"), true);
  assert.equal(ffManifest.permissions.includes("sidePanel"), false);
  assert.equal(ffManifest.side_panel, undefined);
  assert.equal(ffManifest.sidebar_action?.default_panel, "popup.html?mode=sidepanel");
  assert.deepEqual(ffManifest.background?.scripts, ["background.js"]);
  assert.equal(ffManifest.browser_specific_settings.gecko.id, "site-inspector@changemyhost.com");
  assert.equal(ffManifest.browser_specific_settings.gecko.strict_min_version, "140.0");
  assert.equal(ffManifest.browser_specific_settings.gecko_android.strict_min_version, "142.0");

  assert.equal(existsSync(join(ROOT, "dist/changemyhost-chrome-edge.zip")), true);
  assert.equal(existsSync(join(ROOT, "dist/changemyhost-firefox.zip")), true);
  assert.equal(existsSync(join(ROOT, "dist/chrome/background.js")), true);
  assert.equal(existsSync(join(ROOT, "dist/firefox/background.js")), true);
  assert.equal(
    existsSync(join(ROOT, "safari/Change My Host Inspector/Change My Host Inspector.xcodeproj")),
    true,
  );
});

test("release helpers compute Safari build numbers, validate semver, and sign AMO HS256 JWTs", () => {
  assert.equal(isValidSemver("1.8.0"), true);
  assert.equal(isValidSemver("v1.8.0"), false);
  assert.equal(semverToBuildNumber("1.8.0"), 10800);
  assert.equal(semverToBuildNumber("2.0.5"), 20005);

  assert.deepEqual(Object.keys(STORE_SCHEMAS), ["chrome", "firefox", "edge", "safari"]);

  const jwt = createAmoJwt("user:123:45", "super-secret-key", 1700000000);
  const [headerB64, payloadB64, sigB64] = jwt.split(".");
  assert.ok(headerB64 && payloadB64 && sigB64);
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  assert.equal(payload.iss, "user:123:45");
  assert.equal(payload.iat, 1700000000);
  assert.equal(payload.exp, 1700000180);

  const expectedSig = createHmac("sha256", "super-secret-key")
    .update(`${headerB64}.${payloadB64}`)
    .digest("base64url");
  assert.equal(sigB64, expectedSig);
});
