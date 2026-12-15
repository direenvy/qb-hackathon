import { useState } from "react";
import { api } from "./api.js";
import { recentQuotes, forget } from "./recent.js";

/* The landing page. Its whole job is to say what this is and send you to the
   right place: a new quote, or back to one you already have.

   The second door matters more than it looks. A referred customer is told to
   come back for the underwriter's decision - so there has to be a way back,
   and "reopen by number" is it. Adapted from the Node implementation, which
   had this before we did. */
export default function LandingView({ onStart, onOpen, onUnderwriter }) {
  const [id, setId] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const recent = recentQuotes();

  async function open(e) {
    e?.preventDefault();
    const wanted = id.trim();
    if (!wanted) return;
    setBusy(true); setError(null);
    try {
      await api.getQuote(wanted);      // Check it exists before we switch away.
      onOpen(wanted);
    } catch {
      setError(`We have no quote numbered ${wanted}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <section className="pt-6 text-center">
        <h1 className="display text-[clamp(40px,7vw,72px)] leading-[0.9]">
          COVER YOUR CAFÉ<br />IN A MINUTE.
        </h1>
        <p className="mx-auto mt-7 max-w-[34em] text-[19px] text-slate">
          Answer four questions and get a price in ringgit straight away. If
          your café needs a closer look, an underwriter reviews it and tells
          you why. <strong className="text-forest-ink">We never guess.</strong>
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <button className="btn btn-primary text-[18px]" onClick={onStart}>
            Get a quote
          </button>
          <button className="btn btn-outline text-[18px]" onClick={onUnderwriter}>
            I'm an underwriter
          </button>
        </div>
      </section>

      <section className="mt-16 grid gap-5 sm:grid-cols-3">
        {[
          ["Four questions", "What your building is made of, how many people work there, whether there's a deep fryer, and your revenue."],
          ["A price, or a person", "Most cafés get a price in seconds. The ones that need judgement go to an underwriter instead — with no price attached."],
          ["Nothing assumed", "A question you don't answer stays unanswered. We won't fill it in for you and price it anyway."],
        ].map(([title, body]) => (
          <div key={title} className="rounded-[20px] bg-paper p-7">
            <p className="text-[17px] font-semibold text-forest-ink">{title}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-slate">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-12 rounded-[28px] bg-paper p-8">
        <h2 className="text-[22px] font-semibold text-forest-ink">
          Already have a quote?
        </h2>
        <p className="mt-2 text-[16px] text-slate">
          If an underwriter is reviewing your café, come back with your quote
          number to read their decision.
        </p>

        <form onSubmit={open} className="mt-5 flex flex-wrap items-center gap-3">
          <input
            className="field max-w-[260px]"
            placeholder="Quote number, e.g. 9"
            aria-label="Quote number"
            value={id}
            onChange={(e) => { setId(e.target.value); setError(null); }}
          />
          <button className="btn btn-outline" disabled={busy || !id.trim()}>
            {busy ? "Looking…" : "Open it"}
          </button>
        </form>

        {error && <p className="mt-4 text-[16px] text-alarm-red">{error}</p>}

        {recent.length > 0 && (
          <p className="mt-5 text-[15px] text-slate">
            Recent:{" "}
            {recent.map((r, i) => (
              <span key={r}>
                {i > 0 && " · "}
                <button
                  type="button"
                  className="font-semibold text-forest-ink underline"
                  onClick={async () => {
                    try { await api.getQuote(r); onOpen(r); }
                    catch { forget(r); setError(`Quote ${r} is no longer there.`); }
                  }}
                >
                  #{r}
                </button>
              </span>
            ))}
          </p>
        )}
      </section>
    </div>
  );
}
