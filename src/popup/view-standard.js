// Report header and the Standard view.
import { computeRenewalOpportunity, externalToolLinks, hostMigrationFor, quoteUrl } from "../lib/hosts.js";
import { buildMigrationSnapshot, buildRows, computeMigrationDiff, computeRiskAlerts, computeSiteGrade, gradeCtaCopy } from "../lib/report.js";
import { $, badge, cell, h, listRow, show } from "./dom.js";
import { liveNote, settings, state, zone } from "./state.js";

const NOT_GRADED_NOTE = {
  unreachable: "The site did not answer, so this shows its public DNS and domain records only.",
  blocked: "The site blocked our automatic check, so it has no grade. It may work fine for visitors.",
  error: "The site answered with an error page, so it has no grade.",
  incomplete: "Some checks did not finish, so there is no grade yet. Try again in 10 minutes.",
};

function renderHead(grade) {
  show($("report-head"), Boolean(state.domain));
  $("report-domain").textContent = state.domain;
  const pill = $("grade-pill");
  show(pill, Boolean(state.report));
  pill.textContent = state.report?.isLocal
    ? "Local site"
    : grade.grade
      ? `Grade ${grade.grade} · ${grade.score}/100`
      : grade.label;
  pill.style.backgroundColor = grade.color;
  show($("grade-details"), grade.reasons.length > 0);
  $("grade-reasons").replaceChildren(...grade.reasons.map((text) => h("li", { text })));
}

function renderRows() {
  $("report-rows").replaceChildren(
    ...buildRows(state.report, state.live).map((row) =>
      h(
        "div",
        { class: row.highlight ? "row row-highlight" : "row" },
        h("dt", { text: row.label }),
        h("dd", {}, h("span", { text: row.value }), row.badge && badge(row.badge, { fast: "good", slow: "poor" }[row.tone] ?? "warn")),
        row.detail && h("dd", { class: "row-detail", text: row.detail }),
      ),
    ),
  );
}

/** Current Before snapshot and how it compares to now, or null. */
export function currentDiff() {
  const before = settings.snapshots[zone()];
  if (!before || !state.report || state.report.isLocal) return null;
  const after = buildMigrationSnapshot(state.report);
  return { before, after, diff: computeMigrationDiff(before, after) };
}

