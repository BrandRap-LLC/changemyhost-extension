// Cases that were wrong in released versions, plus hostile or damaged input.
import assert from "node:assert/strict";
import test from "node:test";
import { generateQaFormProfile } from "../src/lib/forms.js";
import { analyzeMobileReadiness, analyzePerformanceVitals, classifyCookie, formatCurlCommand } from "../src/lib/health.js";
import {
  buildBulkAuditUrl, cookieAppliesToHost, cookieRemovalUrl, extractHostname, extractLocalDevHost, siteMatchPattern,
} from "../src/lib/hosts.js";
import { analyzeScan } from "../src/lib/live.js";
import {
  buildMigrationSnapshot, cleanHistory, cleanSnapshots, computeMigrationDiff, computeSiteGrade, formatHistoryCsv,
  formatMarkdownReport, formatMigrationProofMarkdown, formatPlainTextReport, normalizeReport, upsertHistory,
} from "../src/lib/report.js";
import {
  analyzeIndexability, analyzeSiteAudit, evaluateRobotsTxtForPath, formatBrokenLinksExport, parseSitemapXml,
} from "../src/lib/seo.js";
import { csvCell } from "../src/lib/util.js";
import "../src/page/forms.js";

const classify = globalThis.__cmh.classifyField;

test("local and private names are never treated as public, so they never reach the API", () => {
  const local = [
    "http://localhost:3000", "http://localhost.", "http://intranet/", "http://app.local", "http://shop.test", "http://nas.lan",
    "http://wiki.internal", "http://jira.corp", "http://nas.home", "http://pc.localdomain", "http://10.1.2.3", "http://172.16.0.1", "http://192.168.0.5:8080", "http://169.254.1.1",
    "http://100.64.0.1", "http://127.1", "http://2130706433/", "http://0x7f000001/", "http://[::1]:8080/", "http://[fe80::1]/",
  ];
  for (const url of local) {
    assert.equal(extractHostname(url), null, url);
    assert.ok(extractLocalDevHost(url), url);
  }
  assert.deepEqual(buildBulkAuditUrl(local).domains, []);
});

test("typed input is accepted in the forms people use and rejected otherwise", () => {
  assert.equal(extractHostname("  HTTPS://Shop.Example.org:8443/a?b#c "), "shop.example.org");
  assert.equal(extractHostname("user:secret@example.org"), "example.org");
  assert.equal(extractHostname("münchen.de"), "xn--mnchen-3ya.de");
  assert.equal(extractHostname("example.org."), "example.org");
  for (const bad of ["", "   ", "two words.com x", "javascript:alert(1)", "file:///etc/hosts", "ftp://example.org", null, undefined, 42, {}]) {
    assert.equal(extractHostname(bad), null, String(bad));
  }
});

test("cookie helpers match only cookies the site would receive", () => {
  assert.equal(cookieAppliesToHost({ domain: ".example.org" }, "www.example.org"), true);
  assert.equal(cookieAppliesToHost({ domain: "example.org", hostOnly: true }, "www.example.org"), false);
  assert.equal(cookieAppliesToHost({ domain: "badexample.org" }, "example.org"), false);
  assert.equal(cookieAppliesToHost({ domain: "shop.example.org" }, "example.org"), false);
  assert.equal(cookieRemovalUrl({ domain: ".example.org", path: "/cart", secure: true }), "https://example.org/cart");
  assert.equal(siteMatchPattern("www.example.org"), "*://*.example.org/*");
  assert.equal(siteMatchPattern("127.0.0.1"), "*://127.0.0.1/*");
  assert.equal("value" in classifyCookie({ name: "sid", value: "secret" }), false);
});

