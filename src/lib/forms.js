const QA_PERSONAS = [
  { firstName: "Alex", lastName: "Morgan", company: "Northstar Digital", phone: "(949) 555-0194", street: "100 Spectrum Center Dr", city: "Irvine", state: "CA", zip: "92618" },
  { firstName: "Jordan", lastName: "Patel", company: "Pacific Peak Media", phone: "(415) 555-0142", street: "450 Mission St", city: "San Francisco", state: "CA", zip: "94105" },
  { firstName: "Taylor", lastName: "Brooks", company: "Summit Ridge Studio", phone: "(206) 555-0183", street: "1201 Third Ave", city: "Seattle", state: "WA", zip: "98101" },
  { firstName: "Casey", lastName: "Rivera", company: "Harborline Labs", phone: "(512) 555-0167", street: "600 Congress Ave", city: "Austin", state: "TX", zip: "78701" },
  { firstName: "Morgan", lastName: "Chen", company: "Brightleaf Collective", phone: "(303) 555-0129", street: "1600 Broadway", city: "Denver", state: "CO", zip: "80202" },
  { firstName: "Riley", lastName: "Foster", company: "Redwood Web Co", phone: "(312) 555-0175", street: "233 S Wacker Dr", city: "Chicago", state: "IL", zip: "60606" },
];

/**
 * Generates a realistic QA form-fill profile using optional {{domain}}, {{ts}}, and {{rand}} email template tokens.
 */
export function generateQaFormProfile(domain = "example.com", emailPattern = "", now = new Date(), options = {}) {
  const cleanDomain = String(domain || "example.com")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .replace(/^www\./, "") || "example.com";

  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const ts = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  const randomize = Boolean(options?.randomize);
  const seed = typeof options?.seed === "number" ? Math.abs(options.seed) : Math.floor(Math.random() * 100000);
  const persona = randomize ? QA_PERSONAS[seed % QA_PERSONAS.length] : QA_PERSONAS[0];
  const rand = String((seed % 8999) + 1000);

  let email = (String(emailPattern || "").trim() || "qa+{{domain}}@example.com")
    .replaceAll("{{domain}}", cleanDomain)
    .replaceAll("{{ts}}", ts)
    .replaceAll("{{rand}}", rand);

  if (randomize && !String(emailPattern || "").includes("{{rand}}") && !String(emailPattern || "").includes("{{ts}}")) {
    const at = email.indexOf("@");
    if (at > 0) {
      email = `${email.slice(0, at)}-${rand}${email.slice(at)}`;
    }
  }

  return {
    firstName: persona.firstName,
    lastName: persona.lastName,
    fullName: `${persona.firstName} ${persona.lastName}`,
    email,
    phone: persona.phone,
    username: `qa-${persona.firstName.toLowerCase()}`,
    company: persona.company,
    website: `https://${cleanDomain}`,
    street: persona.street,
    city: persona.city,
    state: persona.state,
    zip: persona.zip,
    country: "United States",
    subject: "Website migration QA test",
    message: "Automated QA form check — please confirm form delivery and autoresponder.",
    date: d.toISOString().slice(0, 10),
    time: "10:30",
    month: d.toISOString().slice(0, 7),
    week: `${d.getUTCFullYear()}-W20`,
    datetime: `${d.toISOString().slice(0, 10)}T10:30`,
    number: "5",
    password: "QaTest!2026#9",
  };
}
