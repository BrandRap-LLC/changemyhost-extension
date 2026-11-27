# Change My Host — Site & Host Inspector Extension

[![Change My Host Grade](https://changemyhost.com/api/badge?site=changemyhost.com)](https://changemyhost.com/audit/?site=changemyhost.com)

One-click browser extension (`v1.2.0`) for Chrome, Edge, Firefox, and Safari (macOS) that inspects any live website's real host, A–F security grade, redirect chain, global DNS propagation, email auth (MX, SPF & DMARC), WordPress plugins/exposure, and live TTFB speed via `https://changemyhost.com/api/lookup`.

## What's Inside (`v1.2.0`)

- **A–F Site Grade & Toolbar Badge:** Scores HTTPS enforcement, live server TTFB speed, 6 security headers (`HSTS`, `CSP`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), SPF/DMARC email safety, and WordPress exposure — and pins an A–F badge on the active tab.
- **Security & Redirect Chain:** Traces full HTTP redirect hops and checks `xmlrpc.php`, WordPress REST user endpoint exposure, and mixed content.
- **5-Network Global DNS Propagation:** Queries `A`, `MX`, `NS`, `TXT`, `CNAME`, and `AAAA` records across Cloudflare, Google, AdGuard, DNS.SB, and Alibaba DNS right in the popup.
- **Web Host, CDN & Email (MX):** Identifies the underlying host (and flags when Cloudflare hides the origin), registrar expiry, mail provider, and direct host-migration guides across 13 hosts.
- **Client Exports:** Keeps local history (up to 20 domains) and copies Markdown, plain text, CSV, or shareable audit links (`https://changemyhost.com/audit/?site=<domain>`).

## Install

- **Web overview & downloads:** https://changemyhost.com/extension/
- **Chrome / Edge:** https://chromewebstore.google.com/detail/fcnnmcdolgmhakofjldfaaiidnehinna
- **Firefox:** https://addons.mozilla.org/en-US/firefox/addon/changemyhost-site-inspector/
- **Safari (macOS):** https://apps.apple.com/app/id6839954295

## Privacy & Permissions

Runs strictly on demand when you click the toolbar icon. Zero background tracking, zero analytics inside the extension, zero accounts required.

- `activeTab` & `scripting`: reads the active tab's URL and page DOM signals only on click.
- `storage`: stores recent local domain checks (max 20) and light/dark theme preference locally in browser storage.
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
