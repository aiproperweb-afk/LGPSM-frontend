/** What was typed as a colour, as "#rrggbb": "#abc", "abc", "#AABBCC" and "aabbcc" are all accepted; anything unfinished is null. */
export function normalHex(typed: string): string | null {
  const hex = typed.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${hex.split("").map((c) => c + c).join("")}`;
  return null;
}
