# Change My Host — Site & Host Inspector Extension

[![Change My Host Grade](https://changemyhost.com/api/badge?site=changemyhost.com)](https://changemyhost.com/audit/?site=changemyhost.com)

One click shows who hosts a website, how healthy it is, and what is on the page you have open. Works in Chrome, Edge, Firefox, and Safari on macOS.

## Install

- **Web overview & downloads:** https://changemyhost.com/extension/
- **Chrome / Edge:** https://chromewebstore.google.com/detail/fcnnmcdolgmhakofjldfaaiidnehinna
- **Firefox:** https://addons.mozilla.org/en-US/firefox/addon/changemyhost-site-inspector/
- **Safari (macOS):** not in the App Store yet. You can [build it yourself](#load-it-yourself).

## What it does

The popup has two views and remembers which one you used last.

**Standard** is for everyday use:

- Web host, CDN, DNS, email, platform, domain expiry, and server speed, with an A–F grade and the reasons for it
- Warnings worth acting on, such as no HTTPS or a domain about to expire
- Five quick checks of the open page: search indexing, title, description, main heading, and layout
- Copy the report, copy a share link, or take a screenshot

**Advanced** is for developers and agencies:

| Section | What is there |
| --- | --- |
| Tools | Fill and clear test forms, save visible or full-page screenshots, inspect styles, copy a curl command, clear site data, copy the report as Markdown, compare before and after a move, scan open tabs |
| Page | Mobile checks, elements that are too wide, preview windows at other sizes, speed on this visit, heavy images |
| Stack | Frameworks, analytics and services, tags and consent, `dataLayer`, fonts and colors |
| SEO | Indexing, sitemap, launch checks, on-page overlays, link checker, Google and share previews, headings, structured data |
| Security | Response headers, redirects, WordPress exposure, cookies |
| DNS | Six record types from five public resolvers |

Local and private sites (`localhost`, `.local`, `.test`, private IPs) are checked inside the browser only. Nothing about them is sent anywhere.

### Good to know

- The form filler never touches card, ID, one-time code, or captcha fields. Password fields are opt-in. Shortcuts are `Alt+Shift+F` and `Alt+Shift+C`, and you can change them in the browser's extension settings. Right-click a page for the same actions.
- A form embedded from another site may be out of reach. The popup says so when that happens.
- The link checker tests up to 50 links on the same site, without your cookies, and skips links that could change something, such as log out or delete. Links that need a login show as not confirmed, not as broken.
- Full-page screenshots stop at 12,000 pixels.
- Site lookups are cached by changemyhost.com for up to 6 hours, so a site you just moved can show its old host for a while.

## Privacy and permissions

There is no tracking, no analytics, and no account. The extension does nothing on a page until you click its icon, use its right-click menu, or press its shortcut. It opens a welcome page once, right after you install it.

Checking a site sends that site's domain to changemyhost.com and nothing else. Firefox calls this "browsing activity" and says so when you install. Three things go further, and only if you use them:

- **Scan open tabs** lists the domains first, lets you untick any, then sends the rest to changemyhost.com.
- **Follow tabs** in the side panel checks every public site you switch to. It is off by default.
- **Share preview** (Advanced → SEO) loads the page's own share image from wherever the site hosts it.

The page's own site also gets a few requests when you check it: `robots.txt`, `sitemap.xml`, `llms.txt`, and the page's headers. They carry no cookies.

| Permission | Why |
| --- | --- |
| `activeTab`, `scripting` | Read and mark up the page you clicked the icon on |
| `storage` | Keep the last 20 checks, saved "before" results, and settings on your device |
| `contextMenus` | Right-click menu for forms |
| `browsingData` (not Safari) | **Clear site data**, after you confirm. Saved data for the open site, and cookies for its whole domain |
| `cookies` | List and delete cookies that apply to a site, after you allow its domain |
| `sidePanel` (Chrome and Edge) | Open beside the page |
| `https://changemyhost.com/*` | Site and DNS lookups |
| `tabs` (optional) | Asked for by **Scan open tabs** and given back right after, or kept while **Follow tabs** is on |
| Access to one site (optional) | Asked for by the cookie viewer, for that domain and its subdomains only. **Remove access** gives it back |

## Browser differences

| | Chrome, Edge | Firefox | Safari |
| --- | --- | --- | --- |
| Oldest version | 123 | 140 (Android 142) | Whatever the Xcode project targets |
| Open beside the page | Side panel | Sidebar | Not available |
| Clear site data | Cookies, storage, cache | Cookies and storage; the reload skips the cache | Page storage only |
| LCP and layout shift | Yes | LCP only | Depends on the version |

## Develop

There are no dependencies to install. You need Node 22 or newer.

```bash
npm run build
```

```bash
npm test
```

```bash
npm run test:browser
```

- `build` writes `dist/chrome`, `dist/firefox`, `dist/safari`, and the two store ZIPs.
- `test` covers the logic and the packages. It builds first.
- `test:browser` uses the built extension in a real Chromium and Firefox against a fake site and a fake API, so it never contacts a live site. It looks for a Playwright Chromium and for Firefox in the usual places. Set `CHROMIUM_PATH` or `FIREFOX_PATH` to use others. Regular Chrome works too. A browser it cannot find is skipped. The Mac must be unlocked, or the popup will not open.
- `npm run build:safari` recreates the Xcode project. Run it only after adding a top-level file or folder to `src/`.
- `npm run hooks:install` runs the tests before each push.

### Where things are

| Path | Holds |
| --- | --- |
| `src/lib/` | Logic with no page or popup access, plus `browser.js`, the bridge to the extension APIs, and `storage.js` |
| `src/page/` | Scripts injected into the inspected page |
| `src/popup/` | One module per part of the popup. `state.js` holds what is being inspected, `session.js` changes it |
| `src/background.js` | Right-click menu and shortcuts |

### Load it yourself

- **Chrome, Edge:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, choose `dist/chrome`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, choose `dist/firefox/manifest.json`.
- **Safari:** run `npm run build`, open `safari/Change My Host Inspector/Change My Host Inspector.xcodeproj` in Xcode, and click Run.

### Release

`npm run ship` bumps the version, pushes `main`, creates a GitHub release, uploads to the stores, and deploys the website. It only runs from `main`. Preview it first:

```bash
npm run ship -- 1.9.0 --dry-run
```

Store texts and account setup are in [STORE_LISTINGS.md](STORE_LISTINGS.md). Release notes are on the [extension page](https://changemyhost.com/extension/).
