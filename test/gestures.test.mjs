import test from "node:test";
import assert from "node:assert/strict";
import { createGestures } from "../gestures.js";

const WIDTH = 1000;

function makeHand({ x = 500, y = 300, ratio = 0.8, fist = false } = {}) {
  const palm = 100;
  const pts = Array.from({ length: 21 }, () => ({ x, y }));
  pts[0] = { x: x - palm / 2, y };
  pts[9] = { x: x + palm / 2, y };
  pts[4] = { x: x - 10, y };
  pts[8] = { x: x - 10 + ratio * palm, y };
  const pairs = [
    [8, 5],
    [12, 9],
    [16, 13],
    [20, 17],
  ];
  pairs.forEach(([tip, mcp], i) => {
    const mx = x + palm / 2;
    const my = y + (i + 1) * 8;
    pts[mcp] = { x: mx, y: my };
    pts[tip] = fist ? { x, y: y + 6 } : { x: mx + palm * 0.5, y: my };
  });
  pts[8] = fist ? { x, y: y + 6 } : { x: x - 10 + ratio * palm, y };
  return pts;
}

const hand = (key, opts) => ({ key, points: makeHand(opts) });

test("quick pinch on the left cycles backward once on release", () => {
  const g = createGestures();
  const events = [];
  events.push(...g.update([hand("L", { x: 300 })], 0, { width: WIDTH }));
  events.push(...g.update([hand("L", { x: 300, ratio: 0.3 })], 100, { width: WIDTH }));
  assert.equal(events.length, 0);
  assert.equal(g.getActivePinches().length, 1);

  events.push(...g.update([hand("L", { x: 300 })], 250, { width: WIDTH }));
  assert.equal(events.filter((e) => e.type === "cycle").length, 1);
  assert.equal(events[0].dir, -1);
  assert.equal(g.getActivePinches().length, 0);
});

test("quick pinch on the right cycles forward once on release", () => {
  const g = createGestures();
  const events = [];
  events.push(...g.update([hand("R", { x: 700 })], 0, { width: WIDTH }));
  events.push(...g.update([hand("R", { x: 700, ratio: 0.3 })], 100, { width: WIDTH }));
  events.push(...g.update([hand("R", { x: 700 })], 250, { width: WIDTH }));
  const cycles = events.filter((e) => e.type === "cycle");
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].dir, 1);
});

test("long pinch remembers initial side and cycles once on release", () => {
  const g = createGestures();
  const events = [];
  g.update([hand("L", { x: 300, ratio: 0.3 })], 1000, { width: WIDTH });
  for (const [t, x] of [
    [1200, 520],
    [1500, 550],
    [1700, 610],
  ]) {
    events.push(...g.update([hand("L", { x, ratio: 0.3 })], t, { width: WIDTH }));
  }
  assert.equal(events.length, 0);
  events.push(...g.update([hand("L", { x: 610 })], 1800, { width: WIDTH }));
  assert.equal(events.length, 1);
  assert.equal(events[0].dir, -1);
});

test("closed fist suppresses pinch trigger", () => {
  const g = createGestures();
  const ev1 = g.update([hand("L", { fist: true })], 0, { width: WIDTH });
  const ev2 = g.update([hand("L", {})], 100, { width: WIDTH });
  assert.equal([...ev1, ...ev2].filter((e) => e.type === "cycle").length, 0);
});

test("pinch hysteresis ignores middle band until pinchOff is crossed", () => {
  const g = createGestures();
  const ev = [];
  ev.push(...g.update([hand("L", { ratio: 0.45 })], 0, { width: WIDTH }));
  ev.push(...g.update([hand("L", { ratio: 0.3 })], 100, { width: WIDTH }));
  ev.push(...g.update([hand("L", { ratio: 0.45 })], 150, { width: WIDTH }));
  assert.equal(ev.length, 0);
  ev.push(...g.update([hand("L", { ratio: 0.6 })], 300, { width: WIDTH }));
  assert.equal(ev.length, 1);
});

test("world landmarks with z-depth evaluate pinch accurately", () => {
  const g = createGestures();
  const worldOpen = makeHand({ x: 0, y: 0, ratio: 0.8 }).map((p) => ({ ...p, z: 0 }));
  const worldPinch = makeHand({ x: 0, y: 0, ratio: 0.25 }).map((p) => ({ ...p, z: 0 }));
  const ptsRight = makeHand({ x: 800, y: 300 });
  g.update([{ key: "R", points: ptsRight, world: worldOpen }], 0, { width: WIDTH });
  g.update([{ key: "R", points: ptsRight, world: worldPinch }], 80, { width: WIDTH });
  const ev = g.update([{ key: "R", points: ptsRight, world: worldOpen }], 160, { width: WIDTH });
  assert.equal(ev.length, 1);
  assert.equal(ev[0].dir, 1);
});
