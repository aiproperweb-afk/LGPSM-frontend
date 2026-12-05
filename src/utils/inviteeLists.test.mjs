// Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { canManageInviteeLists, howAdded, stateExplanation, answerLine, previewDiscrepancy, alreadyUploadedAndSent, listDisplayName } from "./inviteeLists.ts";

test("only organizers and admins manage invitee lists; System Users and anyone else do not", () => {
  assert.equal(canManageInviteeLists("ORGANIZER"), true);
  assert.equal(canManageInviteeLists("ADMIN"), true);
  assert.equal(canManageInviteeLists("SYSTEM_USER"), false);
  assert.equal(canManageInviteeLists(undefined), false);
});

test("how a list was added", () => {
  assert.equal(howAdded({ source: "EXCEL", mode: "REPLACE" }), "Replaced list");
  assert.equal(howAdded({ source: "EXCEL", mode: "APPEND" }), "Added to list");
  assert.match(howAdded({ source: "MANUAL", mode: "APPEND" }), /by hand/);
});

test("a locked list says what locked it and when it can be deleted", () => {
  const t = stateExplanation({ locked: true, lockReasons: { sentGuests: 2, answeredRsvp: 1, checkedIn: 0 }, failed: 0, unknown: 0, replaceableGuests: 0 });
  assert.match(t, /^Locked: 2 invitations sent, 1 RSVP answered\./);
  assert.match(t, /deleted after the event is over/);
});

test("an open list with failed or unresolved sends keeps them and says so", () => {
  const t = stateExplanation({ locked: false, lockReasons: null, failed: 1, unknown: 2, replaceableGuests: 3 });
  assert.match(t, /^Open:/);
  assert.match(t, /1 guest has a failed send \(kept, can be retried\)/);
  assert.match(t, /2 guests have unresolved deliveries/);
  assert.match(t, /remove 3 guests who were never invited/);
});

const PREVIEW = { totalRows: 6, validNew: 2, duplicateRows: 1, matchedExistingGuests: 1, existingActive: 8, lockedGuestsKept: 2, failedKept: 1, unknownKept: 1, wouldSetAside: 4, rejectedRows: 3, errors: [] };

test("a result that matches the preview raises no warning; one that differs is explained", () => {
  assert.equal(previewDiscrepancy(PREVIEW, { imported: 2, archived: 4 }), null);
  assert.equal(previewDiscrepancy(null, { imported: 1, archived: 0 }), null);
  const d = previewDiscrepancy(PREVIEW, { imported: 1, archived: 3 });
  assert.match(d, /changed while you were deciding/);
  assert.match(d, /1 guest added \(previewed 2\)/);
  assert.match(d, /3 guests removed \(previewed 4\)/);
});

test("the same list uploaded again after it was sent is recognised; unsent or partly new files are not", () => {
  assert.equal(alreadyUploadedAndSent({ validNew: 0, matchedExistingGuests: 5, alreadyInvited: 5 }), true);
  assert.equal(alreadyUploadedAndSent({ validNew: 0, matchedExistingGuests: 5, alreadyInvited: 3 }), false);
  assert.equal(alreadyUploadedAndSent({ validNew: 2, matchedExistingGuests: 5, alreadyInvited: 5 }), false);
  assert.equal(alreadyUploadedAndSent({ validNew: 0, matchedExistingGuests: 0, alreadyInvited: 0 }), false);
  assert.equal(alreadyUploadedAndSent(null), false);
});

test("a list is shown by its file name without the spreadsheet extension", () => {
  assert.equal(listDisplayName("Guests May.xlsx"), "Guests May");
  assert.equal(listDisplayName("a.b.XLS"), "a.b");
  assert.equal(listDisplayName("Earlier invitees"), "Earlier invitees");
});

test("each answer says in one line what it would do", () => {
  assert.equal(answerLine({ ...PREVIEW, rejectedRows: 1, removedFromSession: 2 }, "REPLACE"), "2 new · 1 already on the event · 6 removed · 1 row skipped");
  assert.equal(answerLine({ ...PREVIEW, rejectedRows: 0, wouldSetAside: 0 }, "REPLACE"), "2 new · 1 already on the event · no one removed");
  assert.equal(answerLine({ ...PREVIEW, rejectedRows: 0 }, "APPEND"), "2 new · 1 already on the event · no one removed");
});