test("block pages, error pages and unfinished checks get no grade", () => {
  const answer = (over) => ({
    domain: "shop.com",
    reachable: true,
    email: { name: "Google Workspace" },
    emailAuth: { spf: true, dmarc: true },
    speed: { ms: 90, https: true, redirectsToHttps: true },
    security: { headers: { hsts: true, csp: true, xFrameOptions: true, xContentTypeOptions: true } },
    http: { status: 200 },
    ...over,
  });
  const graded = normalizeReport(answer());
  assert.equal(graded.notGraded, undefined);
  assert.equal(computeSiteGrade(graded).grade, "A");

  // With and without `state`, which older API answers do not send.
  const cases = [
    [{ http: { status: 403 } }, "blocked"],
    [{ http: { status: 200 }, state: "blocked" }, "blocked"],
    [{ http: { status: 404 } }, "error"],
    [{ http: { status: 503 } }, "error"],
    [{ http: { status: 522 } }, "unreachable"],
    [{ state: "ok", unchecked: ["email"] }, "incomplete"],
    [{ state: "ok", unchecked: ["emailAuth"], emailAuth: undefined }, "incomplete"],
  ];
  for (const [over, expected] of cases) {
    const report = normalizeReport(answer(over));
    const grade = computeSiteGrade(report);
    assert.equal(report.notGraded, expected, JSON.stringify(over));
    assert.equal(grade.grade, null, JSON.stringify(over));
    assert.equal(grade.score, null);
    // Readings of a block or error page say nothing about the site.
    if (expected !== "incomplete") assert.equal(report.speed ?? report.security, undefined);
  }
  assert.equal(normalizeReport(answer({ http: { status: 522 } })).reachable, false);
  // No email on the domain: nothing is missing when SPF and DMARC were not checked.
  const noEmail = normalizeReport(answer({ email: { name: "No email on this domain" }, emailAuth: undefined, unchecked: ["emailAuth"] }));
  assert.equal(computeSiteGrade(noEmail).grade, "A");
});

test("a site that did not answer is not graded", () => {
  const dead = normalizeReport({ domain: "gone.org", reachable: false, dns: { name: "X", nameservers: ["a"] } });
  const grade = computeSiteGrade(dead);
  assert.equal(grade.grade, null);
  assert.equal(grade.score, null);
  assert.match(formatPlainTextReport(dead), /Not graded/);
  const diff = computeMigrationDiff(buildMigrationSnapshot(dead), buildMigrationSnapshot(dead));
  assert.equal(diff.verdict, "unknown");
  assert.equal(diff.scoreDelta, null);
  assert.equal(diff.ttfbDeltaMs, null);
});

test("normalizeReport survives wrong types and drops what it does not know", () => {
  assert.equal(normalizeReport(null), null);
  assert.equal(normalizeReport([]), null);
  assert.equal(normalizeReport({ domain: "" }), null);
  const report = normalizeReport({
    domain: "Example.org", reachable: "yes", host: "GoDaddy", email: { name: 5 }, speed: { ms: "fast", https: 1 },
    security: { headers: "none", redirects: { a: 1 } }, build: { name: "WordPress", addons: "x", evidence: [1, "ok"] }, extra: {},
  });
  assert.equal(report.domain, "example.org");
  assert.equal(report.reachable, false);
  assert.equal("extra" in report, false);
  for (const format of [formatMarkdownReport, formatPlainTextReport]) assert.match(format(report), /example\.org/);
});

test("saved data from older versions or damaged storage loads safely", () => {
  assert.deepEqual(cleanHistory("broken"), []);
  assert.deepEqual(cleanHistory([null, 3, {}, { domain: "a.org" }]), [{ domain: "a.org" }]);
  assert.equal(upsertHistory(undefined, { domain: "a.org" }).length, 1);
  assert.deepEqual(cleanSnapshots(null), {});
  assert.deepEqual(Object.keys(cleanSnapshots({ "a.org": { savedAt: "2026-01-01" }, "b.org": null, "c.org": {} })), ["a.org"]);
});

