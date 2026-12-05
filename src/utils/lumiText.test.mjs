import test from "node:test";
import assert from "node:assert/strict";
import { parseReply, wordsAfter, wordsSpoken } from "./lumiText.ts";

const all = (parsed) => parsed.blocks.flatMap((b) => b.lines.flat());
const styled = (parsed, key) => all(parsed).filter((w) => w[key]).map((w) => w.text.trim()).join(" ");

test("marks are removed and their words styled, numbered in reading order", () => {
  const parsed = parseReply("Progress: **40% complete** and *two* to go, see `title`.");
  assert.equal(all(parsed).map((w) => w.text).join(""), "Progress: 40% complete and two to go, see title.");
  assert.equal(styled(parsed, "bold"), "40% complete");
  assert.equal(styled(parsed, "italic"), "two");
  assert.equal(styled(parsed, "code"), "title");
  assert.deepEqual(all(parsed).map((w) => w.at), all(parsed).map((_, i) => i));
});

test("listed details, quoted names, dates, times and amounts are picked out", () => {
  const plan = parseReply("Here is your plan\n- Event name: Soil Day\n- Venue: Pune");
  assert.deepEqual(plan.blocks.map((b) => b.type), ["p", "ul"]);
  assert.equal(styled(plan, "bold"), "Event name: Venue:");
  assert.equal(styled(plan, "italic"), "Soil Day Pune");
  const said = parseReply("“Soil Day” starts on 2 March 2031 at 10:00 am and costs ₹1,200.");
  assert.equal(styled(said, "bold"), "“Soil Day”");
  assert.equal(styled(said, "italic"), "2 March 2031 10:00 am ₹1,200");
  // an ordinary sentence with a colon is left alone
  assert.equal(styled(parseReply("Note: nothing is created yet."), "bold"), "");
});

test("writing goes at a steady pace and a long reply does not drag", () => {
  assert.equal(wordsAfter(0, 100), 1);
  assert.equal(wordsAfter(1000, 100), 29);
  assert.equal(wordsAfter(60_000, 100), 100);
  assert.equal(wordsAfter(8000, 800), 800);
});

test("with a voice the words keep pace with the audio", () => {
  const parsed = parseReply("one two three four");
  assert.equal(wordsSpoken(parsed, 0, 4), 1);
  assert.equal(wordsSpoken(parsed, 2, 4), 3);
  assert.equal(wordsSpoken(parsed, 4, 4), 4);
  assert.equal(wordsSpoken(parsed, 0.3, Infinity), 2);
});
