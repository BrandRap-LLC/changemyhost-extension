# Change My Host — Site & Host Inspector Extension

[![Change My Host Grade](https://changemyhost.com/api/badge?site=changemyhost.com)](https://changemyhost.com/audit/?site=changemyhost.com)

One-click browser extension (`v1.5.0`) for Chrome, Edge, Firefox, and Safari (macOS) that inspects any live website's real host, A–F health grade, live Core Web Vitals waterfall, Before/After Migration Diff, tech stack, GTM/sGTM & `window.dataLayer`, Consent Mode v2, on-page SEO & overlays, typography/colors, live HTTP headers & CDN cache, and 5-network DNS propagation.

## What's New in v1.5.0

- **1-Click Scan All Open Tabs:** Click **Scan open tabs** (requests optional `tabs` permission on demand) to send up to 25 unique open-tab domains straight into `https://changemyhost.com/tools/bulk-audit/?sites=...`.
- **Before / After Migration Diff & Proof Export:** Pin any domain's baseline locally (`Pin Before`), verify TTFB drop, IP cutover, grade gain, and SPF/DMARC parity after migration, and copy a client-ready **Migration Proof** Markdown summary.
- **Live Core Web Vitals & Timing Waterfall:** Captures live active-tab `PerformanceNavigationTiming`, LCP, CLS, transfer size, and request count directly in Overview (works even on staging or logged-in sites).
- **Side Panel / Sidebar Mode:** Dock the inspector into Chrome/Edge Side Panel or Firefox Sidebar (`Side Panel` button in top bar) while clicking across pages.
- **Contextual, Dismissible Renewal-Shock Alerts:** Flags known high-renewal hosts or slow C–F sites with transparent renewal data and a persistent **Hide tips** option.
- **First-Install Quick-Start Guide:** Opens `https://changemyhost.com/extension/welcome/` once on fresh install.

## What's Inside (`v1.4.0` baseline)

- **Overview Tab & A–F Site Grade:** Scores HTTPS/redirects, live TTFB speed, HSTS & hardening headers, SPF/DMARC email safety, WordPress exposure, and Consent Mode / tracking QA alerts — and pins an A–F badge on the active tab.
- **Stack Tab (Tech, Tracking & Design):** Expanded Wappalyzer-style tech fingerprints, GTM/sGTM/GA4/pixel IDs, expandable `window.dataLayer` event timeline (`Copy dataLayer`), Consent Mode v2 + CMP detection, and clickable Fonts & Hex color swatches.
- **SEO Tab & Page Overlays:** Live Google SERP preview, H1–H6 heading hierarchy, word/link/image counts, launch guardrails (`robots.txt`/`sitemap.xml`/`llms.txt`), JSON-LD/Open Graph cards, and 1-click visual overlays (`Headings`, `Missing alt`, `Nofollow`).
- **Security & DNS Tabs:** Live same-origin `HEAD` HTTP response headers + CDN cache `HIT`/`MISS` badge, redirect hops, WordPress probes (`xmlrpc.php`, `/users`), and 5-network global DNS propagation (`A`, `MX`, `NS`, `TXT`, `CNAME`, `AAAA`).
- **Quick Dev Bar & Exports:** One-click `Clear site data` + hard reload, `Inspect font/color` hover pill, `Copy curl`, plus Markdown, plain text, CSV, and shareable `/audit/` links.

## Install

- **Web overview & downloads:** https://changemyhost.com/extension/
- **Chrome / Edge:** https://chromewebstore.google.com/detail/fcnnmcdolgmhakofjldfaaiidnehinna
- **Firefox:** https://addons.mozilla.org/en-US/firefox/addon/changemyhost-site-inspector/
- **Safari (macOS):** https://apps.apple.com/app/id6839954295

## Privacy & Permissions

Runs strictly on demand when you click the toolbar icon. Zero background tracking, zero analytics inside the extension, zero accounts required.

- `activeTab` & `scripting`: reads the active tab's URL, DOM signals, Core Web Vitals timing, and runs page overlays or Clear/Inspect helpers only when clicked.
- `storage`: stores recent local domain checks (max 20), pinned Before/After migration snapshots, and optional UI tip preferences locally in browser storage.
- `sidePanel` (Chrome/Edge): docks the popup into the browser Side Panel when you click **Side Panel**.
- `optional_permissions: ["tabs"]`: requested **only** when you click **Scan open tabs** to read open tab hostnames in the current window for the Bulk Agency Scanner (or auto-refresh in Side Panel mode).
- `browsingData` & `cookies`: clears cache/storage/cookies ONLY for the active site's origin when you click **Clear site data**.
- `host_permissions` (`https://changemyhost.com/*`): queries `https://changemyhost.com/api/lookup` and `/api/dns-propagation`.

## Build & Test

```bash
npm run build   # Generates dist/changemyhost-chrome-edge.zip, dist/changemyhost-firefox.zip, and safari/ Xcode project
npm test        # Runs unit tests and verifies all build artifacts
```

## Load Locally

- **Chrome / Edge:** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select `dist/chrome/`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, select `dist/firefox/manifest.json`.
- **Safari (macOS):** Open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode and click Run.
