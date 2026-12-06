import test from "node:test";
import assert from "node:assert/strict";
import { matchSlots, smoothAlpha, sortClockwise } from "../tracking.js";

test("sortClockwise produces a non-self-intersecting winding around centroid", () => {
  const shuffled = [
    { x: 300, y: 300 },
    { x: 100, y: 100 },
    { x: 100, y: 300 },
    { x: 300, y: 100 },
  ];
  const sorted = sortClockwise(shuffled);
  const angles = sorted.map((p) => Math.atan2(p.y - 200, p.x - 200));
  for (let i = 1; i < angles.length; i++) {
    assert.ok(angles[i] >= angles[i - 1]);
  }
});

test("matchSlots finds globally optimal assignment without bowtie swaps", () => {
  const slots = [
    { x: 100, y: 100 },
    { x: 300, y: 100 },
    { x: 300, y: 300 },
    { x: 100, y: 300 },
  ];
  // Shifted points in scrambled order
  const points = [
    { x: 105, y: 302 },
    { x: 308, y: 98 },
    { x: 102, y: 106 },
    { x: 295, y: 304 },
  ];
  const matched = matchSlots(slots, points);
  assert.deepEqual(matched, [
    { x: 102, y: 106 },
    { x: 308, y: 98 },
    { x: 295, y: 304 },
    { x: 105, y: 302 },
  ]);
});

test("matchSlots initializes empty slots in clockwise order", () => {
  const slots = [null, null, null, null];
  const points = [
    { x: 400, y: 400 },
    { x: 200, y: 200 },
    { x: 200, y: 400 },
    { x: 400, y: 200 },
  ];
  const matched = matchSlots(slots, points);
  assert.equal(matched.length, 4);
  assert.deepEqual(matched, sortClockwise(points));
});

test("smoothAlpha stays bounded and scales monotonically with dt", () => {
  const a16 = smoothAlpha(0.04, 16.7);
  const a33 = smoothAlpha(0.04, 33.3);
  assert.ok(a16 > 0 && a16 < 1);
  assert.ok(a33 > a16);
});
