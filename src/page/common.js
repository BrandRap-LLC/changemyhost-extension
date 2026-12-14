// Classic scripts in this folder are injected into the inspected page's isolated world. They share
// one registry, globalThis.__cmh, and the extension calls its methods by name (see lib/browser.js).
// Files are injected again on every call, so anything that must last belongs on the registry.
(() => {
  const cmh = (globalThis.__cmh ??= {});

  cmh.toast = (text) => {
    document.getElementById("__cmh_toast__")?.remove();
    const el = document.createElement("div");
    el.id = "__cmh_toast__";
    el.setAttribute("role", "status");
    el.style.cssText =
      "all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483647;background:#5b21b6;color:#fff;border:2px solid #111827;border-radius:999px;padding:8px 14px;font:700 13px/1.3 -apple-system,system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.28);";
    el.textContent = `Change My Host: ${text}`;
    document.documentElement.append(el);
    setTimeout(() => el.remove(), 2400);
  };

  /** Adds, replaces, or (with no CSS) removes one of the extension's own stylesheets. */
  cmh.setStyle = (name, css) => {
    const id = `__cmh_style_${name}__`;
    document.getElementById(id)?.remove();
    if (!css) return;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = css;
    document.documentElement.append(style);
  };

  cmh.hasStyle = (name) => Boolean(document.getElementById(`__cmh_style_${name}__`));

  /** Short readable selector for display, for example "div#main.hero.wide". */
  cmh.describe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join("");
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };

  // Enough for any real page, and keeps a pathological one from freezing the tab.
  const MAX_ELEMENTS = 8000;
  const NOT_RENDERED = new Set(["SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT", "TEMPLATE"]);

  /** Elements that push the page wider than the window, ignoring those inside scrolling or clipped boxes. */
  cmh.findOverflowing = (limit) => {
    const vw = window.innerWidth;
    const found = [];
    if (!vw || document.documentElement.scrollWidth <= vw + 2) return found;
    const isClipped = (el) => {
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        if (/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)) return true;
      }
      return false;
    };
    const all = document.body?.getElementsByTagName("*") ?? [];
    const max = Math.min(all.length, MAX_ELEMENTS);
    for (let i = 0; i < max && found.length < limit; i += 1) {
      const el = all[i];
      if (NOT_RENDERED.has(el.tagName) || el.ownerSVGElement) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.right + window.scrollX <= vw + 1) continue;
      if (getComputedStyle(el).visibility === "hidden" || isClipped(el)) continue;
      found.push(el);
    }
    return found;
  };
})();
