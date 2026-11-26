# Store Listing & Publishing Guide

## Core Metadata (All Stores)

- **Name:** `Change My Host — Site & Host Inspector`
- **Short description / Summary:**
  `One-click check for any site's web host, CDN, DNS, email (MX), CMS tech stack, SSL, and live TTFB speed.`
- **Homepage URL:** `https://changemyhost.com/tools/`
- **Support URL:** `https://changemyhost.com/contact/`
- **Privacy Policy URL:** `https://changemyhost.com/privacy/`
- **Support Email:** `hello@changemyhost.com`
- **Category:** Developer Tools / Web Development

### Full Store Description
Inspect the real infrastructure behind any website in one click—with zero sign-up.

Built by Change My Host (`https://changemyhost.com/`), Site & Host Inspector checks any open tab (or typed domain) and shows:
- **Web Host:** Identifies the hosting provider from headers, reverse DNS, and IP ownership (and tells you honestly if Cloudflare masks the origin).
- **CMS & Tech Stack:** Detects WordPress (plus WooCommerce, Elementor, Divi), Shopify, Next.js, Wix, Squarespace, Webflow, and more.
- **CDN & Firewall:** Spots Cloudflare and edge proxies.
- **DNS & Registrar:** Shows nameservers, DNS manager, domain registrar, and expiry date.
- **Email (MX) Provider:** Checks whether mail runs on Google Workspace, Microsoft 365, cPanel, or Cloudflare Email Routing so migrations never break email.
- **Live TTFB & SSL:** Measures server response time in milliseconds and verifies HTTPS.
- **One-Click Copy:** Copy a clean text report to your clipboard for client audits or migrations.

Privacy: The extension only reads the active tab's hostname when you click the icon, sends that domain to `https://changemyhost.com/api/lookup`, and does not track browsing history or collect personal data.

### Permission Justifications
- **`activeTab`:** Reads only the current tab's URL hostname when the user clicks the extension icon to inspect that site. No background tab reading or `<all_urls>` access.
- **`https://changemyhost.com/*` (host permission):** Calls Change My Host's public lookup API (`https://changemyhost.com/api/lookup`) to retrieve public DNS, RDAP, header, and TTFB results.

---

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
