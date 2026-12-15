import { useEffect, useState } from "react";
import { api, money } from "./api.js";

// The customer's own reference, kept in the browser. Without it, switching
// tabs or refreshing loses the quote and a referred customer can never come
// back to read the underwriter's decision - which is half the product.
const SAVED_QUOTE = "cafecover.quoteId";

// has_fryer starts unanswered (null), never Yes or No: the rulebook needs an
// explicit answer, and a default would price a wooden café that skipped it.
const BLANK = {
  building_type: "brick",
  staff_count: 3,
  has_fryer: null,
  annual_revenue: 400000,
};

// A blank number box is unanswered, not zero. Leave it out so the API refuses.
const num = (v) => (v === "" || v == null ? undefined : Number(v));

export default function CustomerView() {
  const [answers, setAnswers] = useState(BLANK);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Restore the last quote on mount, so a refresh or a tab switch does not
  // throw the customer back to an empty form.
  useEffect(() => {
    const id = localStorage.getItem(SAVED_QUOTE);
    if (!id) return;
    api.getQuote(id)
       .then(setQuote)
       .catch(() => localStorage.removeItem(SAVED_QUOTE));
  }, []);

  const set = (k, v) => setAnswers((a) => ({ ...a, [k]: v }));

  async function run(fn) {
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      setQuote(result);
      localStorage.setItem(SAVED_QUOTE, result.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e) => {
    e.preventDefault();
    run(() => api.createQuote({
      building_type: answers.building_type,
      staff_count: num(answers.staff_count),
      annual_revenue: num(answers.annual_revenue),
      ...(answers.has_fryer === null ? {} : { has_fryer: answers.has_fryer }),
    }));
  };

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <section>
        <h1 className="display text-[52px]">INSURE<br />YOUR CAFÉ<br />TODAY.</h1>
        <p className="mt-6 max-w-sm text-[18px] text-slate">
          Four questions. A price in seconds, or a note from an underwriter if
          your café needs a human eye.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-5">
          <label className="block">
            <span className="text-sm font-medium text-charcoal">Building type</span>
            <select
              className="field mt-2"
              value={answers.building_type}
              onChange={(e) => set("building_type", e.target.value)}
            >
              <option value="brick">Brick</option>
              <option value="concrete">Concrete</option>
              <option value="wood">Wood</option>
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-charcoal">Staff</span>
            <input
              type="number" min="0" className="field mt-2"
              value={answers.staff_count}
              onChange={(e) => set("staff_count", e.target.value)}
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-charcoal">Annual revenue (RM)</span>
            <input
              type="number" min="0" step="1000" className="field mt-2"
              value={answers.annual_revenue}
              onChange={(e) => set("annual_revenue", e.target.value)}
            />
          </label>

          <fieldset className="pt-1">
            <legend className="text-sm font-medium text-charcoal">Is there a deep fryer on the premises?</legend>
            <div className="mt-2 flex gap-6">
              {[["Yes", true], ["No", false]].map(([label, value]) => (
                <label key={label} className="flex items-center gap-2">
                  <input
                    type="radio" name="has_fryer" className="h-5 w-5 accent-[#163300]"
                    checked={answers.has_fryer === value}
                    onChange={() => set("has_fryer", value)}
                  />
                  <span className="text-[16px] text-charcoal">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex items-center gap-6 pt-2">
            <button className="btn btn-primary" disabled={busy}>
              {busy ? "Working…" : "Get my price"}
            </button>
            <button
              type="button"
              className="text-[16px] font-medium text-forest-ink underline"
              onClick={() => {
                localStorage.removeItem(SAVED_QUOTE);
                setAnswers(BLANK); setQuote(null); setError(null);
              }}
            >
              Start again
            </button>
          </div>
        </form>
      </section>

      <section>
        {error && (
          <div className="rounded-[10px] border border-alarm-red/40 bg-alarm-red/5 p-6 text-alarm-red">
            {error}
          </div>
        )}

        {!quote && !error && (
          <div className="rounded-[28px] bg-fog p-10 text-slate">
            Your quote will appear here.
          </div>
        )}

        {quote && <Result quote={quote} onChange={setQuote} />}
      </section>
    </div>
  );
}

function Result({ quote, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // An underwriter's price must be accepted explicitly before it can be bought.
  const [accepted, setAccepted] = useState(false);
  const offered = quote.status === "OFFERED";

  const referred = quote.status === "REFERRED";
  const canBuy = quote.allowedActions.includes("buy");

  async function buy() {
    setBusy(true); setError(null);
    try { onChange(await api.buy(quote.id, offered && accepted)); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setBusy(true); setError(null);
    try { onChange(await api.getQuote(quote.id)); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (quote.status === "BOUND") {
    return (
      <div className="rounded-[28px] bg-forest-ink p-10 text-paper">
        <span className="tag bg-lime-voltage text-forest-ink">Covered</span>
        <h2 className="display mt-6 text-[45px] text-lime-voltage">
          {money(quote.payable_price)}
        </h2>
        <p className="mt-4 text-[18px]">
          Reference #{quote.id}. Simulated purchase — no payment was taken.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[28px] bg-fog p-10">
      <div className="flex items-center gap-3">
        <span className={`tag ${referred ? "bg-forest-ink text-lime-voltage" : "bg-linen-mist text-forest-ink"}`}>
          {referred ? "Review required" : "Instant quote"}
        </span>
        <span className="text-sm text-slate">Quote #{quote.id}</span>
      </div>

      {referred ? (
        <>
          <h2 className="display mt-6 text-[36px]">An underwriter is looking at this.</h2>
          <ul className="mt-5 space-y-2 text-[18px] text-charcoal">
            {quote.referral_reasons.map((r) => <li key={r}>• {r}</li>)}
          </ul>
          <p className="mt-5 text-[16px] text-slate">
            We have not given you a price, because this one needs a person to
            set it. You will see their decision and the reason for it here.
          </p>
          <button className="btn btn-outline mt-7" onClick={refresh} disabled={busy}>
            {busy ? "Checking…" : "Check for a decision"}
          </button>
        </>
      ) : (
        <>
          <h2 className="display mt-6 text-[61px]">{money(quote.payable_price)}</h2>
          <p className="text-[16px] text-slate">a year</p>

          <div className="mt-7 rounded-[10px] bg-paper p-6">
            <p className="text-sm font-semibold text-charcoal">Why this price</p>
            <ul className="mt-3 space-y-2">
              {quote.factors.map((f) => (
                <li key={f.code} className="flex justify-between text-[16px]">
                  <span className="text-charcoal">{f.label}</span>
                  <span className="font-medium text-forest-ink">{money(f.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {quote.status === "OFFERED" && (
        <div className="mt-7 rounded-[10px] bg-paper p-6">
          <p className="text-sm font-semibold text-charcoal">The underwriter's note</p>
          <p className="mt-2 text-[16px] text-charcoal">{quote.note}</p>
          <p className="mt-4 text-[16px] text-slate">
            Priced at {money(quote.payable_price)} by {quote.decided_by}.
          </p>
        </div>
      )}

      {error && <p className="mt-5 text-alarm-red">{error}</p>}

      {canBuy && offered && (
        <label className="mt-7 flex items-center gap-3">
          <input
            type="checkbox" className="h-5 w-5 accent-[#163300]"
            checked={accepted} onChange={(e) => setAccepted(e.target.checked)}
          />
          <span className="text-[16px] text-charcoal">
            I accept the underwriter's price of {money(quote.payable_price)}
          </span>
        </label>
      )}

      {canBuy && (
        <button className="btn btn-primary mt-7" onClick={buy} disabled={busy || (offered && !accepted)}>
          {busy ? "Working…" : `Buy for ${money(quote.payable_price)}`}
        </button>
      )}

      {quote.status === "DECLINED" && (
        <div className="mt-7 rounded-[10px] bg-paper p-6">
          <p className="text-[16px] text-charcoal">
            We cannot offer cover for this café. {quote.note}
          </p>
        </div>
      )}
    </div>
  );
}