test("exports cannot run as spreadsheet formulas or break out of a table", () => {
  for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1"]) assert.match(csvCell(value), /^"?'/);
  assert.equal(csvCell("a\nb"), '"a\nb"');
  assert.match(formatHistoryCsv([{ domain: "a.org", host: "=cmd()" }]), /'=cmd\(\)/);
  const md = formatBrokenLinksExport([{ status: 404, url: "/x|y", text: "a | b\nc" }], "a.org", "md");
  assert.match(md, /a \\\| b c/);
});

test("the curl command cannot carry a shell injection", () => {
  const cmd = formatCurlCommand("https://example.org/?q=$(id)`id`';rm -rf ~;'");
  const inner = cmd.slice(cmd.indexOf("'") + 1, -1);
  assert.equal(inner.includes("'"), false);
  assert.equal(formatCurlCommand("javascript:alert(1)"), "");
});

test("robots.txt rules follow Google's matching", () => {
  const allowed = (txt, path) => evaluateRobotsTxtForPath(txt, path).allowed;
  assert.equal(allowed("User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow:", "/"), true);
  assert.equal(allowed("User-agent: Googlebot\nDisallow: /private\n\nUser-agent: *\nDisallow: /", "/page"), true);
  assert.equal(allowed("User-agent: *\nDisallow: /*.pdf$", "/a/b.pdf"), false);
  assert.equal(allowed("User-agent: *\nDisallow: /*.pdf$", "/a/b.pdf?x=1"), true);
  assert.equal(allowed("User-agent: *\nDisallow: /a\nAllow: /a", "/a"), true);
  assert.equal(allowed("", "/"), true);
});

test("hostile robots.txt and sitemap content is handled in linear time", () => {
  const started = performance.now();
  evaluateRobotsTxtForPath(`User-agent: *\nDisallow: /${"*a".repeat(5000)}$`, `/${"a".repeat(20_000)}b`);
  parseSitemapXml(`<urlset>${"<loc>".repeat(200_000)}`, "https://example.org/");
  parseSitemapXml(`<urlset><loc ${" ".repeat(200_000)}`, "https://example.org/");
  analyzeSiteAudit({ url: "https://e.org/" }, { robotsTxt: { status: 200, text: "\n".repeat(500_000) } });
  assert.ok(performance.now() - started < 3000, `took ${performance.now() - started} ms`);
});

test("sitemaps with CDATA, namespaces, and entities are read", () => {
  const xml = '<s:urlset xmlns:s="x"><s:url><s:loc><![CDATA[https://e.org/a?x=1&y=2]]></s:loc></s:url><s:url><s:loc> https://e.org/b?x=1&amp;y=2 </s:loc></s:url></s:urlset>';
  const out = parseSitemapXml(xml, "https://e.org/b?x=1&y=2");
  assert.equal(out.count, 2);
  assert.equal(out.containsCurrentUrl, true);
});

test("a web page served at /robots.txt or /sitemap.xml does not count as the file", () => {
  const html = { status: 200, isHtml: true, text: "<!doctype html>Disallow: /" };
  const audit = analyzeSiteAudit({ url: "https://e.org/" }, { robotsTxt: html, sitemapXml: html, llmsTxt: { status: 0 } });
  const detail = (id) => audit.guardrails.find((g) => g.id === id).detail;
  assert.match(detail("robots-txt"), /web page/);
  assert.match(detail("sitemap-xml"), /web page/);
  assert.match(detail("llms-txt"), /Could not be checked/);
  assert.deepEqual(audit.criticalTraps, []);
});

test("X-Robots-Tag aimed at one other crawler does not block the page", () => {
  const check = (value) =>
    analyzeIndexability({ url: "https://e.org/", canonical: "https://e.org/" }, { status: 404 }, { all: [["x-robots-tag", value]] }).status;
  assert.equal(check("otherbot: noindex"), "indexable");
  assert.equal(check("googlebot: noindex"), "blocked");
  assert.equal(check("max-snippet:-1"), "indexable");
  assert.equal(check("none"), "blocked");
});

test("vitals ignore missing and impossible numbers", () => {
  const v = analyzePerformanceVitals({ ttfbMs: -1, lcpMs: null, cls: NaN, loadMs: 100, domInteractiveMs: 50 });
  assert.equal(v.ttfbMs, null);
  assert.equal(v.lcpMs, null);
  assert.equal(v.cls, null);
});

test("a viewport that allows pinch zoom is not reported as locked", () => {
  const locked = (viewportMeta) => analyzeMobileReadiness({ innerWidth: 390, viewportMeta }).zoomLocked;
  assert.equal(locked("width=device-width, maximum-scale=5"), false);
  assert.equal(locked("width=device-width, user-scalable=yes"), false);
  assert.equal(locked("width=device-width, user-scalable=no"), true);
  assert.equal(locked("width=device-width, maximum-scale=1.0"), true);
});

test("form fields are recognised by whole words, and by autocomplete first", () => {
  const cases = [
    [{ name: "name" }, "fullName"], [{ name: "your-name" }, "fullName"], [{ name: "email_address" }, "email"],
    [{ name: "state" }, "state"], [{ name: "statement" }, "text"], [{ name: "city" }, "city"], [{ name: "capacity" }, "text"],
    [{ name: "cell" }, "phone"], [{ name: "cancellation" }, "text"], [{ name: "billingFirstName" }, "firstName"],
    [{ name: "user_name" }, "username"], [{ name: "company_name" }, "company"], [{ name: "street_address" }, "street"],
    [{ name: "x1", autocomplete: "section-a shipping postal-code" }, "zip"], [{ name: "f3", label: "Phone number" }, "phone"],
    [{ type: "time" }, "time"], [{ type: "month" }, "month"], [{ type: "week" }, "week"], [{ type: "datetime-local" }, "datetime"],
    [{ name: "phonenumber" }, "phone"], [{ name: "mobilephone" }, "phone"], [{ name: "companyname" }, "company"],
    [{ name: "streetaddress" }, "street"], [{ name: "cityname" }, "city"], [{ name: "websiteurl" }, "website"],
    [{ label: "Years of experience" }, "text"], [{ name: "postcard_message" }, "message"], [{ name: "business_card_title" }, "company"],
    [{ type: "range" }, "skip"], [{ type: "color" }, "skip"], [{ type: "file" }, "skip"], [{ tag: "TEXTAREA", name: "x" }, "message"],
  ];
  for (const [meta, expected] of cases) assert.equal(classify(meta), expected, JSON.stringify(meta));
});

test("payment, identity, code, and spam-trap fields are never filled", () => {
  const fields = [
    { name: "card_number" }, { name: "cardNumber" }, { name: "cvv" }, { name: "cc-exp" }, { label: "Credit card" }, { name: "ssn" },
    { label: "Social Security Number" }, { name: "iban" }, { name: "routing_number" }, { autocomplete: "one-time-code" },
    { name: "g-recaptcha-response", tag: "TEXTAREA" }, { name: "h-captcha-response", tag: "TEXTAREA" }, { name: "honeypot" },
    { name: "cc", autocomplete: "cc-csc" }, { type: "tel", name: "cardnumber" }, { label: "Cardholder name" }, { label: "Name on card" },
    { label: "Expiration date" }, { name: "securityCode" }, { tag: "SELECT", name: "exp_month" }, { label: "Debit card" },
    { label: "Driver's license number" }, { label: "Tax ID" }, { label: "Social Insurance Number" }, { name: "nationalId" },
    { label: "Verification code" }, { name: "sortCode" }, { name: "website", label: "Leave this blank" },
  ];
  for (const meta of fields) assert.equal(classify(meta, { fillPasswords: true }), "skip", JSON.stringify(meta));
  for (const junk of [null, undefined, 3, "x"]) assert.equal(classify(junk), "skip");
});

test("the QA profile gives valid values and reserved contact details", () => {
  const p = generateQaFormProfile("client.org", "", new Date("2026-03-04T05:06:07Z"));
  assert.match(p.email, /@example\.com$/);
  assert.match(p.time, /^\d\d:\d\d$/);
  assert.match(p.month, /^\d{4}-\d\d$/);
  assert.match(p.week, /^\d{4}-W\d\d$/);
  assert.match(p.datetime, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  assert.match(p.phone, /555/);
});

test("a raw page scan turns into findings even when most of it is empty", () => {
  assert.equal(analyzeScan(null), null);
  const file = { status: 404, isHtml: false, text: "" };
  const live = analyzeScan({
    snapshot: { url: "https://e.org/", protocol: "https:", assets: ["http://e.org/a.js"], urls: [], htmlHints: [], images: [], links: [], headings: [], jsonLdRaw: [] },
    siteFiles: { robotsTxt: file, sitemapXml: file, llmsTxt: file },
    headers: {}, design: { fonts: [], colors: [] }, timings: null, responsive: { innerWidth: 800 }, bytesByUrl: {},
    tracking: { urls: [], resourceUrls: [], gtmScriptUrls: [], inlineText: "var x='G-ABCDEF1234'" },
    main: { globals: [], hints: ["react"], runtime: {}, dataLayer: [] },
  });
  assert.equal(live.mixedContentCount, 1);
  assert.deepEqual(live.stack.frameworks, ["React"]);
  assert.equal(live.vitals, null);
  assert.equal(live.sitemapHint, "");
});

test("a Before saved by 1.8 is never compared by score, and a plain host move is called a move", () => {
  const site = (host, ip) =>
    normalizeReport({ domain: "e.org", reachable: true, host: { name: host }, server: { ip }, speed: { ms: 200, https: true, redirectsToHttps: true } });
  const old = { domain: "e.org", savedAt: "2026-11-01T00:00:00Z", host: "A", ip: "1.1.1.1", grade: "B", score: 82, ttfbMs: 200, spf: null, dmarc: null };
  const same = computeMigrationDiff(old, buildMigrationSnapshot(site("A", "1.1.1.1")));
  assert.equal(same.scoreDelta, null);
  assert.equal(same.verdict, "unchanged");
  assert.doesNotMatch(formatMigrationProofMarkdown(old, buildMigrationSnapshot(site("A", "1.1.1.1")), same), /pts/);
  assert.equal(computeMigrationDiff(buildMigrationSnapshot(site("A", "1.1.1.1")), buildMigrationSnapshot(site("B", "2.2.2.2"))).verdict, "moved");
});
