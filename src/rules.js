// Café Cover underwriting rules. Pure functions: same answers in, same result out.

const BUILDING_TYPES = ["brick", "concrete", "steel", "wood"];

const LIMITS = { maxStaff: 50, maxRevenue: 5_000_000 };

function validate(a) {
  const errors = [];
  if (!BUILDING_TYPES.includes(a.buildingType)) errors.push("Building type must be one of: " + BUILDING_TYPES.join(", "));
  if (!Number.isInteger(a.staffCount) || a.staffCount < 1) errors.push("Staff count must be a whole number of at least 1");
  if (typeof a.hasFryer !== "boolean") errors.push("Fryer must be yes or no");
  if (typeof a.annualRevenue !== "number" || !Number.isFinite(a.annualRevenue) || a.annualRevenue <= 0)
    errors.push("Annual revenue must be a positive number");
  return errors;
}

// Returns the rules that send an application to an underwriter.
function referralRules(a) {
  const hits = [];
  if (a.buildingType === "wood" && a.hasFryer)
    hits.push({ code: "WOOD_FRYER", reason: "Wooden building with a deep fryer present: fire risk needs underwriter review." });
  if (a.staffCount > LIMITS.maxStaff)
    hits.push({ code: "STAFF_LIMIT", reason: `More than ${LIMITS.maxStaff} staff is outside the instant-quote appetite.` });
  if (a.annualRevenue > LIMITS.maxRevenue)
    hits.push({ code: "REVENUE_LIMIT", reason: `Annual revenue above $${LIMITS.maxRevenue.toLocaleString("en-US")} needs underwriter review.` });
  return hits;
}

// Annual premium in whole dollars.
function price(a) {
  let p = 400 + 25 * a.staffCount + 0.002 * a.annualRevenue;
  if (a.buildingType === "wood") p *= 1.15;
  if (a.hasFryer) p *= 1.25;
  return Math.round(p);
}

function assess(a) {
  const errors = validate(a);
  if (errors.length) return { ok: false, errors };
  const rules = referralRules(a);
  if (rules.length) return { ok: true, outcome: "referred", rules };
  return { ok: true, outcome: "quoted", premium: price(a) };
}

module.exports = { assess, price, referralRules, validate, BUILDING_TYPES, LIMITS };
