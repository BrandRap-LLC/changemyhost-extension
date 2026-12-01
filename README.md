# Change My Host — Site & Host Inspector Extension

[![Change My Host Grade](https://changemyhost.com/api/badge?site=changemyhost.com)](https://changemyhost.com/audit/?site=changemyhost.com)

One-click browser extension (`v1.8.0`) for Chrome, Edge, Firefox, and Safari (macOS) that replaces single-purpose stack, tag, indexability, form-filler, responsive, broken-link, cookie, and DNS add-ons with zero background tracking.

## What's New in v1.8.0

- **Right-Click "Change My Host" Submenu (`Fill all` / `Fill this single field` / `Clear forms`) + `Alt+Shift+C` & Copy Last Email:** Right-click inside any editable field to fill just that field (`fillSingleFieldInPage`), fill the entire page/iframe (`allFrames: true`), or clear filled fields—with **Copy last email** in `More ▾` and `Alt+Shift+C` keyboard clear.
- **Full-Page Stitched PNG Screenshot:** New **Full-page PNG** tool inside `More ▾` scrolls and stitches the entire page (auto-hides `position: fixed`/`sticky` headers after the first frame, capped at `12,000px`), keeping clipboard-first visible PNG copy (`Screenshot` + `↓`) intact.
- **SEO Live Social Card Preview + 1-Click `Check sitemap`:** Renders a live Open Graph / Twitter/X card preview (1.91:1 thumbnail, title/description, warning chips for missing `og:image`/`og:title` or truncation) and validates `sitemap.xml` / `sitemap_index.xml` for whether the active URL is indexed.
- **Box-Model Hover Inspector (`Font / box`) & Broken Links Filter/Export:** Hovering highlights elements cleanly with `tag.class (W×H px)`, padding, margin, radius, font, and colors (click copies CSS & box spec); Internal Link Check detects `3xx` redirects alongside broken links with **All / Broken / Redirects** filter pills + **Copy MD** & **CSV** export.

## v1.7.0 Highlights

- **Right-Click "Fill forms" Context Menu + All-Frames & Clear Forms:** Right-click any page or iframe (`HubSpot`/`Calendly`/`Typeform`), press `Alt+Shift+F`, or click **Fill forms** (`contextMenus` permission has zero browser install warnings). Supports randomized personas (`{{domain}}`, `{{ts}}`, `{{rand}}`), opt-in test passwords (`QaTest!2026#9`), React checkbox/radio triggers, search/honeypot skipping, and **Clear forms**.
- **Top 3-Pill Glance Bar & Dedicated Mobile Tab:** Clickable Grade · Indexability · Responsive summary pills right below the domain, streamlined 4-button action bar (+ **More ▾**), and a dedicated **Mobile** tab for responsive QA, Core Web Vitals, and heavy images.
- **Zero-False-Positive Full-DOM Overflow QA + Click-to-Locate:** Scans all visible elements cleanly ignoring clipped carousels/scroll containers; click offending selectors to scroll/flash on the page; toggle **Rotate ↻**, **Side-by-side 390 + 1440**, or custom `W×H` previews.
- **Local / Staging Dev Mode:** Inspect `localhost`, `.local`, `.test`, or private IP tabs directly for Form Filling, Responsive/Overflow, Indexability, Broken Links, Cookies, Vitals, and Screenshot without needing public DNS.
- **Clipboard Screenshot, Cookie Cache-Bypass Clearer & Indexability Polish:** Copies visible PNG to clipboard (`↓` saves file), filters/exports Cookies JSON or clears WP/Woo cache-bypass cookies in 1 click, scrolls to broken links cleanly, and checks meta refresh + hreflang + `robots.txt` / `sitemap.xml`.

## v1.6.0 Highlights

- **1-Click QA Form Filler (replaces Fake Filler):** Auto-fills visible inputs, textareas, selects, radios, and checkboxes (`Fill forms` or `Alt+Shift+F`) with realistic QA data + saved custom test email pattern (`qa+{{domain}}@yourdomain.com`), safely skipping hidden/honeypot/CAPTCHA/password/card fields.
- **Full Indexability & Crawlability Inspector (replaces Robots / Index add-ons):** Traffic-light badge evaluating `<meta name="robots">`, `<meta name="googlebot">`, HTTP `X-Robots-Tag`, path-specific `robots.txt` `Allow:`/`Disallow:` rules, and canonical status + 1-click Google `site:` URL/domain shortcuts.
- **Mobile & Responsive QA + Device Viewport Launcher:** Live viewport breakpoint + overflow detector (`0px` vs `+Npx` offending selectors), viewport meta check, body font & tap-target checks, **Overflow** visual highlighter overlay, and 1-click `390` / `768` / `1280` / `1440` device popup previews.
- **Internal Broken Link Checker (replaces Check My Links):** Scans up to 50 internal page links for `404`/`500` errors and highlights broken links inline.
- **Cookies & Session Viewer, Heavy Media Audit & 1-Click Screenshot:** Inspect/delete domain cookies and flag WordPress/WooCommerce cache-bypass cookies, audit images `>300 KB` or missing lazy-load, and save a clean PNG screenshot of the visible tab—with **zero new permissions**.

## v1.5.0 Highlights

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

## Build, Test & 1-Command Release

```bash
npm run build                        # Build Chrome/Edge & Firefox ZIPs + Safari version bump
npm test                             # Run unit tests + manifest/release checks
npm run hooks:install                # Install local .githooks/pre-push checks
npm run setup-secrets -- status      # Check Chrome / Firefox / Edge / Apple Keychain setup
npm run ship -- 1.9.0 --dry-run      # Preview bump -> build -> GitHub release -> stores -> website deploy
```

## Load Locally

- **Chrome / Edge:** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, select `dist/chrome/`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, select `dist/firefox/manifest.json`.
- **Safari (macOS):** Open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode and click Run.
