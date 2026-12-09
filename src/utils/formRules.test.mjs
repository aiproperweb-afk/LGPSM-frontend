import test from "node:test";
import assert from "node:assert/strict";
import { collapseSpaces, nameProblem, passwordProblem, emailProblem, cleanEmail } from "./formRules.ts";

test("spaces are tidied to single spaces", () => {
  assert.equal(collapseSpaces("  Buddha   dev \t Maity "), "Buddha dev Maity");
});

test("names: letters and single spaces only", () => {
  assert.equal(nameProblem("Buddhadev Maity"), null);
  assert.equal(nameProblem("  Anne-Marie   O'Brien "), null);
  assert.equal(nameProblem("José Álvarez"), null);
  assert.equal(nameProblem("Dr. Rao"), null);
  assert.match(nameProblem("36478@#$%"), /only letters/);
  assert.match(nameProblem("Buddha dev @#$123"), /only letters/);
  assert.match(nameProblem("A"), /at least 2/);
  assert.match(nameProblem("   "), /required/);
});

test("passwords: 8+, capital, small, number, symbol, no spaces", () => {
  assert.equal(passwordProblem("Buddha@1234"), null);
  assert.match(passwordProblem("buddha1234"), /capital letter/);
  assert.match(passwordProblem("Buddha12"), /symbol/);
  assert.match(passwordProblem("Bud@1"), /at least 8/);
  assert.match(passwordProblem("Buddha @1234"), /spaces/);
});

test("email: trimmed, lower case, a real domain", () => {
  assert.equal(cleanEmail("  Dev@Gmail.COM "), "dev@gmail.com");
  assert.equal(emailProblem(" dev@gmail.com "), null);
  assert.match(emailProblem("dev@gmail"), /valid email/);
  assert.match(emailProblem("de v@gmail.com"), /valid email/);
  assert.match(emailProblem("dev@@gmail.com"), /valid email/);
  assert.match(emailProblem(""), /required/);
});
