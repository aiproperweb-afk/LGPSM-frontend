import test from "node:test";
import assert from "node:assert/strict";
import { organizerName } from "./accountType.ts";

test("an organization is called by its name, an individual organizer by their own", () => {
  assert.equal(organizerName({ fullName: "Asha Roy", profile: { organizationName: "Soil Trust" } }), "Soil Trust");
  assert.equal(organizerName({ fullName: "Asha Roy", profile: { organizationType: "INDIVIDUAL", organizationName: "" } }), "Asha Roy");
  assert.equal(organizerName({ fullName: "Asha Roy" }), "Asha Roy");
});

test("with no name at all the e-mail is shown, and never an organization placeholder", () => {
  assert.equal(organizerName({ email: "a@example.test" }), "a@example.test");
  assert.equal(organizerName("66f0c0ffee"), "Organizer");
  assert.equal(organizerName(null), "Organizer");
});
