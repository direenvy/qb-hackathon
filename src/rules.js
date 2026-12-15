// Café Cover underwriting rules: Problem B rulebook, fictional demo rates.
// Pure functions: the same answers always give the same result.

const RULE_VERSION = "v2026-12-15.1";
const BUILDING_TYPES = ["brick", "concrete", "wood"];
const REVIEW_REVENUE_ABOVE = 1_000_000; // MYR

const RATES = { base: 600, fryer: 120, staff6Plus: 80 }; // MYR per year
const STAFF_LOADING_FROM = 6;

const rm = (n) => "RM" + n.toLocaleString("en-US");

// Questions must be answered explicitly: nothing is defaulted.
function validate(a) {
  const errors = [];
  if (!BUILDING_TYPES.includes(a.buildingType)) errors.push("Building type must be one of: " + BUILDING_TYPES.join(", "));
  if (!Number.isInteger(a.staffCount) || a.staffCount < 0) errors.push("Staff count must be a whole number of 0 or more");
  if (typeof a.hasFryer !== "boolean") errors.push("Deep fryer must be answered Yes or No");
  if (typeof a.annualRevenue !== "number" || !Number.isFinite(a.annualRevenue) || a.annualRevenue < 0)
    errors.push("Annual revenue must be a number of RM0 or more");
  return errors;
}

// Review is checked first. Review is not a decline: it means a person decides.
function referralRules(a) {
  const hits = [];
  if (a.buildingType === "wood" && a.hasFryer)
    hits.push({ code: "WOOD_FRYER", reason: "Wooden building with a deep fryer: fire risk needs underwriter review." });
  if (a.annualRevenue > REVIEW_REVENUE_ABOVE)
    hits.push({ code: "REVENUE_ABOVE_1M", reason: `Annual revenue above ${rm(REVIEW_REVENUE_ABOVE)} needs underwriter review.` });
  return hits;
}

// Itemised annual premium in MYR.
function breakdown(a) {
  const lines = [{ code: "BASE", label: "Base cover", amount: RATES.base }];
  if (a.hasFryer) lines.push({ code: "FRYER", label: "Deep fryer loading", amount: RATES.fryer });
  if (a.staffCount >= STAFF_LOADING_FROM) lines.push({ code: "STAFF_6_PLUS", label: `${STAFF_LOADING_FROM} or more staff`, amount: RATES.staff6Plus });
  return lines;
}

const price = (a) => breakdown(a).reduce((sum, l) => sum + l.amount, 0);

function assess(a) {
  const errors = validate(a);
  if (errors.length) return { ok: false, errors };
  const rules = referralRules(a);
  if (rules.length) return { ok: true, outcome: "referred", rules, ruleVersion: RULE_VERSION };
  const lines = breakdown(a);
  return { ok: true, outcome: "quoted", premium: price(a), breakdown: lines, ruleVersion: RULE_VERSION };
}

module.exports = { assess, price, breakdown, referralRules, validate, RULE_VERSION, BUILDING_TYPES, RATES };
