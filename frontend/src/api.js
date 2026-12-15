// One place that talks to the backend. Every call goes through here, so there
// is one definition of "what went wrong" rather than a try/catch per button.

const TIMEOUT_MS = 15000;

// Name the question, so "Field required" becomes something a customer can act on.
const QUESTIONS = {
  building_type: "the building type",
  staff_count: "how many staff you have",
  has_fryer: "whether there is a deep fryer",
  annual_revenue: "your annual revenue",
};
function fieldError(e) {
  const q = QUESTIONS[e.loc?.[e.loc.length - 1]];
  if (!q) return e.msg;
  return e.type === "missing" ? `Please tell us ${q}.` : `Please check ${q}: ${e.msg}.`;
}

async function call(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...options,
    });
  } catch (err) {
    if (err.name === "TimeoutError") throw new Error("The server did not answer in time.");
    throw new Error("Could not reach the server. Is the API running on port 8000?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // FastAPI puts validation errors in detail; ours are either a string or
    // an object carrying allowedActions so a stale tab can recover.
    const d = data.detail;
    const message =
      typeof d === "string" ? d
      : d?.message ? d.message
      : Array.isArray(d) ? d.map(fieldError).join(" ")
      : res.statusText;
    const error = new Error(message);
    error.allowedActions = d?.allowedActions;
    throw error;
  }
  return data;
}

export const api = {
  createQuote: (answers) =>
    call("/api/quotes", { method: "POST", body: JSON.stringify(answers) }),
  getQuote: (id) => call(`/api/quotes/${id}`),
  referrals: () => call("/api/quotes?status=REFERRED"),
  decide: (id, body) =>
    call(`/api/quotes/${id}/decide`, { method: "POST", body: JSON.stringify(body) }),
  // acceptOffer must be true to buy at an underwriter's price (OFFERED).
  buy: (id, acceptOffer = false) =>
    call(`/api/quotes/${id}/buy`, { method: "POST", body: JSON.stringify({ accept_offer: acceptOffer }) }),
  rules: () => call("/api/rules"),
};

export const money = (n) =>
  n == null ? "—" : `RM${Number(n).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
