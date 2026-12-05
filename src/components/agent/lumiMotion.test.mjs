import test from "node:test";
import assert from "node:assert/strict";
import { BLOW, createFlower, LAYERS, GUST, leafPaths, MOTES, moteAt, stepFlower, streakAt, STREAKS, windAt } from "./lumiMotion.ts";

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

test("a leaf stands on its stalk from the middle, with one tip, even on both sides when it is not bent", () => {
  const { body, veins } = leafPaths(40, 16, 0);
  assert.ok(veins.startsWith("M50 50 L"));
  assert.equal(body.split("50 10").length - 1, 1);
  const xs = [...body.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.equal(Math.round((Math.min(...xs) + Math.max(...xs)) * 100) / 100, 100);
  assert.doesNotMatch(body + veins, /NaN/);
  assert.notEqual(leafPaths(40, 16, 6).body, body);
});

test("a gust passes every 5 seconds, rising quickly and dying away slowly, with calm between", () => {
  assert.equal(GUST, 5);
  assert.equal(windAt(0).strength, 0);
  assert.ok(windAt(0.8 + BLOW * 0.3).strength > 0.8);
  assert.ok(windAt(0.8 + BLOW * 0.15).strength > windAt(0.8 + BLOW * 0.85).strength);
  assert.equal(windAt(0.8 + BLOW + 0.2).strength, 0);
  assert.ok(windAt(0.8 + GUST + BLOW * 0.3).strength > 0.8);
});

test("a gust carries the whorl downwind, swings the top and bottom leaves round that way, and lets them come back", () => {
  const calm = run(createFlower(), 0.7, false);
  const blown = run(createFlower(), 1.9, false);
  assert.ok(blown.drift.x > 2 && Math.abs(calm.drift.x) < 0.1);
  assert.ok(blown.petals[0].sway.x > 7, `top leaf ${blown.petals[0].sway.x}`);
  assert.ok(Math.abs(run(createFlower(), 5.5, false).drift.x) < 0.6);
});

test("wind lines and dust show only while it blows and travel left to right", () => {
  for (let i = 0; i < STREAKS.length; i++) assert.equal(streakAt(1, i).opacity, 0);
  for (let i = 0; i < MOTES; i++) {
    assert.equal(moteAt(1, i).opacity, 0);
    assert.equal(moteAt(0, i).opacity, 0);
    assert.ok(moteAt(0.7, i).x > moteAt(0.35, i).x);
  }
  assert.ok(streakAt(0.5, 1).opacity > 0.3);
  assert.ok(streakAt(0.6, 1).head > streakAt(0.4, 1).head);
  assert.ok(LAYERS[0][0] > LAYERS[2][0] && LAYERS[0][1] < LAYERS[2][1]);
});
