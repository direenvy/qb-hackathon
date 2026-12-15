import { useState } from "react";
import CustomerView from "./CustomerView.jsx";
import LandingView from "./LandingView.jsx";
import UnderwriterView from "./UnderwriterView.jsx";

export default function App() {
  // The landing page is the front door. "open" carries a quote number from
  // the landing page's reopen box through to the customer view.
  const [tab, setTab] = useState("landing");
  const [open, setOpen] = useState(null);

  const go = (next, quoteId = null) => { setOpen(quoteId); setTab(next); };

  return (
    <div className="min-h-screen">
      <header className="border-b border-[#dde0db] bg-paper">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
          <button
            className="flex items-center gap-3"
            onClick={() => go("landing")}
            aria-label="Café Cover home"
          >
            <span className="display text-[22px]">Café Cover</span>
            <span className="tag bg-linen-mist text-forest-ink">Demo</span>
          </button>

          {/* Segmented pill: one active state, filled lime. */}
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

      <main className="mx-auto max-w-[1200px] px-6 py-12">
        {tab === "landing" && (
          <LandingView
            onStart={() => go("customer")}
            onOpen={(id) => go("customer", id)}
            onUnderwriter={() => go("underwriter")}
          />
        )}
        {tab === "customer" && <CustomerView openQuoteId={open} />}
        {tab === "underwriter" && <UnderwriterView />}
      </main>

      <footer className="mx-auto max-w-[1200px] px-6 pb-16 text-sm text-slate">
        Fictional demo product. Pricing is invented and is not a real insurance
        rate. Checkout is simulated — no payment is taken.
      </footer>
    </div>
  );
}
