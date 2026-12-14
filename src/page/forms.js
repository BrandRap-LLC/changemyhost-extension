// QA form filler. Injected after common.js.
(() => {
  const cmh = (globalThis.__cmh ??= {});

  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "search", "range", "color"]);
  const PAYMENT_RE =
    /\b(?:credit|debit|payment|bank) ?card|\bcard ?(?:holder|num\w*|no|code|exp\w*|type|name)\b|\b(?:name|number) (?:\w+ )?card\b|\bcc ?(?:num\w*|no|csc|exp\w*|name|type|month|year)\b|\bc[vs][vc]2?\b|\bexp(?:iry|iration)?(?: ?(?:date|month|year|mm|yy|m|y))?\b|\bsecurity ?code\b|\biban\b|\bswift\b|\bsort ?code\b|\b(?:routing|account) ?(?:num\w*|no)\b/;
  const IDENTITY_RE =
    /\bssn\b|\bsocial ?(?:security|insurance)|\bpassport|\btax ?(?:id|payer)|\bitin\b|\bnational ?(?:id|insurance)|\bdriver s? ?licen[cs]e|\bdrivers ?licen[cs]e|\blicen[cs]e ?num|\bidentity ?(?:card|num)/;
  const CODE_RE = /\bone ?time ?code|\botp\b|\b(?:verification|auth\w*|sms|access|2fa|mfa) ?code\b|\b[2m]fa\b/;
  const BOT_RE = /captcha|turnstile|honey ?pot|\bhp field|\bleave (?:this |it )?(?:field )?(?:blank|empty)|\bdo not fill/;
  const NEVER_FILL = [PAYMENT_RE, IDENTITY_RE, CODE_RE, BOT_RE];

  // Standard autocomplete tokens are the page author's own answer, so they win over guesses.
  const AUTOCOMPLETE_KINDS = {
    email: "email", tel: "phone", "tel-national": "phone", url: "website", name: "fullName",
    "given-name": "firstName", "family-name": "lastName", username: "username", organization: "company",
    "street-address": "street", "address-line1": "street", "address-level2": "city", "address-level1": "state",
    "postal-code": "zip", country: "country", "country-name": "country",
  };
  const TYPE_KINDS = {
    email: "email", tel: "phone", url: "website", date: "date", number: "number", time: "time",
    month: "month", week: "week", "datetime-local": "datetime", radio: "radio", checkbox: "checkbox",
  };
  // Checked in order against one source at a time, with words already split apart.
  const KIND_RULES = [
    ["email", /\be ?mail\b/],
    ["phone", /\b(?:tele|mobile|cell)?phone(?:num\w*|no)?\b|\btel\b|\bmobile\b|\bcell\b/],
    ["website", /\bweb ?site\b|\b(?:web(?:site)?)?url\b|\bdomain\b|\bhome ?page\b/],
    ["firstName", /\bfirst ?name\b|\bfname\b|\bgiven ?name\b|\bfirst$/],
    ["lastName", /\blast ?name\b|\blname\b|\bfamily ?name\b|\bsurname\b|\blast$/],
    ["username", /\buser ?name\b|\blogin\b|\buser ?id\b/],
    ["company", /\bcompany(?:name)?\b|\borgani[sz]ation\b|\borg\b|\bbusiness\b|\bagency\b/],
    ["zip", /\bzip\b|\bzip ?code\b|\bpost(?:al)? ?code\b|\bpostal\b/],
    ["city", /\bcity(?:name)?\b|\btown\b/],
    ["state", /\bstate\b|\bprovince\b|\bregion\b/],
    ["country", /\bcountry\b/],
    ["street", /\b(?:street)?address\b|\bstreet\b/],
    ["subject", /\bsubject\b|\btopic\b/],
    ["message", /\bmessage\b|\bcomments?\b|\bnotes?\b|\bdetails\b|\binquiry\b|\benquiry\b/],
    ["date", /\bdate\b/],
    ["fullName", /^(?:(?:your|full|contact|customer|my) ?)?names?$|\bfull ?name\b|\byour ?name\b|\bcontact ?name\b/],
  ];

  /** "billing_firstName" becomes "billing first name". */
  const words = (value) =>
    String(value || "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();

  /** Decides which QA value suits a field described by plain data, or "skip". */
  cmh.classifyField = (meta, options = {}) => {
    if (!meta || typeof meta !== "object") return "skip";
    if (meta.hidden || meta.disabled || meta.readonly || meta.ariaHidden || meta.offsetHidden) return "skip";

    const tag = String(meta.tag || "").toUpperCase();
    const type = String(meta.type || "text").toLowerCase().trim();
    if (SKIP_TYPES.has(type) || String(meta.role || "").toLowerCase() === "searchbox") return "skip";

    const sources = [meta.name, meta.id, meta.label, meta.ariaLabel, meta.placeholder].map(words);
    const autocomplete = String(meta.autocomplete || "").toLowerCase();
    const everything = [...sources, words(autocomplete)].join(" | ");
    if (NEVER_FILL.some((re) => re.test(everything))) return "skip";
    if (/^(?:q|s|search|query)$/.test(sources[0]) || /\bsearch\b/.test(sources[4])) return "skip";

    if (type === "password") return options?.fillPasswords ? "password" : "skip";
    if (tag === "SELECT") return "select";
    if (TYPE_KINDS[type]) return TYPE_KINDS[type];
    if (tag === "TEXTAREA") return "message";
    const known = autocomplete.split(/\s+/).map((t) => AUTOCOMPLETE_KINDS[t]).find(Boolean);
    if (known) return known;

    for (const source of sources) {
      const hit = source && KIND_RULES.find(([, re]) => re.test(source));
      if (hit) return hit[0];
    }
    return "text";
  };

  // Everything below needs a page; the classifier above is also unit-tested in Node.
  if (typeof document === "undefined") return;

  const FIELDS = "input, textarea, select";

  const isRendered = (el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0" || st.pointerEvents === "none") return false;
    const rect = el.getBoundingClientRect();
    // Off-screen fields are usually spam traps.
    return rect.width >= 2 && rect.height >= 2 && rect.right + scrollX > 0 && rect.bottom + scrollY > 0;
  };

  /** Custom checkboxes often hide the input and show only its label. */
  const isUsable = (el) => {
    if (el.matches(":disabled") || el.readOnly || el.closest('[aria-hidden="true"], [inert]')) return false;
    if (isRendered(el)) return true;
    return (el.type === "checkbox" || el.type === "radio") && [...(el.labels ?? [])].some(isRendered);
  };

  const kindOf = (el, options) =>
    isUsable(el)
      ? cmh.classifyField(
          {
            tag: el.tagName,
            type: el.type,
            name: el.name,
            id: el.id,
            autocomplete: el.getAttribute("autocomplete"),
            placeholder: el.getAttribute("placeholder"),
            ariaLabel: el.getAttribute("aria-label"),
            label: [...(el.labels ?? [])].map((l) => l.textContent).join(" ").slice(0, 200),
            role: el.getAttribute("role"),
          },
          options,
        )
      : "skip";

  const fire = (el, ...types) => {
    for (const type of types) el.dispatchEvent(new Event(type, { bubbles: true }));
  };

  // React and similar libraries only notice a change made through the prototype's own setter.
  const setProperty = (el, prop, value) => {
    const proto = { TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement }[el.tagName] ?? HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, prop).set.call(el, value);
  };

  const setValue = (el, value) => {
    setProperty(el, "value", value);
    fire(el, "input", "change", "blur");
  };

  /** Fits a value to the field's own limits so it passes the form's validation. */
  const fitValue = (el, kind, profile) => {
    let value = String(profile?.[kind] ?? "QA Test Input");
    if (kind === "number" || kind === "date") {
      const toNumber = (v) => (kind === "date" ? Date.parse(v) : Number(v));
      if (el.min && toNumber(value) < toNumber(el.min)) value = el.min;
      if (el.max && toNumber(value) > toNumber(el.max)) value = el.max;
    }
    return el.maxLength > 0 ? value.slice(0, el.maxLength) : value;
  };

  const pickOption = (select, profile) => {
    const usable = [...select.options].filter((o) => !o.disabled && o.value);
    const find = (wanted) =>
      usable.find((o) => [o.value, o.text.trim()].some((v) => v.toLowerCase() === String(wanted).toLowerCase()));
    // Country before state, because "CA" is also Canada.
    return find(profile?.country) ?? find("US") ?? find(profile?.state) ?? usable.find((o) => o.index > 0) ?? usable[0];
  };

  /** Fills one field. Returns true when something changed. */
  const fillField = (el, kind, profile) => {
    if (kind === "select") {
      const option = pickOption(el, profile);
      if (!option) return false;
      setValue(el, option.value);
      return true;
    }
    if (kind === "checkbox" || kind === "radio") {
      if (!el.checked) el.click();
      return el.checked;
    }
    setValue(el, fitValue(el, kind, profile));
    return true;
  };

  const radioGroup = (el) =>
    el.name
      ? [...document.querySelectorAll('input[type="radio"]')].filter((r) => r.name === el.name && r.form === el.form)
      : [el];

  /** Visible frames from another site, which the extension may not be allowed to fill. */
  const countForeignFrames = () =>
    [...document.querySelectorAll("iframe")].filter((f) => {
      const rect = f.getBoundingClientRect();
      return rect.width > 120 && rect.height > 80 && !f.contentDocument;
    }).length;

  cmh.fillForms = (profile, options = {}) => {
    let filled = 0;
    for (const el of document.querySelectorAll(FIELDS)) {
      const kind = kindOf(el, options);
      if (kind === "skip") continue;
      if (kind === "checkbox" && options.checkConsent === false && !el.required) continue;
      if (kind === "radio" && radioGroup(el).some((r) => r.checked)) continue;
      if (fillField(el, kind, profile)) filled += 1;
    }
    return { count: filled, foreignFrames: countForeignFrames() };
  };

  cmh.clearForms = () => {
    let cleared = 0;
    for (const el of document.querySelectorAll(FIELDS)) {
      if (!isUsable(el) || SKIP_TYPES.has(el.type)) continue;
      if (el.type === "checkbox") {
        if (!el.checked) continue;
        el.click();
      } else if (el.type === "radio") {
        if (!el.checked) continue;
        setProperty(el, "checked", false);
        fire(el, "input", "change");
      } else if (el.tagName === "SELECT") {
        const initial = Math.max(0, [...el.options].findIndex((o) => o.defaultSelected));
        if (el.selectedIndex === initial) continue;
        setProperty(el, "selectedIndex", initial);
        fire(el, "input", "change");
      } else {
        if (!el.value) continue;
        setValue(el, "");
      }
      cleared += 1;
    }
    return { count: cleared, foreignFrames: countForeignFrames() };
  };

  cmh.fillFocusedField = (profile, options = {}) => {
    const el = document.activeElement;
    if (!el?.matches?.(FIELDS)) return { filled: false, reason: "none" };
    const kind = kindOf(el, options);
    if (kind === "skip") return { filled: false, reason: "skipped" };
    return { filled: fillField(el, kind, profile), reason: "" };
  };
})();
