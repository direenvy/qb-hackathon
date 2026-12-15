import { useEffect, useState } from "react";
import { api, money } from "./api.js";
import { remember } from "./recent.js";
// The same file the Python tests and the Node implementation both run. The
// demo chips below load real test cases, so what we show on stage is exactly
// what CI checks - nobody is typing a lucky number into a form.
import rulebook from "./rulebook_cases.json";

// The customer's own reference, kept in the browser. Without it, switching
// tabs or refreshing loses the quote and a referred customer can never come
// back to read the underwriter's decision - which is half the product.
const SAVED_QUOTE = "cafecover.quoteId";

// Nothing is pre-answered. A default here is the same mistake has_fryer made
// on the server: an answer the customer never gave, treated as one they did.
// Brick was selected for them before this changed.
const BLANK = {
  building_type: "",
  staff_count: "",
  has_fryer: null,
  annual_revenue: "",
};

const FIELD = {
  buildingType: "building_type", staffCount: "staff_count",
  hasFryer: "has_fryer", annualRevenue: "annual_revenue",
};

// Colour carries the same meaning as the words. Amber is "a person is
// looking at this", red is "no", green is "you have a price". Ported from the
// Node implementation, where every status had its own pill; ours rendered
// referred, offered and declined in the same two greens.
const STATUS_TAG = {
  QUOTED: "bg-linen-mist text-forest-ink",
  REFERRED: "bg-[#fff4e0] text-[#9a6500]",
  OFFERED: "bg-linen-mist text-forest-ink",
  DECLINED: "bg-[#ffebe7] text-[#a8200d]",
  BOUND: "bg-lime-voltage text-forest-ink",
};

const STATUS_LABEL = {
  QUOTED: "Instant quote",
  REFERRED: "Review required",
  OFFERED: "Underwriter priced this",
  DECLINED: "Declined",
  BOUND: "Covered",
};

