import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { keepAsText } from "./textColumn.ts";

test("the mobile column of the sample is text, and the empty prepared rows are not read as guests", () => {
  const sheet = XLSX.utils.json_to_sheet([{ Name: "Guest Name", Mobile: "+919876543210" }]);
  keepAsText(XLSX, sheet, 1, 20);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Invitees");
  const back = XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer", cellNF: true });
  const read = back.Sheets.Invitees;
  assert.equal(read.B2.v, "+919876543210");
  assert.equal(read.B2.z, "@");
  assert.equal(read.B15.z, "@");
  const rows = XLSX.utils.sheet_to_json(read, { header: 1 }).filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  assert.equal(rows.length, 2);
});
