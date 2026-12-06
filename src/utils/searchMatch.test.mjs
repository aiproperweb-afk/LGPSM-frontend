import test from "node:test";
import assert from "node:assert/strict";
import { searchMatches } from "./searchMatch.ts";

const guest = ["Dev Roy", "dev@x.test", "+919830000144"];
test("names and emails ignore capitals and outer spaces", () => {
  assert.equal(searchMatches("  DEV ", guest), true);
  assert.equal(searchMatches("dev@", guest), true);
  assert.equal(searchMatches("zzz", guest), false);
  assert.equal(searchMatches("", guest), true);
});
test("a phone number is found however it is typed or saved", () => {
  for (const q of ["98300 00144", "+91 98300 00144", "9830000144", "00144", "98300-00144"]) assert.equal(searchMatches(q, guest), true, q);
  assert.equal(searchMatches("98300 00145", guest), false);
  assert.equal(searchMatches("+91 98300 00144", ["Dev", "", "9830000144"]), true);
});
test("letters mixed with digits are never read as a phone number", () => {
  assert.equal(searchMatches("roy 144", guest), false);
});
