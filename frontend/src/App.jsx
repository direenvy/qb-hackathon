import { useState } from "react";
import CustomerView from "./CustomerView.jsx";
import UnderwriterView from "./UnderwriterView.jsx";

export default function App() {
  const [tab, setTab] = useState("customer");

  return (
    <div className="min-h-screen">
      <header className="border-b border-[#dde0db] bg-paper">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="display text-[22px]">Café Cover</span>
            <span className="tag bg-linen-mist text-forest-ink">Demo</span>
          </div>

          {/* Segmented pill: one active state, filled lime. */}
          <nav className="pill flex bg-[#eef0ec] p-1">
            {[
              ["customer", "Get a quote"],
              ["underwriter", "Underwriter"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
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
        {tab === "customer" ? <CustomerView /> : <UnderwriterView />}
      </main>

      <footer className="mx-auto max-w-[1200px] px-6 pb-16 text-sm text-slate">
        Fictional demo product. Pricing is invented and is not a real insurance
        rate. Checkout is simulated — no payment is taken.
      </footer>
    </div>
  );
}
