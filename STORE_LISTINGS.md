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
See who hosts any website, how healthy it is, and what is on the page you have open. One click, no sign-up.

STANDARD VIEW
- Web host, CDN, DNS, email provider, platform, domain expiry, and server speed
- An A–F grade with the reasons behind it
- Warnings worth acting on, such as no HTTPS or a domain about to expire
- Quick checks of the open page: search indexing, title, description, main heading, and layout
- Copy the report, share a link, or take a screenshot

ADVANCED VIEW
- Fill and clear test forms, with a right-click menu and shortcuts. Card, ID, and captcha fields are never filled
- Save visible or full-page screenshots
- Check indexing, robots.txt, sitemap, headings, structured data, and share previews
- Find broken links and elements that are too wide for phones
- See frameworks, tags, consent mode, dataLayer, fonts, and colors
- See response headers, redirects, cookies, and DNS from five public resolvers
- Compare a site before and after a hosting move
- Send the sites in your open tabs to the bulk scanner, after you choose which

PRIVACY
No tracking, no analytics, no account. Nothing runs on a page until you use the extension there. Checking a site sends its domain to changemyhost.com and nothing else. Local sites are checked inside your browser only.

Available on Chrome, Edge, Firefox, and Safari. Some tools differ by browser.

### Permission Justifications (for reviewers)
- **`activeTab`, `scripting`:** Read and mark up the page the user invoked the extension on (toolbar icon, right-click menu, or shortcut). All injected code ships in the package.
- **`storage`:** The last 20 checks, saved "before" results, and settings, kept on the device.
- **`contextMenus`:** Right-click items to fill all fields, fill one field, and clear forms.
- **`browsingData`:** **Clear site data**, after the user confirms. Removes saved data for the open site and cookies for its registered domain. Not requested in Safari.
- **`cookies`:** Lists and deletes cookies for the inspected site, only after the user allows its domain. Cookie values are never shown, copied, or sent.
- **`sidePanel` (Chrome, Edge):** Opens the inspector beside the page.
- **`https://changemyhost.com/*`:** `/api/lookup` and `/api/dns-propagation`, which receive the inspected domain and, for DNS, the record type.
- **Optional `tabs`:** Requested when the user clicks **Scan open tabs**, to list the open sites for them to choose from, and removed right after. Also requested if the user turns on **Follow tabs** in the side panel.
- **Optional `*://*/*`:** Declared so the cookie viewer can ask for **one domain at a time**. The extension never asks for all sites.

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
   - Data collection: `Browsing activity` (already declared in `manifest.json`), because a lookup sends the checked domain to changemyhost.com
2. **Chrome Web Store ($5 one-time dev fee):**
   - Upload `dist/changemyhost-chrome-edge.zip` at `https://chrome.google.com/webstore/devconsole`
   - Store icon: `src/icons/icon-128.png`
   - Privacy practices: Single purpose (`Inspect the current website's hosting, DNS, MX email, CMS, SSL, and TTFB speed`), Data usage: tick **Web history** (a lookup sends the checked domain to changemyhost.com), then read each certification and tick it only if it is true for the website too.
3. **Microsoft Edge Add-ons (Free, same Chrome zip):**
   - Upload `dist/changemyhost-chrome-edge.zip` at `https://partner.microsoft.com/dashboard/microsoftedge/overview`
   - Store logo: `src/icons/icon-300.png` (or resize `src/icons/icon-512.png` if needed; Edge uses 300×300).
4. **Safari / Mac App Store ($99/yr Apple Developer):**
   - Run `npm run build` first, because the project takes its files from `dist/safari`.
   - Open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode, select your Apple Developer Team under Signing & Capabilities for both targets (`Change My Host Inspector` and `Change My Host Inspector Extension`), then Archive & Distribute to App Store Connect.
