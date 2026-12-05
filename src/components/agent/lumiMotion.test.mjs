import test from "node:test";
import assert from "node:assert/strict";
import { BLOW, createLeaf, curveLength, FOOT, GUST, LAYERS, leafShape, MOTES, moteAt, STALK, stepLeaf, streakAt, STREAKS, windAt } from "./lumiMotion.ts";

const run = (f, seconds, working, fps = 60) => { for (let i = 0; i < seconds * fps; i++) stepLeaf(f, 1 / fps, working); return f; };
const points = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
const STILL = [0, 0, 0, 0, 0];

test("the springs stay calm over a long run, at rest and at work", () => {
  for (const working of [false, true]) {
    const f = createLeaf();
    for (let s = 0; s < 120; s++) {
      run(f, 1, working, 30);
      assert.ok(Math.abs(f.rock.x) < 35, `rock ${f.rock.x}`);
      for (const lobe of f.lobes) assert.ok(Math.abs(lobe.x) < 30, `lobe ${lobe.x}`);
    }
  }
});

test("30 and 60 frames a second move alike, and a hidden tab does not make the leaf jump", () => {
  assert.ok(Math.abs(run(createLeaf(), 2, false, 60).rock.x - run(createLeaf(), 2, false, 30).rock.x) < 1);
  assert.ok(stepLeaf(createLeaf(), 600, true).t <= 0.1 + 1e-9);
});

test("it is one leaf on one stalk, drawn within the mark, with its points flexing and its base holding", () => {
  const { body, veins } = leafShape(STILL);
  assert.equal(body.split("M").length, 2);
  assert.ok(body.endsWith("Z"));
  assert.ok(STALK.endsWith(`${FOOT.x} ${FOOT.y}`));
  for (const [x, y] of points(body)) assert.ok(x > -4 && x < 104 && y > -4 && y < 104, `${x} ${y}`);
  const bent = leafShape([8, 8, 8, 8, 8]);
  assert.deepEqual(points(bent.body)[0], points(body)[0]);
  assert.notEqual(bent.body, body);
  assert.notEqual(bent.veins, veins);
  assert.doesNotMatch(body + veins + bent.body, /NaN/);
});

test("a gust passes every 5 seconds, rising quickly and dying away slowly, with calm between", () => {
  assert.equal(GUST, 5);
  assert.equal(windAt(0).strength, 0);
  assert.ok(windAt(0.8 + BLOW * 0.3).strength > 0.8);
  assert.ok(windAt(0.8 + BLOW * 0.15).strength > windAt(0.8 + BLOW * 0.85).strength);
  assert.equal(windAt(0.8 + BLOW + 0.2).strength, 0);
  assert.ok(windAt(0.8 + GUST + BLOW * 0.3).strength > 0.8);
});

test("a gust leans the leaf downwind and lets it come back", () => {
  const blown = run(createLeaf(), 1.9, false);
  assert.ok(blown.rock.x > 9, `rock ${blown.rock.x}`);
  assert.ok(blown.drift.x > 1.5);
  assert.ok(Math.abs(run(createLeaf(), 5.5, false).rock.x) < 7);
});

test("wind lines and dust show only while it blows and travel left to right", () => {
  for (let i = 0; i < STREAKS.length; i++) {
    assert.equal(streakAt(1, i).opacity, 0);
    assert.ok(curveLength(STREAKS[i]) > 80 && curveLength(STREAKS[i]) < 200);
  }
  for (let i = 0; i < MOTES; i++) {
    assert.equal(moteAt(1, i).opacity, 0);
    assert.equal(moteAt(0, i).opacity, 0);
    assert.ok(moteAt(0.7, i).x > moteAt(0.35, i).x);
  }
  assert.ok(streakAt(0.6, 1).head > streakAt(0.4, 1).head);
  assert.ok(LAYERS[0][0] > LAYERS[2][0] && LAYERS[0][1] < LAYERS[2][1]);
});

test("a wind line is measured along its curve", () => {
  assert.ok(Math.abs(curveLength("M0 0 C10 0 20 0 30 0") - 30) < 0.01);
});
