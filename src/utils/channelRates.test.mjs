import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RATES, billNoteFor, ratesProblem } from "./channelRates.ts";

const money = (n) => `₹${n}`;
const quote = { pricingModel: "CHANNEL", rate: 3, rates: DEFAULT_RATES, invitees: 2, total: 7.08, gstPercent: 18, payable: true, alreadyPaid: 0 };

test("both together must cost more than either channel", () => {
  assert.equal(ratesProblem(DEFAULT_RATES), null);
  assert.match(ratesProblem({ ...DEFAULT_RATES, all: 4 }), /more than/);
  assert.match(ratesProblem({ ...DEFAULT_RATES, card: 21 }), /0 to 20/);
});

test("each channel's window states its own price, email included", () => {
  assert.match(billNoteFor(quote, "EMAIL", false, money), /^Email: ₹3 per guest \+ 18% GST\. Next you will pay ₹7\.08 .* for 2 guests/);
  assert.match(billNoteFor(quote, "WHATSAPP", false, money), /^WhatsApp: ₹4 per guest/);
  assert.match(billNoteFor(quote, "BOTH", true, money), /^Email \+ WhatsApp: ₹5 per guest.*charged to the organizer/);
  assert.match(billNoteFor({ ...quote, payable: false }, "EMAIL", false, money), /nothing more to pay/);
});

test("an event under the earlier rules says nothing about money for email", () => {
  assert.equal(billNoteFor({ ...quote, pricingModel: "SINGLE", payable: false }, "EMAIL", false, money), null);
});

test("while WhatsApp cannot go out, asking for both is priced as the email that does go", () => {
  assert.match(billNoteFor({ ...quote, whatsappUnavailable: true }, "BOTH", false, money), /^Email: ₹3 per guest.*only the email is charged/);
});
