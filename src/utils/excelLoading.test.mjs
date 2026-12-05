import test from "node:test";
import assert from "node:assert/strict";
import { excelLoading, onExcelLoadingChange, whileLoadingExcel } from "./excelLoading.ts";

test("the file counts as loading exactly as long as the work runs", async () => {
  let release;
  const work = whileLoadingExcel("a.xlsx", () => new Promise((resolve) => { release = resolve; }));
  assert.equal(excelLoading().name, "a.xlsx");
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.ok(excelLoading());
  release("done");
  assert.equal(await work, "done");
  assert.equal(excelLoading(), null);
});

test("it ends when the work fails, and waits for the last of two", async () => {
  let told = 0;
  const stop = onExcelLoadingChange(() => { told += 1; });
  await assert.rejects(whileLoadingExcel("bad.xlsx", async () => { throw new Error("no"); }));
  assert.equal(excelLoading(), null);
  const short = whileLoadingExcel("one.xlsx", async () => 1);
  const long = whileLoadingExcel("two.xlsx", () => new Promise((resolve) => setTimeout(resolve, 80)));
  await short;
  assert.equal(excelLoading().name, "one.xlsx");
  await long;
  assert.equal(excelLoading(), null);
  assert.equal(told, 6);
  stop();
});
