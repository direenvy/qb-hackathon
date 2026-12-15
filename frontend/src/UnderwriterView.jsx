import { useEffect, useState } from "react";
import { api, money } from "./api.js";

export default function UnderwriterView() {
  const [queue, setQueue] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);

  async function load() {
    setError(null);
    try {
      const data = await api.referrals();
      setQueue(data.quotes);
      // Keep the open case in step with the queue; drop it once decided.
      if (selected && !data.quotes.some((q) => q.id === selected.id)) setSelected(null);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <section>
        <div className="flex items-baseline justify-between">
          <h1 className="display text-[36px]">REFERRALS</h1>
          <button className="text-sm font-medium text-forest-ink underline" onClick={load}>
            Refresh
          </button>
        </div>
        <p className="mt-2 text-[16px] text-slate">
          {queue.length} waiting for a decision
        </p>
        <a className="btn btn-primary mt-4 inline-flex" href="/underwriter">
          Open dashboard
        </a>

        {error && <p className="mt-4 text-alarm-red">{error}</p>}

        <ul className="mt-6 space-y-3">
          {queue.map((q) => (
            <li key={q.id}>
              <button
                onClick={() => setSelected(q)}
                className={`w-full rounded-[10px] border p-5 text-left transition ${
                  selected?.id === q.id
                    ? "border-forest-ink bg-linen-mist"
                    : "border-transparent bg-paper hover:border-pebble"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-charcoal">Quote #{q.id}</span>
                  <span className="text-sm text-slate">{money(q.annual_revenue)} revenue</span>
                </div>
                <p className="mt-2 text-sm text-slate">{q.referral_reasons[0]}</p>
              </button>
            </li>
          ))}
          {queue.length === 0 && !error && (
            <li className="rounded-[10px] bg-paper p-6 text-slate">
              Nothing waiting. Submit a wooden café with a fryer to see one here.
            </li>
          )}
        </ul>
      </section>

      <section>
        {selected?.answers ? (
          <div className="rounded-[28px] bg-paper p-6">
            <h2 className="text-xl font-bold">Application #{selected.id}</h2>
            <p className="mt-3">Review all ten answers, the referral reasons and the permitted price range in the dashboard.</p>
            <a className="btn btn-primary mt-4 inline-flex" href={`/underwriter?application=${selected.id}`}>Review application</a>
          </div>
        ) : selected ? (
          <Decide quote={selected} onDone={() => { setSelected(null); load(); }} />
        ) : (
          <div className="rounded-[28px] bg-paper p-10 text-slate">
            Choose a referral to see the answers and the rule that triggered it.
          </div>
        )}
      </section>
    </div>
  );
}

function Decide({ quote, onDone }) {
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function send(action) {
    setBusy(true); setError(null);
    try {
      await api.decide(quote.id, {
        action,
        price: action === "decline" ? null : Number(price),
        note,
      });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  // A note is always required - the customer reads it. A price is required
  // unless we are declining. The server enforces both; this just stops the
  // user making a request that is going to be refused.
  const canOffer = note.trim() && Number(price) > 0;
  const canDecline = note.trim().length > 0;

  return (
    <div className="rounded-[28px] bg-paper p-10 shadow-[rgba(0,0,0,0.08)_0px_6px_20px_0px]">
      <div className="flex items-center gap-3">
        <span className="tag bg-forest-ink text-lime-voltage">Referred</span>
        <span className="text-sm text-slate">Quote #{quote.id}</span>
      </div>

      <h2 className="display mt-6 text-[36px]">WHY IT CAME TO YOU</h2>
      <ul className="mt-4 space-y-2 text-[18px] text-charcoal">
        {quote.referral_reasons.map((r) => <li key={r}>• {r}</li>)}
      </ul>

      <div className="mt-7 grid gap-4 rounded-[10px] bg-fog p-6 sm:grid-cols-2">
        <Answer label="Building" value={quote.building_type} />
        <Answer label="Staff" value={quote.staff_count} />
        <Answer label="Deep fryer" value={quote.has_fryer ? "Yes" : "No"} />
        <Answer label="Annual revenue" value={money(quote.annual_revenue)} />
        <Answer label="Rules version" value={quote.rule_version} />
        <Answer label="Automatic price" value="none — referred before pricing" />
      </div>

      <div className="mt-8 space-y-5">
        <label className="block">
          <span className="text-sm font-medium text-charcoal">Your price (RM)</span>
          <input
            type="number" min="1" className="field mt-2" value={price}
            placeholder="e.g. 980"
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-charcoal">
            Note to the customer <span className="text-slate">(required)</span>
          </span>
          <textarea
            rows={3} className="field mt-2" value={note}
            placeholder="Loaded for fire risk: a deep fryer in a timber building."
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {error && <p className="text-alarm-red">{error}</p>}

        <div className="flex flex-wrap items-center gap-5 pt-1">
          <button
            className="btn btn-primary"
            disabled={busy || !canOffer}
            onClick={() => send("counter")}
          >
            Offer {Number(price) > 0 ? money(Number(price)) : "a price"}
          </button>
          <button
            className="btn btn-outline"
            disabled={busy || !canDecline}
            onClick={() => send("decline")}
          >
            Decline
          </button>
          {!note.trim() && (
            <span className="text-sm text-slate">A note is required either way.</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Answer({ label, value }) {
  return (
    <div>
      <p className="text-sm text-slate">{label}</p>
      <p className="text-[16px] font-medium text-charcoal">{value}</p>
    </div>
  );
}
