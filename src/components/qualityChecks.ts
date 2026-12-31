import type { PlaybookLiftStudy } from "../services/api";

export type Evidence = {
  qualifying?: unknown;
  excluded?: unknown;
  added?: unknown;
  retained?: unknown;
  dropped?: unknown;
  contacts?: number;
  blocked?: string | null;
  platforms?: string[];
};
export type Check = { label: string; detail: string; verified: boolean };
const count = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export function strategyChecks(e: Evidence): Check[] {
  const checks: Check[] = [];
  const { qualifying: q, excluded: x, added, retained, dropped } = e;
  const valid = count(q) && count(x) && Number.isSafeInteger(q + x);
  checks.push({
    label: "Audience",
    verified: valid && q > 0,
    detail: !valid
      ? "Recheck eligibility. Counts are missing or invalid."
      : q === 0
        ? x
          ? "No matches. Review the exclusion reasons before changing criteria."
          : "Add accounts to test this draft."
        : `${q} of ${q + x} matched. ${x} excluded.`,
  });
  if ([added, retained, dropped].some((v) => v != null)) {
    const ok =
      valid &&
      count(added) &&
      count(retained) &&
      count(dropped) &&
      added + retained === q &&
      dropped <= x;
    checks.push({
      label: "Rule change",
      verified: ok,
      detail: ok
        ? `${added} added, ${retained} retained, ${dropped} dropped. Review lost coverage before replacing the rule.`
        : "The change counts do not reconcile. Run a fresh preview.",
    });
  }
  if (e.contacts != null)
    checks.push({
      label: "Contact coverage",
      verified: count(e.contacts) && e.contacts > 0 && valid && q > 0,
      detail:
        e.contacts > 0
          ? `${e.contacts} qualifying contacts. Verify consent and suppression before enrollment.`
          : "No qualifying contacts. Check buying roles and consent.",
    });
  if (e.blocked)
    checks.push({ label: "Publishing", verified: false, detail: e.blocked });
  if (e.platforms?.length)
    checks.push({
      label: "Delivery",
      verified: false,
      detail:
        (e.platforms.some((p) => /^meta/i.test(p))
          ? "Meta is read-only. "
          : "") +
        "Check destination access and consent separately. A match does not confirm delivery.",
    });
  checks.push({
    label: "Measurement",
    verified: false,
    detail:
      "Verify a separate holdout and track qualified opportunities for 30 days. Audience matches alone cannot establish lift.",
  });
  return checks;
}
export function studyChecks(study: PlaybookLiftStudy): Check[] {
  const { control: a, treatment: b } = study.arms;
  const valid = [a, b].every(
    (g) =>
      count(g.assigned) &&
      count(g.mature) &&
      count(g.opportunities) &&
      g.assigned >= g.mature &&
      g.mature >= g.opportunities,
  );
  const enough =
    valid &&
    a.mature >= 100 &&
    b.mature >= 100 &&
    a.opportunities + b.opportunities >= 10;
  const { ci_low_pp: l, ci_high_pp: h, lift_pp: v } = study;
  const range =
    l != null &&
    h != null &&
    v != null &&
    [l, h, v].every(Number.isFinite) &&
    l <= v &&
    v <= h;
  const supported =
    range &&
    enough &&
    ((l > 0 && study.status === "increase") ||
      (h < 0 && study.status === "decrease"));
  return [
    {
      label: "Outcome coverage",
      verified: enough,
      detail: !valid
        ? "Check the assignment and outcome counts."
        : `${a.mature} holdout and ${b.mature} treatment accounts fully observed. ${a.opportunities + b.opportunities} opportunities. Minimum 100 per group and 10 opportunities overall.`,
    },
    {
      label: "Decision",
      verified: supported && study.mode === "pilot",
      detail:
        study.mode === "simulated"
          ? "Simulation only. No live performance conclusion."
          : !enough || study.status === "awaiting_outcomes"
            ? "Wait for more observed outcomes before changing spend."
            : !range
              ? "Verify the estimate and confidence interval."
              : l <= 0 && h >= 0
                ? "The interval includes zero. The direction remains uncertain."
                : !supported
                  ? "Check study status before acting."
                  : (study.mode === "imported"
                      ? "Verify imported assignments and exposure. "
                      : "") +
                    (l > 0 ? "Positive" : "Negative") +
                    " estimate. Review costs and opt-outs before changing the strategy.",
    },
  ];
}