export function renderDiff() {
  const current = currentDiff();
  show($("diff-card"), Boolean(current));
  $("pin-btn").textContent = current ? "Replace Before" : "Save Before";
  if (!current) return;
  const { before, after, diff } = current;
  const [text, tone] = {
    improved: ["Improved", "good"],
    regressed: ["Worse", "poor"],
    mixed: ["Mixed", "warn"],
    moved: ["Moved", "none"],
    unchanged: ["No change yet", "none"],
    unknown: ["Cannot compare", "warn"],
  }[diff.verdict];
  $("diff-verdict").replaceWith(Object.assign(badge(text, tone), { id: "diff-verdict" }));
  const saved = new Date(before.savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  $("diff-subtitle").textContent = `Saved ${saved}. Site checks can be up to 6 hours old.`;
  const signed = (n, unit) => (n === 0 ? "same" : `${n > 0 ? "+" : ""}${n} ${unit}`);
  const ms = (v) => (typeof v === "number" ? `${v} ms` : "—");
  const score = (s) => (s.grade ? `${s.grade} (${s.score})` : "—");
  $("diff-grid").replaceChildren(
    cell("Grade", `${score(before)} → ${score(after)}${diff.scoreDelta === null ? "" : ` · ${signed(diff.scoreDelta, "pts")}`}`),
    cell("Server speed", `${ms(before.ttfbMs)} → ${ms(after.ttfbMs)}${diff.ttfbDeltaMs === null ? "" : ` (${signed(diff.ttfbDeltaMs, "ms")})`}`),
    cell("Web host", diff.hostChanged ? `${diff.hostFrom} → ${diff.hostTo}` : `${diff.hostTo} (same)`),
    cell("Email records", `SPF ${diff.spfStatus} · DMARC ${diff.dmarcStatus}`),
  );
}

/** The few page checks worth seeing every day. The rest are under Advanced. */
function pageBasics(live) {
  const check = (id, label) => {
    const item = live.audit.guardrails.find((g) => g.id === id);
    return listRow(label, badge(item.detail, item.status));
  };
  const index = {
    blocked: ["Blocked", "risk"],
    canonicalized: ["Points to another page", "warn"],
    indexable: ["Can be indexed", "ok"],
  }[live.indexability.status];
  const mobile = live.responsive;
  const mobileBadge = !mobile
    ? badge("Unknown")
    : !mobile.hasViewport
      ? badge("No mobile setup", "risk")
      : mobile.overflowPx > 2
        ? badge(`${mobile.overflowPx}px too wide`, "risk")
        : badge("Fits the screen", "ok");
  return [
    listRow("Google search", badge(...index)),
    check("title", "Title"),
    check("meta-desc", "Description"),
    check("h1", "Main heading"),
    listRow("Layout", mobileBadge),
  ];
}

function renderPageCard() {
  show($("page-card"), state.liveStatus !== "none");
  const note = liveNote();
  $("page-note").textContent = note;
  show($("page-note"), Boolean(note));
  show($("page-details-btn"), Boolean(state.live));
  $("page-basics").replaceChildren(...(state.live ? pageBasics(state.live) : []));
}

function renderTip(grade) {
  const tip = settings.hideTips || !state.report || state.report.isLocal ? null : computeRenewalOpportunity(state.report, grade);
  show($("show-tips-btn"), settings.hideTips);
  show($("tip-card"), Boolean(tip));
  if (!tip) return;
  $("tip-badge").textContent = tip.badge;
  $("tip-headline").textContent = tip.headline;
  $("tip-detail").textContent = tip.detail;
  $("tip-link").textContent = `${tip.ctaLabel} ↗`;
  $("tip-link").href = tip.ctaUrl;
}

function renderLinks(grade) {
  show($("report-links"), !state.report.isLocal);
  if (state.report.isLocal) return;
  const links = externalToolLinks(state.domain);
  $("compare-link").href = links.compare;
  $("pagespeed-link").href = links.pagespeed;
  $("mxtoolbox-link").href = externalToolLinks(zone()).mxtoolbox;
  $("quote-cta").href = quoteUrl(state.domain);
  $("quote-cta").textContent = gradeCtaCopy(grade, state.domain);
  const guide = hostMigrationFor(state.report.host?.name);
  show($("migration-link"), Boolean(guide));
  if (guide) {
    $("migration-link").href = guide.url;
    $("migration-link").textContent = `How to move away from ${guide.name} ↗`;
  }
}

export function renderStandard() {
  const { report, live, reportStatus } = state;
  const grade = computeSiteGrade(report, live);
  renderHead(grade);

  show($("skeleton"), reportStatus === "loading");
  show($("error-box"), reportStatus === "failed");
  $("error-text").textContent = state.error;

  const alerts = report || live ? computeRiskAlerts(report ?? {}, new Date(), live) : [];
  $("risk-alerts").replaceChildren(
    ...alerts.map((a) => h("li", { class: a.tone === "info" ? "alert alert-info" : "alert", text: a.text })),
  );

  show($("report-body"), Boolean(report || live));
  show($("report-rows"), Boolean(report));
  show($("not-graded-note"), Boolean(report?.notGraded));
  $("not-graded-note").textContent = NOT_GRADED_NOTE[report?.notGraded] ?? "";
  if (report) renderRows();
  renderPageCard();

  show($("standard-actions"), Boolean(report));
  show($("share-btn"), Boolean(report) && !report.isLocal);
  if (report) renderLinks(grade);
  else show($("report-links"), false);
  renderDiff();
  renderTip(grade);
  return grade;
}
