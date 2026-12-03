import test from "node:test";
import assert from "node:assert/strict";
import { groupByOrganizer, showPickedEvent, matchesSearch } from "./earnings.ts";

const event = (id, organizer, invites, rate) => ({ id: `evt_${id}`, eventName: `Event ${id}`, organizer, dateOfPayment: "—", invites, rate, amount: invites * (rate ?? 0) });
const [club, admin] = groupByOrganizer([event("a", "Club", 1, 20), event("b", "Club", 3, 10), event("c", "Admin", 0, 15.5)]);

test("an organizer's row holds the totals and each event", () => {
  assert.deepEqual([club.invites, club.amount, club.mixedRates, club.events.map((e) => e.id)], [4, 50, true, ["evt_a", "evt_b"]]);
  assert.deepEqual([admin.invites, admin.events.length], [0, 1]);
});

test("picking an event shows that event's figures under the same row", () => {
  const shown = showPickedEvent(club, "evt_b");
  assert.deepEqual([shown.id, shown.eventName, shown.invites, shown.rate, shown.mixedRates, shown.amount], ["org_Club", "Event b", 3, 10, false, 30]);
  assert.equal(club.amount, 50);
});

test("no pick, or a pick that is no longer listed, shows the totals", () => {
  assert.equal(showPickedEvent(club, undefined), club);
  assert.equal(showPickedEvent(club, "evt_gone"), club);
});

test("search finds the row by any of its events, whichever is shown", () => {
  assert.equal(matchesSearch(showPickedEvent(club, "evt_b"), "event a"), true);
  assert.equal(matchesSearch(club, "club"), true);
  assert.equal(matchesSearch(club, "event c"), false);
});
