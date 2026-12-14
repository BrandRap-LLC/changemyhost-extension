export const $ = (id) => document.getElementById(id);

/**
 * Creates an element. Text always goes in as text, never HTML, because most of it comes from the
 * inspected site. Props starting with "on" add listeners; "class", "text" and "data" are shorthand.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "data") Object.assign(el.dataset, value);
    else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function show(el, visible) {
  el.classList.toggle("hidden", !visible);
}

const TONES = { ok: "tone-good", warn: "tone-warn", risk: "tone-bad", good: "tone-good", poor: "tone-bad", none: "tone-none" };

export const badge = (text, tone = "none") => h("span", { class: `badge ${TONES[tone]}`, text });

export const chip = (text, tone = "none") => h("span", { class: `chip ${TONES[tone]}`, text });

/** List row with text on the left and a badge or value on the right. */
export const listRow = (left, right, { mono = false } = {}) =>
  h("li", { class: "list-row" }, typeof left === "string" ? h("span", { class: mono ? "mono" : "", text: left }) : left, right);

export const mutedItem = (text) => h("li", { class: "muted", text });

/** Label above a value, in a small box. */
export const cell = (label, value, tone = "none") =>
  h("div", { class: `cell ${TONES[tone]}` }, h("span", { class: "cell-label", text: label }), h("span", { class: "cell-value", text: value }));

/** An error whose message is already written for the person using the popup. */
export class UserError extends Error {}

function friendlyMessage(err) {
  if (err instanceof UserError) return err.message;
  if (/cannot access|cannot be scripted|missing host permission|permission|extensions gallery|showing error page/i.test(err?.message ?? "")) {
    return "The browser blocked access. Click the extension icon on this tab and try again. Some pages never allow extensions.";
  }
  console.error(err);
  return "That did not work. Please try again.";
}

let noticeTimer;

/** Shows the result of an action. This is the popup's one live region, so screen readers hear it. */
export function notify(text, tone = "ok") {
  const notice = $("notice");
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.dataset.tone = tone;
  show(notice, true);
  noticeTimer = setTimeout(() => show(notice, false), tone === "ok" ? 4000 : 7000);
}

/**
 * Runs an action when the button is clicked. The button stays disabled meanwhile, so an action
 * cannot overlap itself. The action may return a message, or an object { text, tone }.
 */
export function onAction(button, action) {
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    const hadFocus = document.activeElement === button;
    try {
      const result = await action();
      if (typeof result === "string") notify(result);
      else if (result?.text) notify(result.text, result.tone);
    } catch (err) {
      notify(friendlyMessage(err), "bad");
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      if (hadFocus && document.activeElement === document.body) button.focus();
    }
  });
}

let disarmCurrent = null;

/** Takes back an unanswered question, so a confirmation can never apply to a different site. */
export function cancelConfirmation() {
  disarmCurrent?.();
}

/**
 * Like onAction, but the first click only asks `question()`, and the question goes away after a few
 * seconds. An empty question means there is nothing to confirm this time.
 */
export function onConfirmedAction(button, question, action) {
  onAction(button, async () => {
    const isArmed = button.classList.contains("is-armed");
    cancelConfirmation();
    const text = isArmed ? "" : question();
    if (!text) return action();

    const label = button.textContent;
    const timer = setTimeout(cancelConfirmation, 6000);
    disarmCurrent = () => {
      clearTimeout(timer);
      disarmCurrent = null;
      button.textContent = label;
      button.classList.remove("is-armed");
    };
    button.textContent = "Click again to confirm";
    button.classList.add("is-armed");
    return { text, tone: "warn" };
  });
}

/** Wires a row of tabs: click, arrow keys, Home and End. Returns a function that selects a tab. */
export function setupTabs(list, onSelect) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (name) => {
    for (const tab of tabs) {
      const selected = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      show($(tab.getAttribute("aria-controls")), selected);
    }
    onSelect(name);
  };
  list.addEventListener("click", (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab.dataset.tab);
  });
  list.addEventListener("keydown", (e) => {
    const at = tabs.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (at === -1 || to === undefined) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    next.focus();
    select(next.dataset.tab);
  });
  return select;
}

export async function copyText(text) {
  if (!text) throw new UserError("There is nothing to copy yet.");
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new UserError("The browser blocked copying. Click inside the popup and try again.");
  }
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileSlug = (name) => String(name || "page").replace(/[^a-z0-9.-]+/gi, "-");
