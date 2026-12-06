export const GESTURE_DEFAULTS = {
  pinchOn: 0.4,
  pinchOff: 0.55,
  fistCurlRatio: 1.1,
};

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const CURL_PAIRS = [
  [8, 5],
  [12, 9],
  [16, 13],
  [20, 17],
];

function dist(a, b) {
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(a.x - b.x, a.y - b.y, dz);
}

/**
 * Creates a stateful hand gesture recognizer for air-pinch cycling and fist suppression.
 * @param {Partial<typeof GESTURE_DEFAULTS>} [config]
 */
export function createGestures(config = {}) {
  const cfg = { ...GESTURE_DEFAULTS, ...config };
  const hands = new Map();

  function handState(key) {
    let st = hands.get(key);
    if (!st) {
      st = {
        pinched: false,
        pinchStart: 0,
        pinchX: 0,
        pinchDrawX: 0,
        pinchY: 0,
        fist: false,
      };
      hands.set(key, st);
    }
    return st;
  }

  /**
   * Processes current frame hand landmarks and emits discrete gesture events.
   * @param {Array<{ key: string, points: Array<{x:number,y:number,z?:number}>, world?: Array<{x:number,y:number,z?:number}> }>} inputs
   * @param {number} now Timestamp in ms
   * @param {{ width?: number }} [options]
   */
  function update(inputs, now, options = {}) {
    const width = options.width || 1000;
    const events = [];
    const seen = new Set();

    for (const input of inputs) {
      const pts = input.points;
      if (!pts || pts.length < 21) continue;
      const st = handState(input.key);
      seen.add(input.key);

      const curled = CURL_PAIRS.reduce(
        (n, [tip, mcp]) =>
          n +
          (dist(pts[tip], pts[WRIST]) <
          dist(pts[mcp], pts[WRIST]) * cfg.fistCurlRatio
            ? 1
            : 0),
        0
      );
      if (!st.fist && curled >= 3) st.fist = true;
      else if (st.fist && curled <= 1) st.fist = false;

      if (st.fist) {
        st.pinched = false;
        continue;
      }

      const src = input.world || pts;
      const palm = dist(src[WRIST], src[MIDDLE_MCP]) || 1e-6;
      const ratio = dist(src[THUMB_TIP], src[INDEX_TIP]) / palm;
      const palmX = (pts[WRIST].x + pts[MIDDLE_MCP].x) / 2;
      const pinchPosX = (pts[THUMB_TIP].x + pts[INDEX_TIP].x) / 2;
      const pinchPosY = (pts[THUMB_TIP].y + pts[INDEX_TIP].y) / 2;

      if (!st.pinched && ratio < cfg.pinchOn) {
        st.pinched = true;
        st.pinchStart = now;
        st.pinchX = palmX;
        st.pinchDrawX = pinchPosX;
        st.pinchY = pinchPosY;
      } else if (st.pinched && ratio > cfg.pinchOff) {
        st.pinched = false;
        const dir = st.pinchX < width / 2 ? -1 : 1;
        if (!events.some((e) => e.type === "cycle")) {
          events.push({ type: "cycle", dir, x: pinchPosX, y: pinchPosY });
        }
      } else if (st.pinched) {
        st.pinchDrawX = pinchPosX;
        st.pinchY = pinchPosY;
      }
    }

    for (const [key, st] of hands) {
      if (seen.has(key)) continue;
      st.pinched = false;
      st.fist = false;
    }

    return events;
  }

  function configure(next = {}) {
    Object.assign(cfg, next);
  }

  function getActivePinches() {
    const active = [];
    for (const [key, st] of hands) {
      if (st.pinched) active.push({ key, x: st.pinchDrawX, y: st.pinchY });
    }
    return active;
  }

  return { update, configure, getActivePinches };
}
