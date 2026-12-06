import test from "node:test";
import assert from "node:assert/strict";
import { computeCropRect } from "../snap.js";

test("computeCropRect preserves full source when aspect is null", () => {
  assert.deepEqual(computeCropRect(1280, 720, null), {
    sx: 0,
    sy: 0,
    sw: 1280,
    sh: 720,
  });
});

test("computeCropRect center-crops 16:9 to 1:1 square", () => {
  assert.deepEqual(computeCropRect(1280, 720, 1), {
    sx: 280,
    sy: 0,
    sw: 720,
    sh: 720,
  });
});

test("computeCropRect crops 16:9 to 9:16 story and clamps focus", () => {
  const centered = computeCropRect(1280, 720, 9 / 16);
  assert.equal(centered.sw, 405);
  assert.equal(centered.sh, 720);
  assert.equal(centered.sx, 438);

  const clampedLeft = computeCropRect(1280, 720, 9 / 16, { x: 0, y: 0.5 });
  assert.equal(clampedLeft.sx, 0);

  const clampedRight = computeCropRect(1280, 720, 9 / 16, { x: 1, y: 0.5 });
  assert.equal(clampedRight.sx, 1280 - 405);
});
