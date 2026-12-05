import test from "node:test";
import assert from "node:assert/strict";
import { createFlower, petalPaths, stepFlower } from "./lumiMotion.ts";

const run = (f, seconds, working, fps = 60) => { for (let i = 0; i < seconds * fps; i++) stepFlower(f, 1 / fps, working); return f; };

test("the springs stay calm over a long run, at rest and at work", () => {
  for (const working of [false, true]) {
    const f = createFlower();
    for (let s = 0; s < 120; s++) {
      run(f, 1, working, 30);
      for (const p of f.petals) {
        assert.ok(Math.abs(p.sway.x) < 45, `sway ${p.sway.x}`);
        assert.ok(p.stretch.x > 0.6 && p.stretch.x < 1.4, `stretch ${p.stretch.x}`);
        assert.ok(Math.abs(p.bend.x) < 20, `bend ${p.bend.x}`);
      }
    }
  }
});

test("working spins faster than resting, and 30 and 60 frames a second move alike", () => {
  assert.ok(run(createFlower(), 2, true).spin > run(createFlower(), 2, false).spin * 3);
  assert.ok(Math.abs(run(createFlower(), 2, false, 60).angle - run(createFlower(), 2, false, 30).angle) < 1);
});

test("a hidden tab does not make the flower jump", () => {
  const f = stepFlower(createFlower(), 600, true);
  assert.ok(f.t <= 0.1 + 1e-9);
});

test("a petal starts at the middle and ends in one point at its tip", () => {
  const { body } = petalPaths(40, 16, 5);
  assert.ok(body.startsWith("M50 50 C") && body.endsWith("50 50 Z"));
  assert.equal(body.split("55 10").length - 1, 1);
  assert.doesNotMatch(body, /NaN/);
});
