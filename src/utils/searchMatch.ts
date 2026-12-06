/**
 * Does a search box entry match any of these values? Capitals and spaces around the entry are ignored. When the entry is only a phone
 * number (digits, spaces, +, - or brackets) it is compared as digits, so "98300 00144", "+91 98300 00144" and "9830000144" all find the
 * same guest, whichever way the number was saved or is shown.
 */
export function searchMatches(entry: string, values: (string | null | undefined)[]): boolean {
  const term = entry.trim().toLowerCase();
  if (!term) return true;
  if (values.some((v) => (v || "").toLowerCase().includes(term))) return true;
  if (/^[\d\s+\-()]+$/.test(term)) {
    const digits = term.replace(/\D/g, "");
    // a number typed with its country code (+91 ...) also finds one saved without it
    const wanted = digits.length > 10 ? [digits, digits.slice(-10)] : [digits];
    if (digits.length >= 2) return values.some((v) => { const d = (v || "").replace(/\D/g, ""); return wanted.some((w) => d.includes(w)); });
  }
  return false;
}
