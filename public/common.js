async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(data.errors ? data.errors.join(". ") : data.error);
  return data;
}
const money = (n) => "RM" + Number(n).toLocaleString("en-US");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const answersHtml = (a) => `<dl>
  <dt>Building</dt><dd>${esc(a.buildingType)}</dd>
  <dt>Staff</dt><dd>${a.staffCount}</dd>
  <dt>Deep fryer</dt><dd>${a.hasFryer ? "Yes" : "No"}</dd>
  <dt>Annual revenue</dt><dd>${money(a.annualRevenue)}</dd></dl>`;
const historyHtml = (h) => `<ul class="history">${h.map((e) => `<li>${new Date(e.at).toLocaleString()}: ${esc(e.event)}</li>`).join("")}</ul>`;
const breakdownHtml = (app) => app.breakdown ? `<dl class="breakdown">${app.breakdown.map((l) => `<dt>${esc(l.label)}</dt><dd>${money(l.amount)}</dd>`).join("")}<dt>Total</dt><dd>${money(app.premium)}</dd></dl>
  <p class="muted">Priced under rulebook ${esc(app.ruleVersion)}. This price is saved with your application and won't change if the rules do.</p>` : "";
