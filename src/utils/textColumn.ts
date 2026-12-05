/** How many rows under the heading are prepared as text in the sample sheet */
export const TEXT_ROWS = 1000;

/**
 * Formats a sheet's column as Text. Excel shows a long number typed into an ordinary cell as 9.18241E+11; in a text cell a mobile number
 * stays exactly as typed, with its country code and any leading 0. Empty cells are ignored when the sheet is read back.
 */
export function keepAsText(XLSX: typeof import("xlsx"), sheet: import("xlsx").WorkSheet, column: number, rows = TEXT_ROWS): void {
  if (column < 0) return;
  for (let r = 1; r <= rows; r++) {
    const at = XLSX.utils.encode_cell({ r, c: column });
    const cell = sheet[at];
    sheet[at] = { t: "s", v: cell ? String(cell.v) : "", z: "@" };
  }
  const range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
  range.e.r = Math.max(range.e.r, rows);
  range.e.c = Math.max(range.e.c, column);
  sheet["!ref"] = XLSX.utils.encode_range(range);
}
