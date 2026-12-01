# Store Listing & Publishing Guide

## Core Metadata (All Stores)

- **Name:** `Change My Host — Site & Host Inspector`
- **Short description / Summary:**
  `One-click check for any site's web host, CDN, DNS, email (MX), CMS tech stack, SSL, and live TTFB speed.`
- **Homepage URL:** `https://changemyhost.com/extension/`
- **Support URL:** `https://changemyhost.com/contact/`
- **Privacy Policy URL:** `https://changemyhost.com/privacy/`
- **Support Email:** `hello@changemyhost.com`
- **Category:** Developer Tools / Web Development

### Full Store Description
Inspect the infrastructure behind any website in one click, with no sign-up required.

Built by Change My Host, Site & Host Inspector checks the active tab or any domain you type and displays:
- Real web hosting provider (from server headers, reverse DNS, and IP ownership, noting when a CDN/WAF masks the origin)
- Transparent A–F (0–100) infrastructure health grade pinned onto the active tab
- 1-click QA Form Filler (`Alt+Shift+F` / right-click submenu to fill all fields, fill a single focused field, or clear forms) + visible & full-page stitched PNG screenshots
- Full Indexability & Crawlability Inspector (Meta Robots, HTTP X-Robots-Tag, path-specific robots.txt, 1-click `sitemap.xml` verification, Canonical, live OG/X Social Card preview & Google index shortcuts)
- Mobile & Responsive QA (horizontal overflow detector + selector overlay, viewport meta, tap-target check & 390/768/1280/1440 + side-by-side 390+1440 device preview launcher)
- Internal Broken & Redirect Link Checker (MD/CSV export), Box-Model Hover Inspector, Cookies & Session Viewer (flagging WP/Woo cache bypass), & Heavy Media (>300 KB) image audit
- Live Core Web Vitals (TTFB, LCP, CLS) and DNS/TCP/TLS/TTFB/DOM/Load waterfall
- Before / After Migration Diff & client-ready Migration Proof Markdown export
- One-click "Scan open tabs" launcher for the Bulk Agency Site Scanner (up to 25 sites)
- Chrome/Edge Side Panel & Firefox Sidebar docking while navigating across sites
- Tech stack, GTM/sGTM/Consent Mode v2 & live `window.dataLayer`, on-page SEO & overlays
- Live HTTP response headers, CDN cache HIT/MISS status, security headers & 5-network global DNS propagation

Privacy: Zero background tracking, zero analytics inside the extension. Runs strictly on click.

### Permission Justifications (v1.8.0 Reviewers)
- **`activeTab` & `scripting`:** Reads only the active tab's URL, DOM signals, and Navigation Timing vitals when the user clicks the toolbar icon (or **Active tab ↻**). No `<all_urls>` host access.
- **`contextMenus`:** Registers the **Change My Host** context submenu (**Fill forms (all fields)**, **Fill this single field**, **Clear forms**) so QA testers can populate or reset forms without opening the popup (zero browser permission warning prompt).
- **`optional_permissions: ["tabs"]`:** Requested **only** when the user explicitly clicks **Scan tabs** to collect open public URLs in the current window and pass their domains to `https://changemyhost.com/tools/bulk-audit/?sites=...`.
- **`sidePanel` (Chrome/Edge):** Allows the user to dock the inspector into the native browser Side Panel via the topbar button.
- **`storage`:** Stores local inspection history (max 20), pinned Before/After migration snapshots, and optional UI/QA-fill preferences locally.
- **`browsingData` & `cookies`:** Used strictly on user click of **Clear site data** or **Security → Cookies** actions for the inspected domain only.
- **`https://changemyhost.com/*` (host permission):** Queries public lookup APIs (`/api/lookup` and `/api/dns-propagation`) on user click.

---

## Automated Local Publishing (Zero GitHub Actions · macOS Keychain)

Store credentials live encrypted inside your macOS Keychain (`com.changemyhost.release`), never in plaintext repo files:

```bash
npm run setup-secrets -- status      # See ready vs missing stores + API dashboard links
npm run setup-secrets -- firefox     # Configure AMO JWT issuer & secret
npm run setup-secrets -- chrome      # Configure Chrome Web Store OAuth keys
npm run setup-secrets -- edge        # Configure Edge Partner Center API keys
npm run setup-secrets -- safari      # Configure App Store Connect .p8 key
npm run ship -- 1.9.0 --headline "Short release title" --notes "Point 1|Point 2"
```

## Publishing URLs & Packages

1. **Firefox Add-ons (Free, fastest review):**
   - Upload `dist/changemyhost-firefox.zip` at `https://addons.mozilla.org/developers/addon/submit/distribution`
   - Choose **On this site** (listed public add-on)
   - Data collection: `None` (already declared in `manifest.json`)
2. **Chrome Web Store ($5 one-time dev fee):**
   - Upload `dist/changemyhost-chrome-edge.zip` at `https://chrome.google.com/webstore/devconsole`
   - Store icon: `src/icons/icon-128.png`
   - Privacy practices: Single purpose (`Inspect the current website's hosting, DNS, MX email, CMS, SSL, and TTFB speed`), Data usage: None / Not sold.
3. **Microsoft Edge Add-ons (Free, same Chrome zip):**
   - Upload `dist/changemyhost-chrome-edge.zip` at `https://partner.microsoft.com/dashboard/microsoftedge/overview`
   - Store logo: `src/icons/icon-300.png` (or resize `src/icons/icon-512.png` if needed; Edge uses 300×300).
4. **Safari / Mac App Store ($99/yr Apple Developer):**
   - Open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode, select your Apple Developer Team under Signing & Capabilities for both targets (`Change My Host Inspector` and `Change My Host Inspector Extension`), then Archive & Distribute to App Store Connect.
