import test from "node:test";
import assert from "node:assert/strict";
import { isDecision, readyToSend, answersFor, panelFor, finished, threadKey, eventPath, bubbleText, cleanHistoryAssistantText, executingSubtextsFor, attachmentKind, creatingEvent, heldCardNext, eventChoices, chosenWith } from "./agentChat.ts";

const q = (id, required = true, type = "text") => ({ id, header: id, text: id, type, options: [], allow_custom: true, required });
const reply = (status, extra = {}) => ({ thread_id: "t", status, reply: "", missing_fields: [], questions: [], collected: {}, restricted: [], ...extra });

test("only the approval, the change and the try-again questions are one-click decisions", () => {
  assert.deepEqual(["approval", "edit_request", "execution", "title", "date"].map((id) => isDecision(q(id))), [true, true, true, false, false]);
});

test("a round is sent when every required answer is given, blanks do not count", () => {
  const round = [q("title"), q("description", false)];
  assert.equal(readyToSend(round, {}), false);
  assert.equal(readyToSend(round, { title: "  " }), false);
  assert.equal(readyToSend(round, { title: "Soil Day" }), true);
  assert.equal(readyToSend([], { title: "x" }), false);
});

test("only this round's non-empty answers are sent, trimmed", () => {
  assert.deepEqual(answersFor([q("title"), q("location")], { title: " Soil Day ", location: "", stale: "x" }), { title: "Soil Day" });
});

test("each reply fills one part of the screen", () => {
  assert.equal(panelFor(null), "idle");
  assert.equal(panelFor(reply("needs_input", { questions: [q("title")] })), "questions");
  assert.equal(panelFor(reply("awaiting_approval")), "decision");
  assert.equal(panelFor(reply("execution_paused")), "paused");
  assert.equal(panelFor(reply("completed")), "done");
  assert.equal(panelFor(reply("execution_stopped")), "done");
  assert.equal(panelFor(reply("not_permitted")), "refused");
  assert.equal(panelFor(reply("needs_input", { questions: [q("title")], restricted: ["payments"] })), "questions");
  assert.equal(panelFor(reply("general_query_handled", { restricted: ["payments"] })), "refused");
});

test("a finished conversation is not reopened, an unfinished one is", () => {
  assert.equal(finished(reply("completed")), true);
  assert.equal(finished(reply("rejected")), true);
  assert.equal(finished(reply("needs_input")), false);
  assert.equal(finished(reply("execution_paused")), false);
  assert.equal(threadKey("u1"), "lgpsm:agent-thread:u1");
  assert.equal(eventPath("abc"), "/events/abc");
});

test("the bubble stops where the questions, which are drawn as controls, begin", () => {
  const ask = reply("needs_input", { questions: [q("title")], reply: "So far I have: Event name: X\n\nPlease answer:\n1. What is it called?\n   Options: a | b" });
  assert.equal(bubbleText(ask), "To continue, please share **title** below.");
  const guestAsk = reply("needs_input", { questions: [q("task_guest_name")], reply: "Please answer:\n1. Guest name?" });
  assert.match(bubbleText(guestAsk), /attach an Excel sheet/i);
  assert.equal(cleanHistoryAssistantText("Happy to help!\n\nSo far I have:\n- Title: X\n\n1. Date?"), "Happy to help!");
  assert.equal(executingSubtextsFor("approve").length, 3);
  const refused = reply("needs_input", { questions: [q("title")], reply: "I am not permitted to make payments.\n\nTo continue with your event:\nSo far I have: Event name: X\n\nPlease answer:\n1. What?" });
  assert.match(bubbleText(refused), /^I am not permitted to make payments\./);
  assert.doesNotMatch(bubbleText(refused), /Please answer|So far/);
  const decide = reply("awaiting_approval", { questions: [{ ...q("approval"), text: "Do you approve version 1 of this plan?" }], reply: "Here is your plan\n- Event name: X\n\nDo you approve version 1 of this plan?\n   Options: Approve | Edit | Reject" });
  assert.equal(bubbleText(decide), "Here is your plan\n- Event name: X");
  assert.equal(bubbleText(reply("completed", { reply: "Your event is created." })), "Your event is created.");
});

test("an attached file is a guest list, a card picture, or neither", () => {
  assert.equal(attachmentKind({ name: "guests.XLSX", type: "" }), "guests");
  assert.equal(attachmentKind({ name: "card.png", type: "image/png" }), "image");
  assert.equal(attachmentKind({ name: "card.pdf", type: "application/pdf" }), null);
});

test("a card held for a new event waits until the event exists", () => {
  assert.equal(creatingEvent({ status: "needs_input", intent: "CREATE_EVENT" }), true);
  assert.equal(creatingEvent({ status: "needs_input", intent: "UPDATE_EVENT" }), false);
  assert.equal(heldCardNext({ status: "needs_input" }), "keep");
  assert.equal(heldCardNext({ status: "completed", event_id: "e1" }), "apply");
  assert.equal(heldCardNext({ status: "execution_stopped", event_id: null }), "drop");
  assert.equal(heldCardNext({ status: "rejected" }), "drop");
});

test("the events offered for a file come from the server's plain list, without cancelled or finished ones", () => {
  const list = [
    { _id: "a", title: "Soil Summit", status: "PUBLISHED", schedule: { start: "2031-03-02T04:30:00.000Z" } },
    { id: "b", title: "Draft", status: "DRAFT" },
    { _id: "c", title: "Gone", status: "CANCELLED" },
    { _id: "d", title: "Over", status: "completed" },
  ];
  const choices = eventChoices(list);
  assert.deepEqual(choices.map((e) => e.value), ["a", "b"]);
  assert.match(choices[0].label, /^Soil Summit · .*2031$/);
  assert.equal(choices[1].label, "Draft");
  assert.deepEqual(eventChoices(undefined), []);
});

test("a typed stop takes no clicked answers with it", () => {
  for (const said of ["stop", "Cancel.", "never mind", "please stop", "forget it"]) assert.deepEqual(chosenWith([{ id: "rsvp" }], { rsvp: "yes" }, said), {}, said);
});
