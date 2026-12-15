/* The customer's own list of applications, kept in their browser.
   Ported from the Node implementation. Ours remembered exactly one quote, so
   a customer with a referral in flight and a second café to insure lost the
   first one the moment they started the second. There is no login here, so
   this list is the only way back to a quote. */

const KEY = "cafecover.recent";
const LIMIT = 5;

export function recentQuotes() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(ids) ? ids.filter((i) => i != null) : [];
  } catch {
    // A corrupt entry must not take the page down with it.
    return [];
  }
}

export function remember(id) {
  if (id == null) return;
  const ids = [id, ...recentQuotes().filter((x) => x !== id)].slice(0, LIMIT);
  localStorage.setItem(KEY, JSON.stringify(ids));
}

export function forget(id) {
  localStorage.setItem(KEY, JSON.stringify(recentQuotes().filter((x) => x !== id)));
}
