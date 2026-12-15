import { useEffect, useLayoutEffect, useRef, useState } from "react";
import CustomerView from "./CustomerView.jsx";
import LandingView from "./LandingView.jsx";
import UnderwriterView from "./UnderwriterView.jsx";
import { lastQuote } from "./recent.js";
import rulebook from "./rulebook_cases.json";

const example = rulebook.cases.find((item) => item.id === "concrete-fryer-3-staff");

function currentView() {
  const id = new URLSearchParams(location.search).get("id");
  if (id && /^\d+$/.test(id)) return { tab: "customer", id };
  switch (location.hash) {
    case "#referrals": return { tab: "underwriter" };
    case "#formCard": return { tab: "customer" };
    case "#example": return { tab: "customer", example };
    default: return { tab: "landing", lookup: location.hash === "#reopen" };
  }
}

// Update a submitted quote's permalink without remounting the form.
function quoteChanged(id) {
  history.replaceState(null, "", id ? `/?id=${id}` : "/#formCard");
}

export default function App() {
  const [view, setView] = useState(currentView);
  const main = useRef(null);
  const { tab } = view;

  useEffect(() => {
    const sync = () => setView(currentView());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
    };
  }, []);

  useLayoutEffect(() => {
    if (tab !== "landing") {
      window.scrollTo({ top: 0, behavior: "instant" });
      main.current.focus({ preventScroll: true });
    }
  }, [tab]);

  function go(next) {
    if (next === tab) return;
    // Returning from the underwriter tab resumes the last quote. The home
    // page's Get your quote link always opens a fresh questionnaire.
    const saved = next === "customer" && lastQuote();
    const target = {
      landing: "/",
      customer: saved ? `/?id=${saved}` : "/#formCard",
      underwriter: "/#referrals",
    };
    history.pushState(null, "", target[next]);
    setView(currentView());
    if (next === "landing") window.scrollTo({ top: 0, behavior: "instant" });
  }

  if (tab === "landing") {
    return (
      <LandingView
        lookup={view.lookup}
        onClose={() => {
          history.replaceState(null, "", "/");
          setView(currentView());
        }}
        onOpen={(quote) => {
          quoteChanged(quote.id);
          setView({ tab: "customer", quote });
        }}
      />
    );
  }

  if (tab === "customer") {
    return (
      <div className="quote-view">
        <header>
          <div className="wrap bar">
            <button className="brand" onClick={() => go("landing")} aria-label="Café Cover home">
              <img src="/static/landing/mark.svg" alt="" width="36" height="36" />
              Café Cover
            </button>
            <nav aria-label="Customer">
              <a href="/#formCard" aria-current="page">Get a quote</a>
              <a href="/#reopen" aria-haspopup="dialog">My quotes</a>
            </nav>
            <button className="underwriter" onClick={() => go("underwriter")}>
              Underwriter
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
            </button>
            <div className="role">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="3.8" /><path d="M4.5 20c0-4 3.1-6 7.5-6s7.5 2 7.5 6" />
              </svg>
              <span>Customer<small>Demo workspace</small></span>
            </div>
          </div>
        </header>
        <main ref={main} tabIndex={-1} className="wrap">
          <CustomerView
            key={view.id ?? view.quote?.id ?? view.example?.id ?? "customer"}
            openQuoteId={view.id}
            initialQuote={view.quote}
            initialExample={view.example}
            onQuoteChange={quoteChanged}
          />
        </main>
        <footer className="wrap">
          Café Cover is a demo. Prices and purchases are simulated. No payment is taken.
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[#dde0db] bg-paper">
        <div className="mx-auto flex min-h-16 max-w-[1200px] flex-wrap items-center justify-between gap-2 px-6 py-2">
          <button
            className="flex items-center gap-3"
            onClick={() => go("landing")}
            aria-label="Café Cover home"
          >
            <span className="display text-[22px]">Café Cover</span>
            <span className="tag bg-linen-mist text-forest-ink">Demo</span>
          </button>

          <nav className="pill flex bg-[#eef0ec] p-1">
            {[
              ["customer", "Get a quote"],
              ["underwriter", "Underwriter"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => go(key)}
                className={`pill px-4 py-2 text-sm font-medium transition ${
                  tab === key ? "bg-lime-voltage text-forest-ink" : "text-charcoal"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main ref={main} tabIndex={-1} className="mx-auto max-w-[1200px] px-6 py-12 focus:outline-none">
        <UnderwriterView />
      </main>

      <footer className="mx-auto max-w-[1200px] px-6 pb-16 text-sm text-slate">
        Fictional demo product. Pricing is invented and is not a real insurance
        rate. Checkout is simulated — no payment is taken.
      </footer>
    </div>
  );
}
