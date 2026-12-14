// Read-only page scan. Injected after common.js and tools.js.
(() => {
  const cmh = (globalThis.__cmh ??= {});

  const attr = (selector, name) => document.querySelector(selector)?.getAttribute(name) ?? "";
  const meta = (key, by = "name") => attr(`meta[${by}="${key}" i]`, "content");
  const query = (selector, max) => [...document.querySelectorAll(selector)].slice(0, max);
  const squash = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);

  const MAX_TEXT_FILE = 512_000; // Google also stops reading robots.txt at 500 KiB.

  /** Requests one well-known file from the site, without cookies. */
  const getFile = async (path, readText = false) => {
    try {
      const res = await fetch(path, { credentials: "omit", signal: AbortSignal.timeout(4000) });
      let isHtml = /text\/html/i.test(res.headers.get("content-type") || "");
      let text = "";
      if (readText && res.ok) {
        text = (await res.text()).slice(0, MAX_TEXT_FILE);
        isHtml = /^\s*<(?:!doctype|html)/i.test(text);
      } else {
        res.body?.cancel().catch(() => {});
      }
      return { status: res.status, isHtml, text };
    } catch {
      return { status: 0, isHtml: false, text: "" };
    }
  };

  const getHeaders = async () => {
    try {
      const res = await fetch(location.href, {
        method: "HEAD",
        credentials: "omit",
        signal: AbortSignal.timeout(4000),
      });
      return Object.fromEntries(res.headers);
    } catch {
      return {};
    }
  };

  /** Past entries of a type the browser only hands to observers. */
  const bufferedEntries = (type) =>
    new Promise((resolve) => {
      if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes(type)) {
        resolve(null);
        return;
      }
      const observer = new PerformanceObserver((list) => done(list.getEntries()));
      const timer = setTimeout(() => done([]), 250);
      const done = (entries) => {
        clearTimeout(timer);
        observer.disconnect();
        resolve(entries);
      };
      observer.observe({ type, buffered: true });
    });

  /** CLS as Google defines it: the worst burst of shifts, not the lifetime total. */
  const worstShiftBurst = (entries) => {
    let worst = 0;
    let burst = 0;
    let first = 0;
    let last = 0;
    for (const entry of entries) {
      if (entry.hadRecentInput) continue;
      const continues = burst > 0 && entry.startTime - last < 1000 && entry.startTime - first < 5000;
      if (!continues) {
        burst = 0;
        first = entry.startTime;
      }
      burst += entry.value;
      last = entry.startTime;
      worst = Math.max(worst, burst);
    }
    return worst;
  };

  const readTimings = async (resources) => {
    const [lcpEntries, shifts] = await Promise.all([
      bufferedEntries("largest-contentful-paint"),
      bufferedEntries("layout-shift"),
    ]);
    const nav = performance.getEntriesByType("navigation")[0];
    if (!nav) return null;
    const lcp = lcpEntries?.at(-1);
    const tlsStart = nav.secureConnectionStart;
    return {
      dnsMs: nav.domainLookupEnd - nav.domainLookupStart,
      tcpMs: (tlsStart > 0 ? tlsStart : nav.connectEnd) - nav.connectStart,
      tlsMs: tlsStart > 0 ? nav.connectEnd - tlsStart : null,
      waitMs: nav.requestStart > 0 && nav.responseStart > 0 ? nav.responseStart - nav.requestStart : null,
      ttfbMs: nav.responseStart > 0 ? nav.responseStart - nav.startTime : null,
      domInteractiveMs: nav.domInteractive > 0 ? nav.domInteractive : null,
      loadMs: nav.loadEventEnd > 0 ? nav.loadEventEnd : null,
      lcpMs: lcp ? lcp.renderTime || lcp.loadTime || lcp.startTime : null,
      cls: shifts ? worstShiftBurst(shifts) : null,
      requestCount: resources.length,
      totalTransferBytes: resources.reduce((sum, r) => sum + (r.transferSize || 0), nav.transferSize || 0),
      protocol: nav.nextHopProtocol || "",
    };
  };

  const readResponsive = () => ({
    innerWidth,
    innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    dpr: devicePixelRatio,
    viewportMeta: meta("viewport"),
    bodyFontPx: document.body ? parseFloat(getComputedStyle(document.body).fontSize) : null,
    // Links inside a sentence are exempt from tap-size rules, so inline ones do not count.
    smallTapTargets: query("a[href], button", 3000).filter((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 && rect.height > 0 && (rect.width < 36 || rect.height < 36) &&
        getComputedStyle(el).display !== "inline"
      );
    }).length,
    overflowSelectors: [...new Set(cmh.findOverflowing(20).map(cmh.describe))].slice(0, 5),
  });

  const readDesign = () => {
    const fonts = [];
    for (const [role, selector] of [["H1", "h1"], ["H2", "h2"], ["Body", "body"], ["Button", "button, a"]]) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const st = getComputedStyle(el);
      fonts.push({ role, family: st.fontFamily, size: st.fontSize, weight: st.fontWeight });
    }
    const samples = [document.body, document.querySelector("header"), ...query("h1, h2, p, a, button, section, main", 40)];
    const colors = samples.filter(Boolean).flatMap((el) => {
      const st = getComputedStyle(el);
      return [st.backgroundColor, st.color];
    });
    return { fonts, colors };
  };

  const HINTS = {
    next: "#__next, script[src*='/_next/']",
    astro: "[data-astro-cid], astro-island",
    ng: "[ng-version]",
    webflow: "html[data-wf-domain], html[data-wf-site]",
    woocommerce: "body.woocommerce, body.woocommerce-page",
    elementor: ".elementor, [data-elementor-type]",
    tailwind: "link[href*='tailwind'], style[data-tailwind]",
    alpine: "[x-data]",
    htmx: "[hx-get], [hx-post]",
    svelte: "[class*='svelte-']",
    vue: "[data-v-app], [data-server-rendered]",
  };

  /** Everything the Standard and Advanced sections show about the open page. */
  cmh.scanPage = async () => {
    const [robotsTxt, sitemapXml, llmsTxt, headers] = await Promise.all([
      getFile("/robots.txt", true),
      getFile("/sitemap.xml"),
      getFile("/llms.txt"),
      getHeaders(),
    ]);
    const resources = performance.getEntriesByType("resource");
    const timings = await readTimings(resources);

    const scripts = query("script[src]", 500).map((el) => el.src);
    const images = query("img", 400);
    // Only things the browser loads can be mixed content; a canonical or profile link is not loaded.
    const assets = [
      ...scripts,
      ...images.map((el) => el.currentSrc || el.src),
      ...query("link[rel~='stylesheet'], link[rel~='icon'], link[rel='preload']", 300).map((el) => el.href),
      ...query("iframe[src], video[src], audio[src], source[src]", 200).map((el) => el.src),
    ].filter(Boolean);
    const headings = query("h1, h2, h3, h4, h5, h6", 80).map((h) => ({
      tag: h.tagName,
      text: squash(h.textContent, 90),
    }));
    const bytesByUrl = {};
    for (const r of resources) bytesByUrl[r.name] ??= r.transferSize || r.encodedBodySize || 0;

    return {
      snapshot: {
        url: location.href,
        protocol: location.protocol,
        assets,
        urls: [...assets, ...query("link[href]", 300).map((el) => el.href)],
        metaGenerator: meta("generator"),
        htmlHints: Object.keys(HINTS).filter((key) => document.querySelector(HINTS[key])),
        title: document.title,
        description: meta("description"),
        canonical: document.querySelector('link[rel="canonical" i]')?.href ?? "",
        robots: meta("robots"),
        googlebot: meta("googlebot"),
        metaRefresh: attr('meta[http-equiv="refresh" i]', "content"),
        hreflangs: query('link[rel="alternate"][hreflang]', 200).map((el) => el.hreflang),
        h1Count: document.querySelectorAll("h1").length,
        ogTitle: meta("og:title", "property"),
        ogDesc: meta("og:description", "property"),
        ogImage: meta("og:image", "property"),
        twitterTitle: meta("twitter:title"),
        twitterDesc: meta("twitter:description"),
        twitterImage: meta("twitter:image"),
        twitterCard: meta("twitter:card"),
        jsonLdRaw: query('script[type="application/ld+json"]', 30)
          .map((el) => el.textContent)
          .filter((text) => text.length < 200_000),
        headings,
        links: query("a[href]", 1000).map((a) => ({ href: a.href })),
        images: images.map((img) => ({
          src: img.currentSrc || img.src,
          alt: img.getAttribute("alt"),
          loading: img.loading,
        })),
        wordCount: (document.body?.innerText.match(/\S+/g) ?? []).length,
      },
      siteFiles: { robotsTxt, sitemapXml, llmsTxt },
      headers,
      design: readDesign(),
      timings,
      responsive: readResponsive(),
      bytesByUrl,
      tracking: {
        urls: [...assets],
        resourceUrls: resources.slice(0, 500).map((r) => r.name),
        gtmScriptUrls: scripts.filter((src) => /gtm\.js/i.test(src)),
        inlineText: query("script:not([src])", 200)
          .map((el) => el.textContent)
          .join("\n")
          .slice(0, 60_000),
      },
      tools: { overlays: cmh.activeOverlays(), inspector: cmh.inspectorActive() },
    };
  };
})();
