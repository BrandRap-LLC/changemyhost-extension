import { $, badge, h, onAction, show, UserError } from "./dom.js";
import { lookupDns } from "./session.js";
import { state, zone } from "./state.js";

const TYPES = ["A", "AAAA", "CNAME", "MX", "NS", "TXT"];

let type = "A";
/** What the list shows now, or null when it must be loaded. */
let loadedFor = null;
let controller = null;

function setSummary(text, tone = "none") {
  $("dns-summary").textContent = text;
  $("dns-summary").dataset.tone = tone;
}

function resolverRow(r) {
  const records = !r.ok
    ? [h("span", { class: "muted", text: `No answer${r.error ? ` (${r.error})` : ""}` })]
    : r.records.length
      ? r.records.map((rec) => h("code", { text: rec }))
      : [h("span", { class: "muted", text: `No ${type} records` })];
  const meta = [r.region, r.ip, r.ttl && `TTL ${r.ttl}s`, r.ms && `${r.ms} ms`].filter(Boolean).join(" · ");
  return h(
    "li",
    { class: "dns-row" },
    h("div", { class: "list-row" }, h("strong", { text: r.name }), h("span", { class: "muted", text: meta })),
    h("div", { class: "chips" }, ...records),
  );
}

/** Loads DNS results if the section is showing something else. */
export async function renderDns({ force = false } = {}) {
  const isPublic = Boolean(state.domain) && !state.report?.isLocal;
  for (const btn of $("dns-types").children) btn.setAttribute("aria-pressed", String(btn.dataset.type === type));
  show($("dns-refresh-btn"), isPublic);
  show($("dns-web-link"), isPublic);
  // Mail, name server and text records live on the registered domain, not on www or shop.
  const name = ["MX", "NS", "TXT"].includes(type) ? zone() : state.domain;
  const key = isPublic ? `${name} ${type}` : "";
  if (key === loadedFor && !force) return;

  controller?.abort();
  controller = null;
  loadedFor = key;
  $("dns-list").replaceChildren();
  if (!isPublic) {
    setSummary(state.domain ? "Local and private sites have no public DNS to check." : "Check a site first.");
    return;
  }
  $("dns-web-link").href = `https://changemyhost.com/tools/dns-propagation-checker/?${new URLSearchParams({ site: name, type })}`;
  setSummary(`Asking DNS servers around the world about ${name}…`);
  const { signal } = (controller = new AbortController());
  try {
    const result = await lookupDns(name, type, signal);
    if (signal.aborted) return;
    setSummary(result.summary, { propagated: "ok", updating: "warn", error: "warn" }[result.status]);
    $("dns-list").replaceChildren(...result.resolvers.map(resolverRow));
  } catch (err) {
    if (signal.aborted) return;
    // Not asked again by itself: that would prolong a rate limit. Refresh tries again.
    setSummary(err instanceof UserError ? err.message : "Something went wrong. Please try again.", "warn");
  }
}

export function setupDns() {
  $("dns-types").replaceChildren(
    ...TYPES.map((name) => h("button", { type: "button", class: "btn btn-small", data: { type: name }, "aria-pressed": "false", text: name })),
  );
  $("dns-types").addEventListener("click", (e) => {
    const picked = e.target.closest("[data-type]")?.dataset.type;
    if (!picked) return;
    type = picked;
    renderDns();
  });
  onAction($("dns-refresh-btn"), () => renderDns({ force: true }));
}
