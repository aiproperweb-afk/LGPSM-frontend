import test from "node:test";
import assert from "node:assert/strict";
import { CONTACTS_UNSUPPORTED, pickContact, toContact } from "./contacts.ts";

test("a saved number with a country code or leading zero fills as 10 digits", () => {
  assert.deepEqual(toContact({ name: [" Asha "], tel: ["+91 98765 43210"], email: ["a@x.com"] }), { name: "Asha", phone: "9876543210", email: "a@x.com" });
  assert.equal(toContact({ tel: ["098765 43210"] }).phone, "9876543210");
});

test("a browser without a contact picker says so; closing the picker is not an error", async () => {
  await assert.rejects(pickContact(undefined), { message: CONTACTS_UNSUPPORTED });
  assert.equal(await pickContact({ select: async () => [] }), null);
  const asked = [];
  await pickContact({ getProperties: async () => ["name", "tel"], select: async (p) => { asked.push(...p); return []; } });
  assert.deepEqual(asked, ["name", "tel"]);
});
