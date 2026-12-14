// Cookie viewer. Browsers hide cookies from extensions until the person allows one site.
import { extApi } from "../lib/browser.js";
import { classifyCookie } from "../lib/health.js";
import { cookieAppliesToHost, cookieRemovalUrl, extractHostname, extractLocalDevHost, siteMatchPattern, stripWww } from "../lib/hosts.js";
import { $, badge, copyText, h, mutedItem, onAction, onConfirmedAction, show, UserError } from "./dom.js";
import { state, zone } from "./state.js";

let cookies = [];

const currentHost = () => (state.report?.isLocal ? state.tab?.host : extractHostname(state.domain));
// The whole registered domain, because cookies set on example.com also apply to shop.example.com.
const cookieDomain = () => (state.report?.isLocal ? currentHost() : stripWww(zone()));
const access = () => ({ origins: [siteMatchPattern(cookieDomain())] });

/** Cookies sent to the inspected host. Private windows and Firefox containers keep their own store. */
async function readCookies(host) {
  const stores = await extApi.cookies.getAllCookieStores();
  const storeId = stores.find((store) => store.tabIds.includes(state.tab?.id))?.id;
  const found = await extApi.cookies.getAll({ domain: cookieDomain(), ...(storeId && { storeId }) });
  return found.filter((c) => cookieAppliesToHost(c, host)).map((c) => ({ ...classifyCookie(c), storeId: c.storeId }));
}

async function removeCookie(cookie) {
  const removed = await extApi.cookies.remove({
    url: cookieRemovalUrl(cookie, currentHost()),
    name: cookie.name,
    storeId: cookie.storeId,
  });
  return Boolean(removed);
}

function renderList() {
  const filter = $("cookies-filter").value.trim().toLowerCase();
  const shown = cookies.filter((c) => `${c.name} ${c.domain}`.toLowerCase().includes(filter));
  $("cookies-title").textContent = `Cookies (${cookies.length})`;
  show($("cookies-bypass-btn"), cookies.some((c) => c.bypassesCache));
  $("cookies-list").replaceChildren(
    ...(shown.length
      ? shown.map((c) => {
          const del = h("button", { type: "button", class: "btn btn-small", "aria-label": `Delete cookie ${c.name}`, text: "Delete" });
          onAction(del, async () => {
            if (!(await removeCookie(c))) throw new UserError("The browser kept that cookie.");
            await renderCookies();
            return `Deleted ${c.name}.`;
          });
          const flags = [c.httpOnly && "HttpOnly", c.secure && "Secure", `SameSite=${c.sameSite}`, c.session && "Session"].filter(Boolean);
          return h(
            "li",
            { class: "list-row" },
            h("span", {}, h("span", { class: "mono", text: c.name }), h("span", { class: "muted block", text: `${c.domain} · ${flags.join(" · ")}` })),
            h("span", { class: "row-end" }, c.bypassesCache && badge("Skips cache", "warn"), del),
          );
        })
      : [mutedItem(cookies.length ? "No cookies match." : "This site has no cookies.")]),
  );
}

/** Shows the cookies for the inspected site, or the request for access. */
export async function renderCookies() {
  const host = currentHost();
  const domain = cookieDomain();
  cookies = [];
  show($("cookies-card"), Boolean(host && extApi.cookies));
  if (!host || !extApi.cookies) return;
  const allowed = await extApi.permissions.contains(access()).catch(() => false);
  let found = [];
  let failed = false;
  if (allowed) {
    found = await readCookies(host).catch((err) => {
      console.error(err);
      failed = true;
      return [];
    });
  }
  // Another site may have been opened while waiting.
  if (host !== currentHost() || domain !== cookieDomain()) return;
  cookies = found;
  show($("cookies-ask"), !allowed);
  show($("cookies-body"), allowed);
  show($("cookies-revoke-btn"), allowed);
  $("cookies-title").textContent = "Cookies";
  if (failed) $("cookies-list").replaceChildren(mutedItem("The browser did not share the cookies."));
  else if (allowed) renderList();
}

export function setupCookies() {
  // The request must come first in the handler, while the click still counts as permission to ask.
  onAction($("cookies-allow-btn"), async () => {
    if (!(await extApi.permissions.request(access()))) throw new UserError("Cookies stay hidden until you allow them.");
    await renderCookies();
  });
  onAction($("cookies-revoke-btn"), async () => {
    await extApi.permissions.remove(access());
    await renderCookies();
    return "Cookie access removed.";
  });
  $("cookies-filter").addEventListener("input", renderList);
  onAction($("cookies-copy-btn"), async () => {
    await copyText(JSON.stringify(cookies.map(({ storeId, ...c }) => c), null, 2));
    return "Copied. Cookie values are left out.";
  });
  onConfirmedAction(
    $("cookies-bypass-btn"),
    () => "This deletes login and cart cookies that stop pages from being cached. It may sign you out.",
    async () => {
      const targets = cookies.filter((c) => c.bypassesCache);
      const results = await Promise.all(targets.map(removeCookie));
      await renderCookies();
      const kept = results.filter((ok) => !ok).length;
      return kept ? { text: `The browser kept ${kept} of ${targets.length}.`, tone: "warn" } : `Deleted ${targets.length}.`;
    },
  );
}
