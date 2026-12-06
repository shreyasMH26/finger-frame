const PERMUTATIONS_4 = [
  [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1],
  [0, 3, 1, 2], [0, 3, 2, 1], [1, 0, 2, 3], [1, 0, 3, 2],
  [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0],
  [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0],
  [2, 3, 0, 1], [2, 3, 1, 0], [3, 0, 1, 2], [3, 0, 2, 1],
  [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0],
];

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/**
 * Orders polygon vertices clockwise around their centroid so the quad never self-intersects.
 * @param {Array<{x: number, y: number}>} points
 */
export function sortClockwise(points) {
  if (points.length < 2) return points.map((p) => ({ x: p.x, y: p.y }));
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= points.length;
  cy /= points.length;
  return [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );
}

/**
 * Matches 4 detected fingertip points to the existing 4 corner slots minimizing total squared travel.
 * @param {Array<{x: number, y: number} | null>} slots
 * @param {Array<{x: number, y: number}>} points
 */
export function matchSlots(slots, points) {
  if (slots.every(Boolean) && points.length === 4) {
    let bestPerm = PERMUTATIONS_4[0];
    let bestCost = Infinity;
    for (const perm of PERMUTATIONS_4) {
      const cost =
        dist2(slots[0], points[perm[0]]) +
        dist2(slots[1], points[perm[1]]) +
        dist2(slots[2], points[perm[2]]) +
        dist2(slots[3], points[perm[3]]);
      if (cost < bestCost) {
        bestCost = cost;
        bestPerm = perm;
      }
    }
    return bestPerm.map((idx) => points[idx]);
  }

  const out = new Array(slots.length);
  const used = new Set();

  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s) continue;
    let best = -1;
    let bestDist = Infinity;
    for (let j = 0; j < points.length; j++) {
      if (used.has(j)) continue;
      const d = dist2(s, points[j]);
      if (d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    if (best >= 0) {
      used.add(best);
      out[i] = points[best];
    }
  }

  const remaining = points.filter((_, j) => !used.has(j));
  if (remaining.length) {
    const sorted = sortClockwise(remaining);
    let k = 0;
    for (let i = 0; i < slots.length && k < sorted.length; i++) {
      if (!out[i]) out[i] = sorted[k++];
    }
  }

  return out;
}

/**
 * Computes frame-rate-independent exponential smoothing factor.
 * @param {number} smoothing Per-millisecond responsiveness in (0, 1)
 * @param {number} dtMs Frame delta in ms
 */
export function smoothAlpha(smoothing, dtMs) {
  const s = Math.min(0.999, Math.max(0.001, Number(smoothing) || 0.04));
  const dt = Math.max(0, Number(dtMs) || 0);
  return 1 - Math.pow(1 - s, dt);
}
