// Overlays, style inspector, link checker, sitemap fetch and full-page capture. Injected after
// common.js. Nothing here edits page text or inline styles, so turning a tool off restores the page.
(() => {
  const cmh = (globalThis.__cmh ??= {});

  // ---- Overlays ----

  const OVERLAY_CSS = {
    headings: [1, 2, 3, 4, 5, 6]
      .map(
        (n) =>
          `h${n}{outline:2px dotted #6d28d9!important}h${n}::before{content:"H${n}"!important;display:inline-block!important;margin-right:6px;padding:1px 5px;border-radius:4px;background:#5b21b6;color:#fde047;font:800 11px/1.2 monospace;vertical-align:middle}`,
      )
      .join(""),
    "missing-alt": "img:not([alt]){outline:3px dashed #dc2626!important;outline-offset:2px!important}",
    nofollow:
      'a[rel~="nofollow"],a[rel~="sponsored"],a[rel~="ugc"]{outline:2px solid #d97706!important;background:rgba(253,224,71,.35)!important}',
    overflow: "[data-cmh-overflow]{outline:3px solid #ec4899!important;outline-offset:-1px!important}",
  };

  cmh.activeOverlays = () => Object.keys(OVERLAY_CSS).filter((mode) => cmh.hasStyle(`overlay-${mode}`));

  /** Switches one overlay and returns every overlay now showing, plus how much this one marked. */
  cmh.toggleOverlay = (mode) => {
    const on = !cmh.hasStyle(`overlay-${mode}`);
    cmh.setStyle(`overlay-${mode}`, on ? OVERLAY_CSS[mode] : "");
    let count = 0;
    if (mode === "overflow") {
      for (const el of document.querySelectorAll("[data-cmh-overflow]")) el.removeAttribute("data-cmh-overflow");
      if (on) {
        const found = cmh.findOverflowing(500);
        for (const el of found) el.setAttribute("data-cmh-overflow", "");
        count = found.length;
      }
    } else if (on) {
      const selector = {
        headings: "h1,h2,h3,h4,h5,h6",
        "missing-alt": "img:not([alt])",
        nofollow: 'a[rel~="nofollow"],a[rel~="sponsored"],a[rel~="ugc"]',
      }[mode];
      count = document.querySelectorAll(selector).length;
    }
    return { active: cmh.activeOverlays(), count };
  };

  const flash = (el) => {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.setAttribute("data-cmh-flash", "");
    cmh.setStyle("flash", "[data-cmh-flash]{outline:4px solid #ec4899!important}");
    setTimeout(() => {
      el.removeAttribute("data-cmh-flash");
      if (!document.querySelector("[data-cmh-flash]")) cmh.setStyle("flash", "");
    }, 2200);
  };

  cmh.showOverflowing = (description) => {
    const el = cmh.findOverflowing(500).find((item) => cmh.describe(item) === description);
    if (el) flash(el);
    return Boolean(el);
  };

  // ---- Style inspector ----

  const toHex = (value) => {
    const m = String(value).match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
    if (!m) return value;
    if (m[4] !== undefined && Number(m[4]) === 0) return "transparent";
    return `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
  };

  const boxSides = (t, r, b, l) => {
    if (t === r && r === b && b === l) return t;
    return t === b && l === r ? `${t} ${r}` : `${t} ${r} ${b} ${l}`;
  };

  const describeStyle = (el) => {
    const st = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const font = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    const radius = st.borderRadius && st.borderRadius !== "0px" ? ` | rad ${st.borderRadius}` : "";
    return [
      `${cmh.describe(el)} (${Math.round(rect.width)}×${Math.round(rect.height)}px)`,
      `pad ${boxSides(st.paddingTop, st.paddingRight, st.paddingBottom, st.paddingLeft)} | mar ${boxSides(st.marginTop, st.marginRight, st.marginBottom, st.marginLeft)}${radius}`,
      `${font} ${st.fontSize} w${st.fontWeight} | text ${toHex(st.color)} | bg ${toHex(st.backgroundColor)}`,
    ].join("\n");
  };

  cmh.inspectorActive = () => Boolean(cmh.stopInspector);

  /** Starts the hover inspector, or stops it if it is running. Returns true when it is now on. */
  cmh.toggleInspector = () => {
    if (cmh.stopInspector) {
      cmh.stopInspector();
      return false;
    }
    const tip = document.createElement("div");
    tip.style.cssText =
      "all:initial;position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;background:#111827;color:#f9fafb;border:2px solid #fde047;border-radius:10px;padding:7px 10px;font:600 12px/1.4 ui-monospace,Menlo,monospace;box-shadow:0 8px 24px rgba(0,0,0,.45);max-width:320px;white-space:pre-line;";
    tip.textContent = "Point at anything on the page. Click copies its styles, Esc stops.";
    document.documentElement.append(tip);
    cmh.setStyle("inspector", "[data-cmh-hover]{outline:2px dashed #b45309!important;box-shadow:0 0 0 2px #fde047!important}");

    let current = null;
    const onMove = (ev) => {
      const el = ev.target;
      if (!(el instanceof Element)) return;
      if (el !== current) {
        current?.removeAttribute("data-cmh-hover");
        const text = describeStyle(el);
        el.setAttribute("data-cmh-hover", "");
        current = el;
        tip.textContent = `${text}\nClick copies · Esc stops`;
      }
      const rect = tip.getBoundingClientRect();
      tip.style.left = `${Math.max(4, Math.min(innerWidth - rect.width - 8, ev.clientX + 14))}px`;
      tip.style.top = `${Math.max(4, Math.min(innerHeight - rect.height - 8, ev.clientY + 14))}px`;
    };
    const onClick = (ev) => {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const el = current;
      cmh.stopInspector();
      if (!el) return;
      const copying = navigator.clipboard?.writeText(describeStyle(el)) ?? Promise.reject(new Error("no clipboard"));
      copying.then(
        () => cmh.toast("styles copied"),
        () => cmh.toast("this page blocked copying"),
      );
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") cmh.stopInspector();
    };
    cmh.stopInspector = () => {
      current?.removeAttribute("data-cmh-hover");
      removeEventListener("mousemove", onMove, true);
      removeEventListener("click", onClick, true);
      removeEventListener("keydown", onKey, true);
      cmh.setStyle("inspector", "");
      tip.remove();
      cmh.stopInspector = null;
    };
    addEventListener("mousemove", onMove, true);
    addEventListener("click", onClick, true);
    addEventListener("keydown", onKey, true);
    return true;
  };

  // ---- Link checker ----

  // Requesting these can change something even without cookies, so they are never fetched.
  const UNSAFE_LINK_RE =
    /log-?_?out|sign-?_?out|log-?_?off|delete|remove|unsubscribe|add[-_]to[-_]?(?:cart|wishlist)|cancel|[?&](?:action|do|nonce|_wpnonce|token)=/i;
  const MAX_LINKS = 50;

  cmh.clearLinkMarks = () => {
    for (const el of document.querySelectorAll("[data-cmh-link]")) el.removeAttribute("data-cmh-link");
    for (const el of document.querySelectorAll("[data-cmh-link-url]")) el.removeAttribute("data-cmh-link-url");
    cmh.setStyle("links", "");
  };

  const checkLink = async (url) => {
    const request = (method, redirect = "follow") =>
      fetch(url, { method, redirect, credentials: "omit", signal: AbortSignal.timeout(5000) });
    try {
      let res = await request("HEAD");
      // Some servers answer HEAD wrongly, so a failure is only believed from GET.
      if (res.status >= 400) {
        res = await request("GET");
        res.body?.cancel().catch(() => {});
      }
      if (res.status === 404 || res.status === 410 || res.status >= 500) return { status: res.status, kind: "broken" };
      // Needs a login, or the site is limiting automated requests. Visitors may see a working page.
      if (res.status >= 400) return { status: res.status, kind: "unverified" };
      return res.redirected ? { status: "3xx", kind: "redirect" } : { status: res.status, kind: "ok" };
    } catch (err) {
      if (err?.name === "TimeoutError") return { status: "Timeout", kind: "unverified" };
      // A redirect to another site cannot be followed from the page, but it can be recognised.
      const manual = await request("HEAD", "manual").catch(() => null);
      return manual?.type === "opaqueredirect"
        ? { status: "3xx", kind: "redirect" }
        : { status: "ERR", kind: "unverified" };
    }
  };

  cmh.checkLinks = async () => {
    cmh.clearLinkMarks();
    const targets = new Map();
    const counts = { external: 0, unsafe: 0, overLimit: 0 };
    for (const a of document.querySelectorAll("a[href]")) {
      let u;
      try {
        u = new URL(a.href, location.href);
      } catch {
        continue;
      }
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      if (u.origin !== location.origin) {
        counts.external += 1;
        continue;
      }
      const key = u.pathname + u.search;
      if (u.hash && key === location.pathname + location.search) continue;
      if (targets.has(key)) targets.get(key).els.push(a);
      else if (UNSAFE_LINK_RE.test(key) || a.hasAttribute("download")) counts.unsafe += 1;
      else if (targets.size >= MAX_LINKS) counts.overLimit += 1;
      else targets.set(key, { els: [a], text: (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80) });
    }

    const queue = [...targets];
    const issues = [];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [url, { els, text }] = next;
        const result = await checkLink(url);
        if (result.kind === "ok") continue;
        issues.push({ url, text, ...result });
        for (const el of els) {
          el.setAttribute("data-cmh-link-url", url);
          if (result.kind === "broken") el.setAttribute("data-cmh-link", String(result.status));
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    cmh.setStyle(
      "links",
      '[data-cmh-link]{outline:2px dashed #dc2626!important}[data-cmh-link]::after{content:attr(data-cmh-link);margin-left:4px;padding:1px 4px;border-radius:4px;background:#dc2626;color:#fff;font:800 11px/1.2 monospace}',
    );
    const order = { broken: 0, redirect: 1, unverified: 2 };
    issues.sort((a, b) => order[a.kind] - order[b.kind]);
    return { checked: targets.size, issues, ...counts };
  };

  cmh.showLink = (url) => {
    const el = [...document.querySelectorAll("[data-cmh-link-url]")].find(
      (a) => a.getAttribute("data-cmh-link-url") === url,
    );
    if (el) flash(el);
    return Boolean(el);
  };

  // ---- Sitemap ----

  const MAX_SITEMAP_CHARS = 5_000_000;

  cmh.fetchSitemap = async (hint) => {
    for (const url of new Set([hint, `${location.origin}/sitemap.xml`, `${location.origin}/sitemap_index.xml`])) {
      if (!url) continue;
      try {
        const res = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(6000) });
        if (!res.ok) continue;
        const text = await res.text();
        if (/<(?:[\w-]+:)?(?:urlset|sitemapindex)\b/i.test(text.slice(0, 5000))) {
          return { url: res.url, text: text.slice(0, MAX_SITEMAP_CHARS), truncated: text.length > MAX_SITEMAP_CHARS };
        }
      } catch {
        // Not reachable from this page. Try the next usual address.
      }
    }
    return null;
  };

  // ---- Clear storage ----

  /** Clears what scripts on this page can reach. Returns false if the page blocked any of it. */
  cmh.clearPageStorage = async () => {
    let ok = true;
    const attempt = async (fn) => {
      try {
        await fn();
      } catch {
        ok = false;
      }
    };
    await attempt(() => localStorage.clear());
    await attempt(() => sessionStorage.clear());
    if (globalThis.caches) {
      await attempt(async () => {
        for (const key of await caches.keys()) await caches.delete(key);
      });
    }
    return ok;
  };

  // ---- Full-page capture ----

  // Kept on the registry, like the inspector: every call injects this file again, and a variable here
  // would start over each time.
  cmh.capture ??= null;

  cmh.endCapture = () => {
    if (!cmh.capture) return;
    clearTimeout(cmh.capture.timer);
    cmh.setStyle("capture", "");
    for (const el of document.querySelectorAll("[data-cmh-capture-hidden]")) el.removeAttribute("data-cmh-capture-hidden");
    window.scrollTo({ left: cmh.capture.x, top: cmh.capture.y, behavior: "instant" });
    cmh.capture = null;
  };

  // Closing the popup mid-capture stops the calls, so the page puts itself back.
  const keepAlive = () => {
    clearTimeout(cmh.capture.timer);
    cmh.capture.timer = setTimeout(cmh.endCapture, 5000);
  };

  cmh.startCapture = () => {
    cmh.endCapture();
    cmh.capture = { x: scrollX, y: scrollY, timer: 0 };
    keepAlive();
    cmh.setStyle("capture", "html{scrollbar-width:none!important}[data-cmh-capture-hidden]{visibility:hidden!important}");
    const root = document.documentElement;
    return {
      height: Math.max(root.scrollHeight, document.body?.scrollHeight ?? 0, innerHeight),
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
    };
  };

  /** Scrolls to y and returns where the page really ended up. */
  cmh.captureScroll = (y) => {
    if (!cmh.capture) return null;
    keepAlive();
    if (y > 0) {
      for (const el of document.body?.getElementsByTagName("*") ?? []) {
        if (/fixed|sticky/.test(getComputedStyle(el).position)) el.setAttribute("data-cmh-capture-hidden", "");
      }
    }
    window.scrollTo({ left: 0, top: y, behavior: "instant" });
    return scrollY;
  };
})();
