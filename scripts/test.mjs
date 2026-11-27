import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildRows,
  computeRiskAlerts,
  externalToolLinks,
  extractHostname,
  formatHistoryCsv,
  formatMarkdownReport,
  formatPlainTextReport,
  hostMigrationFor,
  parseWpAssetsFromUrls,
  shareReportUrl,
  upsertHistory,
} from "../src/lib.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

test("extractHostname parses public URLs and rejects internal/private targets", () => {
  assert.equal(extractHostname("https://www.Example.com/pricing/"), "www.example.com");
  assert.equal(extractHostname("mybakery.com"), "mybakery.com");
  assert.equal(extractHostname("chrome://extensions"), null);
  assert.equal(extractHostname("about:blank"), null);
  assert.equal(extractHostname("http://localhost:3000"), null);
  assert.equal(extractHostname("http://192.168.1.1"), null);
  assert.equal(extractHostname("notadomain"), null);
});

test("hostMigrationFor maps supported hosts to Change My Host guides", () => {
  assert.deepEqual(hostMigrationFor("GoDaddy"), {
    name: "GoDaddy",
    url: "https://changemyhost.com/migration/godaddy/",
  });
  assert.deepEqual(hostMigrationFor("WP Engine"), {
    name: "WP Engine",
    url: "https://changemyhost.com/migration/wp-engine/",
  });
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

test("parseWpAssetsFromUrls extracts unique theme and plugins and injects WP stack row", () => {
  const live = parseWpAssetsFromUrls([
    "https://site.com/wp-content/themes/astra/assets/css/main.css",
    "https://site.com/wp-content/plugins/woocommerce/assets/js/cart.js",
    "https://site.com/wp-content/plugins/elementor/assets/js/frontend.js",
    "https://site.com/wp-content/plugins/woocommerce/assets/js/checkout.js",
  ]);
  assert.deepEqual(live, { wpTheme: "astra", wpPlugins: ["woocommerce", "elementor"] });

  const rows = buildRows({ domain: "site.com", reachable: true }, live);
  assert.equal(rows[0].id, "wp-live");
  assert.equal(rows[0].value, "Theme: astra · Plugins: woocommerce, elementor");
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
    "https://changemyhost.com/tools/who-hosts-my-website/?site=changemyhost.com",
  );
  assert.match(externalToolLinks("changemyhost.com").mxtoolbox, /changemyhost\.com/);

  const md = formatMarkdownReport(cfReport);
  assert.match(md, /^## Site Audit — changemyhost\.com/);
  assert.match(md, /\| Web host \| Hidden behind Cloudflare \|/);

  const plain = formatPlainTextReport(cfReport);
  assert.match(plain, /Site Inspector Report — changemyhost\.com/);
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

test("build artifacts exist and manifests are valid for Chrome, Firefox, and Safari", () => {
  const chromeManifest = JSON.parse(readFileSync(join(ROOT, "dist/chrome/manifest.json"), "utf8"));
  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(chromeManifest.version, "1.1.0");
  assert.deepEqual(chromeManifest.permissions, ["activeTab", "scripting", "storage"]);

  const ffManifest = JSON.parse(readFileSync(join(ROOT, "dist/firefox/manifest.json"), "utf8"));
  assert.equal(ffManifest.version, "1.1.0");
  assert.equal(ffManifest.browser_specific_settings.gecko.id, "site-inspector@changemyhost.com");
  assert.equal(ffManifest.browser_specific_settings.gecko.strict_min_version, "140.0");
  assert.equal(ffManifest.browser_specific_settings.gecko_android.strict_min_version, "142.0");

  assert.equal(existsSync(join(ROOT, "dist/changemyhost-chrome-edge.zip")), true);
  assert.equal(existsSync(join(ROOT, "dist/changemyhost-firefox.zip")), true);
  assert.equal(
    existsSync(join(ROOT, "safari/Change My Host Inspector/Change My Host Inspector.xcodeproj")),
    true,
  );
});
