# Change My Host — Site & Host Inspector Extension

One-click browser extension for Chrome, Edge, Firefox, and Safari that inspects any website's real host, CDN/WAF, DNS nameservers, email (MX) provider, CMS/tech stack, SSL, and live TTFB speed via `https://changemyhost.com/api/lookup`.

## Build & Test

```bash
npm run build   # Generates dist/changemyhost-chrome-edge.zip, dist/changemyhost-firefox.zip, and safari/ Xcode project
npm test        # Runs unit tests and verifies all build artifacts
```

## Load Locally

- **Chrome / Edge:** Open `chrome://extensions`, enable Developer mode, click **Load unpacked**, select `dist/chrome/`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, select `dist/firefox/manifest.json`.
- **Safari:** Open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode and press Run.
