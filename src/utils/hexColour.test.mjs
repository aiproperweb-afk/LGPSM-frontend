import test from "node:test";
import assert from "node:assert/strict";
import { normalHex } from "./hexColour.ts";

test("reads a typed colour, with or without the # and in either length", () => {
  assert.equal(normalHex("#5A2030"), "#5a2030");
  assert.equal(normalHex(" 5a2030 "), "#5a2030");
  assert.equal(normalHex("#fa0"), "#ffaa00");
});

test("ignores what is not yet a whole colour", () => {
  for (const typed of ["", "#", "#5a", "#5a203", "red", "#5a20300"]) assert.equal(normalHex(typed), null);
});