export default function CustomerView({ openQuoteId = null }) {
  const [answers, setAnswers] = useState(BLANK);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Restore the last quote on mount, so a refresh or a tab switch does not
  // throw the customer back to an empty form.
  useEffect(() => {
    // A number handed over by the landing page wins over the last one we saw.
    const id = openQuoteId ?? localStorage.getItem(SAVED_QUOTE);
    if (!id) return;
    api.getQuote(id)
       .then((q) => { setQuote(q); remember(q.id); })
       .catch(() => localStorage.removeItem(SAVED_QUOTE));
  }, [openQuoteId]);

  const set = (k, v) => setAnswers((a) => ({ ...a, [k]: v }));

  async function run(fn) {
    setBusy(true);
    setError(null);
    try {
      const result = await fn();
      setQuote(result);
      localStorage.setItem(SAVED_QUOTE, result.id);
      remember(result.id);   // So the landing page can offer it again later.
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Say which question is unanswered, in the words the question used. The
  // server rejects an incomplete submission too, and must keep doing so - but
  // its message is "Input should be a valid boolean", which is written for
  // whoever wrote the API, not for someone insuring a café.
  const missing = () => {
    if (!answers.building_type) return "Please choose what your building is made of.";
    if (answers.staff_count === "" || answers.staff_count === null)
      return "Please tell us how many people work there.";
    if (answers.has_fryer === null)
      return "Please answer whether there is a deep fryer on the premises.";
    if (answers.annual_revenue === "" || answers.annual_revenue === null)
      return "Please tell us your revenue for the year.";
    return null;
  };

  const submit = (e) => {
    e.preventDefault();
    const problem = missing();
    if (problem) { setError(problem); setQuote(null); return; }
    run(() => api.createQuote({
      ...answers,
      staff_count: Number(answers.staff_count),
      annual_revenue: Number(answers.annual_revenue),
    }));
  };

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <section>
        <h1 className="display text-[52px]">INSURE<br />YOUR CAFÉ<br />TODAY.</h1>
        <p className="mt-6 max-w-sm text-[18px] text-slate">
          Four questions. A price in seconds, or a note from an underwriter if
          your café needs a human eye.
        </p>

        <DemoCases onPick={(a) => { setAnswers(a); setQuote(null); setError(null); }} />

        <Describe onFilled={(filled) => setAnswers((a) => ({ ...a, ...filled }))} />

        <form onSubmit={submit} className="mt-8">
          {/* One tall card. Label small and quiet on the left, the value big
              and dark on the right, hairline dividers between rows. */}
          <div className="rounded-[28px] bg-paper p-8 shadow-[rgba(0,0,0,0.15)_0px_10px_32px_0px,rgba(0,0,0,0.04)_0px_40px_40px_0px]">

            <Row label="Your building">
              <div className="relative">
                <select
                  className="w-full appearance-none rounded-full bg-fog py-3 pl-5 pr-12 text-right text-[22px] font-semibold text-forest-ink"
                  value={answers.building_type}
                  onChange={(e) => set("building_type", e.target.value)}
                >
                  <option value="" disabled>Choose…</option>
                  <option value="brick">Brick</option>
                  <option value="concrete">Concrete</option>
                  <option value="wood">Wood</option>
                </select>
                <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-forest-ink">▾</span>
              </div>
            </Row>

            <Divider />

            <Row label="People working there">
              <input
                type="number" min="0"
                className="w-full bg-transparent text-right text-[32px] font-bold text-forest-ink outline-none"
                value={answers.staff_count}
                onChange={(e) => set("staff_count", Number(e.target.value))}
              />
            </Row>

            <Divider />

            <Row label="Revenue a year">
              <div className="flex items-baseline justify-end gap-2">
                <span className="text-[18px] font-semibold text-pebble">RM</span>
                <input
                  type="number" min="0" step="1000"
                  className="w-full bg-transparent text-right text-[32px] font-bold text-forest-ink outline-none"
                  value={answers.annual_revenue}
                  onChange={(e) => set("annual_revenue", e.target.value)}
                />
              </div>
            </Row>

            <Divider />

            {/* A switch rather than a checkbox: this single answer is what
                sends a café to an underwriter, so it should look like a
                decision, not like small print. */}
            <div className="flex w-full items-center justify-between gap-6 py-5">
              <span>
                <span className="block text-[16px] font-medium text-charcoal">Deep fryer on the premises</span>
                <span className="mt-1 block text-sm text-slate">
                  {answers.has_fryer === null
                    ? "Not answered yet — we will not guess"
                    : answers.has_fryer
                      ? "Yes — adds a fire loading"
                      : "No"}
                </span>
              </span>
              <div className="flex shrink-0 gap-2">
                {[["Yes", true], ["No", false]].map(([label, value]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => set("has_fryer", value)}
                    className={`rounded-full px-5 py-2 text-[15px] font-semibold transition ${
                      answers.has_fryer === value
                        ? "bg-forest-ink text-lime-voltage"
                        : "bg-fog text-charcoal hover:bg-linen-mist"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2 rounded-[10px] bg-linen-mist px-5 py-4 text-sm text-forest-ink">
              Demo rates, invented for this prototype. Nothing here is a real
              insurance price and no payment is taken.
            </div>

            <button className="btn btn-primary mt-7 w-full text-[18px]" disabled={busy}>
              {busy ? "Working…" : "Get my price"}
            </button>

            <button
              type="button"
              className="mt-4 w-full text-[16px] font-medium text-forest-ink underline"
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
          <div className="rounded-[28px] bg-paper p-10 text-slate">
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

  const referred = quote.status === "REFERRED";
  const [accepted, setAccepted] = useState(false);
  const canBuy = quote.allowedActions.includes("buy");

  async function buy() {
    setBusy(true); setError(null);
    try { onChange(await api.buy(quote.id)); }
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
    <div className="rounded-[28px] bg-paper p-10 shadow-[rgba(0,0,0,0.08)_0px_6px_20px_0px]">
      <div className="flex items-center gap-3">
        <span className={`tag ${STATUS_TAG[quote.status] || "bg-linen-mist text-forest-ink"}`}>
          {STATUS_LABEL[quote.status] || quote.status}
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

          {/* A quote an underwriter priced has no automatic factors - it was
              referred before pricing ran - so there is nothing to itemise and
              the panel would draw empty. Their note explains the price
              instead, and it is right below this. */}
          {quote.factors?.length > 0 && (
          <div className="mt-7 rounded-[10px] bg-fog p-6">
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
          )}
        </>
      )}

      {quote.status === "OFFERED" && (
        <div className="mt-7 rounded-[10px] bg-fog p-6">
          <p className="text-sm font-semibold text-charcoal">The underwriter's note</p>
          <p className="mt-2 text-[16px] text-charcoal">{quote.note}</p>
          <p className="mt-4 text-[16px] text-slate">
            Priced at {money(quote.payable_price)} by {quote.decided_by}.
          </p>
        </div>
      )}

      {error && <p className="mt-5 text-alarm-red">{error}</p>}

      {canBuy && (
        <>
          {/* An underwriter's price is a different number from the one the
              customer asked for, so buying it is a decision, not a click.
              Ported from the Node implementation. An instant quote needs no
              such step - the customer saw that price before they got here. */}
          {quote.status === "OFFERED" && (
            <label className="mt-7 flex items-start gap-3 text-[16px] text-charcoal">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-forest-ink"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                I accept the underwriter's price of {money(quote.payable_price)}.
              </span>
            </label>
          )}
          <button
            className="btn btn-primary mt-5"
            onClick={buy}
            disabled={busy || (quote.status === "OFFERED" && !accepted)}
          >
            {busy ? "Working…" : `Buy for ${money(quote.payable_price)}`}
          </button>
        </>
      )}

      {quote.status === "DECLINED" && (
        <div className="mt-7 rounded-[10px] bg-fog p-6">
          <p className="text-[16px] text-charcoal">
            We cannot offer cover for this café. {quote.note}
          </p>
        </div>
      )}
    </div>
  );
}


/* The one place a model touches this product. It fills the form in; it does
   not price anything and does not decide anything. Every field it suggests is
   visible and editable before the customer submits, and if it fails the form
   still works exactly as it did before. */
function Describe({ onFilled }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function run() {
    setBusy(true);
    setResult(null);
    try {
      const out = await api.extract(text);
      onFilled(out.answers);
      setResult(out);
    } catch (err) {
      setResult({ answers: {}, missing: [], note: err.message });
    } finally {
      setBusy(false);
    }
  }

  const filledCount = result ? Object.keys(result.answers).length : 0;

  return (
    <div className="mt-8 rounded-[28px] bg-linen-mist p-8">
      <p className="text-[18px] font-semibold text-forest-ink">
        In a hurry? Describe your café instead
      </p>
      <p className="mt-2 text-[16px] text-spruce">
        We fill the form in. You check it. The price still comes from the
        rules, never from the AI.
      </p>
      <textarea
        rows={5}
        className="field mt-4 text-[16px] leading-relaxed"
        placeholder="A small bakery in a brick shophouse, three staff, we have a deep fryer, about RM400k a year."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        type="button"
        className="btn btn-outline mt-4 w-full"
        disabled={busy || !text.trim()}
        onClick={run}
      >
        {busy ? "Reading…" : "Fill the form for me"}
      </button>

      {result && (
        <p className="mt-4 text-[16px] font-medium text-forest-ink">
          {filledCount > 0
            ? `Filled in ${filledCount} of 4 — please check them below${
                result.missing.length ? `, and add ${result.missing.length} we could not find` : ""
              }.`
            : result.note || "We could not read that. Please fill the form in yourself."}
        </p>
      )}
    </div>
  );
}


function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-6 py-5">
      <span className="shrink-0 text-[16px] text-slate">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-fog" />;
}


/* Load a case from the shared rulebook. Ported from the Node implementation,
   which had the better idea: the demo buttons and the test suite read the same
   file, so a scenario shown on stage is one CI already checks. If someone
   changes a rate and forgets a fixture, the demo breaks in front of us rather
   than quietly disagreeing with the tests. */
function DemoCases({ onPick }) {
  const [shown, setShown] = useState(null);

  return (
    <div className="mt-8">
      <p className="text-sm font-semibold text-charcoal">
        Demo cases — the same ones the tests check
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {rulebook.cases.map((c) => (
          <button
            key={c.id}
            type="button"
            className="rounded-full bg-paper px-4 py-2 text-sm font-medium text-forest-ink transition hover:bg-linen-mist"
            onClick={() => {
              const answers = { ...BLANK };
              for (const [k, v] of Object.entries(c.answers)) answers[FIELD[k]] = v;
              onPick(answers);
              setShown(c);
            }}
          >
            {c.title}
          </button>
        ))}
      </div>
      {shown && (
        <p className="mt-3 text-sm text-slate" aria-live="polite">
          Expected: <strong className="text-forest-ink">{shown.expect.outcome}</strong>
          {shown.expect.premium != null && ` at ${money(shown.expect.premium)}`}
          {shown.expect.outcome === "error" && " — this case leaves a question unanswered on purpose"}
        </p>
      )}
    </div>
  );
}
