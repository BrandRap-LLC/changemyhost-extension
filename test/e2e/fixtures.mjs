// A fake internet for the browser tests: one local HTTPS server plays the inspected sites and the
// changemyhost.com API. Every other address is unreachable, so a test can never touch a live site.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync, crc32 } from "node:zlib";

export const SITE = "shop.cmh-fixture.com";
/** The real API answers with the registered domain, whatever host was asked about. */
export const ZONE = "cmh-fixture.com";
export const OTHER = "other.cmh-fixture.com";

function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 0, 0, 0, 0], 8);
  const pixels = deflateSync(Buffer.alloc((width + 1) * height, 120));
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))]);
}

const HOME = `<!doctype html><html lang="en"><head>
<title>Fixture shop with a title of a sensible length</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="A page with one of everything the inspector looks at, used only by the automated tests.">
<link rel="canonical" href="https://${SITE}/">
<meta property="og:title" content="Share title"><meta property="og:image" content="/og.png">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script>
<script>window.dataLayer=[{event:"page_view",el:document.documentElement},["consent","default",{ad_storage:"denied"}]];dataLayer[0].self=dataLayer[0];window.posthog={};window.beforeText=1</script>
<style>body{font:16px sans-serif;margin:20px}.wide{width:2400px;height:20px;background:#ddd}.bar{position:sticky;top:0;background:#fff}.tall{height:2600px}</style>
</head><body>
<div class="bar">Sticky header</div><h1>Fixture <span>shop</span></h1><h3>Skipped level</h3>
<form id="analytics" onsubmit="return false">
<input name="name"><input name="email_address"><input type="tel" name="phone"><input name="company_name">
<input name="state" maxlength="2"><input type="date" name="date"><input type="time" name="time"><input type="number" name="qty" min="10" max="20">
<input name="card_number"><input type="password" name="pw"><input name="honeypot" style="position:absolute;left:-9999px">
<input type="color" name="c" value="#123456"><select name="country"><option value="">Pick</option><option value="CA">Canada</option><option value="US">United States</option></select>
<label><input type="radio" name="plan" value="a">A</label><label><input type="radio" name="plan" value="b">B</label>
<label><input type="checkbox" name="agree" id="agree">I agree</label><textarea name="message"></textarea></form>
<img src="/og.png" alt="" width="40" height="20"><img src="/og.png" width="40" height="20" id="noalt">
<p><a href="/good">Good</a> <a href="/missing">Missing</a> <a href="/old">Old</a> <a href="/members">Members</a>
<a href="/logout">Log out</a> <a href="/cart?add-to-cart=5">Add</a> <a href="https://${OTHER}/" rel="nofollow">Other</a></p>
<div class="wide"></div><div class="tall"></div><p id="end">End</p></body></html>`;

const REPORT = {
  domain: ZONE,
  site: `https://${SITE}/`,
  reachable: true,
  host: { name: "GoDaddy", confidence: "likely", evidence: ["IP is on the GoDaddy network"] },
  build: { name: "WordPress", version: "6.8", addons: ["WooCommerce"], evidence: [] },
  dns: { name: "GoDaddy", nameservers: ["ns1.example.net"] },
  email: { name: "Google Workspace", evidence: [] },
  emailAuth: { spf: true, dmarc: false },
  registrar: { name: "GoDaddy", expires: "2031-01-01T00:00:00Z" },
  speed: { ms: 900, https: true, redirectsToHttps: true },
  server: { ip: "203.0.113.9", network: "Example" },
  security: {
    redirects: [{ url: `https://${SITE}/`, status: 200, ms: 30 }],
    headers: { hsts: true, csp: false, xFrameOptions: true, xContentTypeOptions: true, referrerPolicy: false, permissionsPolicy: false },
    wpExposed: { xmlrpc: true, usersApi: false },
  },
};

export async function startServer() {
  const dir = mkdtempSync(join(tmpdir(), "cmh-cert-"));
  execFileSync(
    "openssl",
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=cmh-test", "-keyout", "key.pem", "-out", "cert.pem"],
    { cwd: dir, stdio: "ignore" },
  );
  /** Every request, as "host/path", and what the API should do next. */
  const seen = [];
  const api = { status: 200, body: null, delayMs: 0, type: "application/json" };
  const pages = {
    "/": ["text/html", HOME],
    "/good": ["text/html", "ok"],
    "/og.png": ["image/png", png(1200, 630)],
    "/robots.txt": ["text/plain", `User-agent: *\nDisallow: /admin\nSitemap: https://${SITE}/map.xml`],
    "/map.xml": ["application/xml", `<urlset><url><loc>https://${SITE}/</loc></url><url><loc>https://${SITE}/good</loc></url></urlset>`],
  };
  const server = https.createServer({ key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) }, async (req, res) => {
    const host = String(req.headers.host).replace(/:\d+$/, "");
    const { pathname, searchParams } = new URL(req.url, `https://${host}`);
    seen.push({ host, path: req.url, method: req.method, cookie: req.headers.cookie ?? "" });
    const send = (status, type, body, headers = {}) => {
      res.writeHead(status, { "content-type": type, ...headers });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    if (host === "changemyhost.com") {
      if (pathname === "/api/lookup") {
        const { status, type, delayMs } = api;
        const body = api.body ?? JSON.stringify({ ...REPORT, domain: searchParams.get("site").split(".").slice(-2).join(".") });
        if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
        return send(status, type, body);
      }
      if (pathname === "/api/dns-propagation") {
        const resolvers = [
          { name: "Google", ip: "8.8.8.8", region: "US", ttl: 300, ms: 12, ok: true, error: "", records: ["203.0.113.9"] },
          { name: "Quad9", ip: "9.9.9.9", region: "EU", ttl: null, ms: null, ok: false, error: "timeout", records: [] },
        ];
        return send(200, "application/json", JSON.stringify({ status: "propagated", summary: "All the same", type: searchParams.get("type"), resolvers }));
      }
      return send(200, "text/html", "<title>Fake changemyhost.com</title>");
    }
    if (pathname === "/old") return send(301, "text/plain", "", { location: "/good" });
    if (pathname === "/members") return send(403, "text/plain", "no");
    const page = pages[pathname];
    if (!page) return send(404, "text/plain", "missing");
    return send(200, page[0], page[1], {
      "x-cache": "HIT",
      "set-cookie": ["wordpress_logged_in_x=secret; Path=/; HttpOnly; Secure", "theme=dark; Path=/"],
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    seen,
    api,
    port,
    reset() {
      seen.length = 0;
      Object.assign(api, { status: 200, body: null, delayMs: 0, type: "application/json" });
    },
    browserArgs: [
      "--ignore-certificate-errors",
      `--host-resolver-rules=MAP changemyhost.com 127.0.0.1:${port}, MAP *.cmh-fixture.com 127.0.0.1:${port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost`,
    ],
    close() {
      server.closeAllConnections();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
