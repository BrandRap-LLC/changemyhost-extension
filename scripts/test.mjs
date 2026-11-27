import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildRows,
  extractHostname,
  formatPlainTextReport,
  hostMigrationFor,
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

test("buildRows handles Cloudflare-masked sites and direct GoDaddy WordPress sites", () => {
  const cfReport = {
    domain: "changemyhost.com",
    reachable: true,
    hiddenBehind: "Cloudflare",
    cdn: { name: "Cloudflare", evidence: ["IP 104.21.36.150 is on Cloudflare"] },
    build: { name: "Next.js", confidence: "confirmed", addons: [], evidence: ["/_next/static/"] },
    dns: {
      name: "Cloudflare",
      nameservers: [
        "apollo.ns.cloudflare.com",
        "sharon.ns.cloudflare.com",
        "ns3.example.com",
        "ns4.example.com",
        "ns5.example.com",
      ],
    },
    email: { name: "Cloudflare Email Routing", evidence: ["route2.mx.cloudflare.net"] },
    registrar: { name: "GoDaddy.com, LLC", expires: "2027-09-27T00:58:08Z" },
    speed: { ms: 42, https: true, redirectsToHttps: true },
    server: { ip: "104.21.36.150", network: "Cloudflare, Inc." },
  };
  const cfRows = buildRows(cfReport);
  assert.equal(cfRows[0].value, "Hidden behind Cloudflare");
  assert.equal(cfRows.find((r) => r.id === "speed")?.badge, "Fast");
  assert.equal(cfRows.find((r) => r.id === "https")?.badge, "Secure");
  assert.equal(cfRows.find((r) => r.id === "https")?.detail, "Redirects HTTP → HTTPS");
  assert.match(cfRows.find((r) => r.id === "dns")?.detail ?? "", /\(\+2 more\)$/);

  const gdReport = {
    domain: "example.com",
    reachable: true,
    host: { name: "GoDaddy", confidence: "likely", evidence: ["ASN AS26496"] },
    build: { name: "WordPress", version: "6.6", addons: ["WooCommerce"] },
    speed: { ms: 920, https: false, redirectsToHttps: false },
  };
  const gdRows = buildRows(gdReport);
  assert.equal(gdRows[0].value, "Probably GoDaddy");
  assert.equal(gdRows.find((r) => r.id === "build")?.value, "WordPress 6.6 + WooCommerce");
  assert.equal(gdRows.find((r) => r.id === "speed")?.badge, "Slow");
  assert.equal(gdRows.find((r) => r.id === "https")?.value, "No HTTPS detected");
  assert.equal(gdRows.find((r) => r.id === "https")?.badge, "Insecure");
  assert.equal(gdRows.find((r) => r.id === "https")?.detail, "HTTP does not redirect to HTTPS");

  const plain = formatPlainTextReport(gdReport);
  assert.match(plain, /Site Inspector Report — example\.com/);
  assert.match(plain, /TTFB speed: 920 ms \(Slow\)/);
  assert.match(plain, /https:\/\/changemyhost\.com\/tools\//);
});

test("build artifacts exist and manifests are valid for Chrome, Firefox, and Safari", () => {
  const chromeManifest = JSON.parse(
    readFileSync(join(ROOT, "dist/chrome/manifest.json"), "utf8"),
  );
  assert.equal(chromeManifest.manifest_version, 3);
  assert.equal(chromeManifest.version, "1.0.1");
  assert.deepEqual(chromeManifest.permissions, ["activeTab"]);
  assert.equal(chromeManifest.homepage_url, "https://changemyhost.com/tools/");

  const ffManifest = JSON.parse(
    readFileSync(join(ROOT, "dist/firefox/manifest.json"), "utf8"),
  );
  assert.equal(ffManifest.version, "1.0.1");
  assert.equal(
    ffManifest.browser_specific_settings.gecko.id,
    "site-inspector@changemyhost.com",
  );
  assert.deepEqual(
    ffManifest.browser_specific_settings.gecko.data_collection_permissions.required,
    ["none"],
  );

  assert.equal(existsSync(join(ROOT, "dist/changemyhost-chrome-edge.zip")), true);
  assert.equal(existsSync(join(ROOT, "dist/changemyhost-firefox.zip")), true);
  assert.equal(
    existsSync(
      join(ROOT, "safari/Change My Host Inspector/Change My Host Inspector.xcodeproj"),
    ),
    true,
  );
});
