export const EFFECTS = [
  { id: "vaporwave", name: "Vaporwave", draw: drawVaporwave },
  { id: "xray", name: "X-Ray", draw: drawXRay },
  { id: "pixel", name: "Pixel", draw: drawPixel },
  { id: "thermal", name: "Thermal", draw: drawThermal },
  { id: "glitch", name: "Glitch", draw: drawGlitch },
  { id: "halftone", name: "Halftone", draw: drawHalftone },
  { id: "sketch", name: "Sketch", draw: drawSketch },
  { id: "neon", name: "Neon", draw: drawNeon },
  { id: "kaleidoscope", name: "Kaleidoscope", draw: drawKaleidoscope },
  { id: "infrared", name: "Infrared", draw: drawInfrared },
  { id: "ascii", name: "ASCII", draw: drawAscii },
  { id: "anime", name: "Anime", draw: drawAnime },
];

const buffers = new Map();

/**
 * Returns a reusable offscreen 2D canvas buffer resized to (w, h).
 */
export function getBuffer(key, w, h) {
  let entry = buffers.get(key);
  if (!entry) {
    const canvas = document.createElement("canvas");
    entry = {
      canvas,
      ctx: canvas.getContext("2d", { willReadFrequently: true }),
    };
    buffers.set(key, entry);
  }
  if (entry.canvas.width !== w || entry.canvas.height !== h) {
    entry.canvas.width = w;
    entry.canvas.height = h;
  }
  return entry;
}

export function resetBuffers() {
  for (const { canvas: c, ctx: cctx } of buffers.values()) {
    cctx.clearRect(0, 0, c.width, c.height);
  }
}

export function drawVideo(ctx, source, w, h, mirrored) {
  if (mirrored) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
}

export function drawSheen(ctx, w, h, t) {
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  const sheen = ctx.createLinearGradient(
    0,
    h / 2 + Math.sin(t * 0.5) * h * 0.5,
    w,
    h / 2 + Math.cos(t * 0.4) * h * 0.5
  );
  sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.12)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function seededRandom(seed) {
  let s = (seed | 0) >>> 0;
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let sobelScratch = null;

function computeSobel(lw, lh, data) {
  const n = lw * lh;
  if (!sobelScratch || sobelScratch.n !== n) {
    sobelScratch = {
      n,
      gray: new Float32Array(n),
      mag: new Float32Array(n),
      alpha: new Uint8ClampedArray(n),
    };
  }
  const { gray, mag } = sobelScratch;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    gray[i] = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
  }
  mag.fill(0);
  for (let y = 1; y < lh - 1; y++) {
    const row = y * lw;
    for (let x = 1; x < lw - 1; x++) {
      const i = row + x;
      const tl = gray[i - lw - 1], tc = gray[i - lw], tr = gray[i - lw + 1];
      const ml = gray[i - 1], mr = gray[i + 1];
      const bl = gray[i + lw - 1], bc = gray[i + lw], br = gray[i + lw + 1];
      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      mag[i] = Math.hypot(gx, gy);
    }
  }
  return sobelScratch;
}

function sobelAlpha(lw, lh, data, strength = 0.9) {
  const { mag, alpha, n } = computeSobel(lw, lh, data);
  for (let i = 0; i < n; i++) {
    const v = mag[i] * strength;
    alpha[i] = v > 255 ? 255 : v;
  }
  return alpha;
}

let paperTile = null;

function getPaperTile() {
  if (!paperTile) {
    paperTile = document.createElement("canvas");
    paperTile.width = paperTile.height = 160;
    const pctx = paperTile.getContext("2d");
    pctx.fillStyle = "#f5f0e3";
    pctx.fillRect(0, 0, 160, 160);
    const img = pctx.getImageData(0, 0, 160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (seededRandom(i) - 0.5) * 24;
      img.data[i] += v;
      img.data[i + 1] += v;
      img.data[i + 2] += v;
    }
    pctx.putImageData(img, 0, 0);
  }
  return paperTile;
}

let filterSupported = null;
function hasCanvasFilter() {
  if (filterSupported !== null) return filterSupported;
  try {
    const c = document.createElement("canvas").getContext("2d");
    c.filter = "grayscale(1)";
    filterSupported = c.filter === "grayscale(1)";
  } catch {
    filterSupported = false;
  }
  return filterSupported;
}

function drawVaporwave({ ctx, w, h, t, video, mirrored }) {
  ctx.save();
  if (hasCanvasFilter()) {
    ctx.filter = "saturate(1.7) contrast(1.08) hue-rotate(95deg)";
  }
  drawVideo(ctx, video, w, h, mirrored);
  ctx.restore();

  if (!hasCanvasFilter()) {
    ctx.save();
    ctx.globalCompositeOperation = "color";
    ctx.fillStyle = "rgba(255, 70, 210, 0.45)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  const shift = (t * 40) % 360;
  const g = ctx.createLinearGradient(0, 0, w, h);
  for (let i = 0; i <= 3; i++) {
    g.addColorStop(i / 3, `hsl(${(shift + i * 100) % 360} 100% 62%)`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawXRay({ ctx, w, h, t, video, mirrored }) {
  ctx.save();
  if (hasCanvasFilter()) {
    ctx.filter = "invert(1) contrast(1.3)";
  }
  drawVideo(ctx, video, w, h, mirrored);
  ctx.restore();

  if (!hasCanvasFilter()) {
    ctx.save();
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = "hue";
  const g = "createConicGradient" in ctx
    ? ctx.createConicGradient(t * 0.5, w / 2, h / 2)
    : ctx.createLinearGradient(0, 0, w, h);
  for (let i = 0; i <= 6; i++) {
    g.addColorStop(i / 6, `hsl(${(i * 60 + t * 70) % 360} 100% 50%)`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawPixel({ ctx, w, h, t, scale, video, mirrored, getBuffer }) {
  const px = Math.max(4, Math.round(10 * (scale || 1)));
  const sw = Math.max(1, Math.round(w / px));
  const sh = Math.max(1, Math.round(h / px));
  const { canvas: buf, ctx: bctx } = getBuffer("pixel", sw, sh);

  bctx.save();
  if (mirrored) {
    bctx.translate(sw, 0);
    bctx.scale(-1, 1);
  }
  bctx.drawImage(video, 0, 0, sw, sh);
  bctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, 0, 0, w, h);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  const shift = (t * 30) % 360;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${shift} 100% 65%)`);
  g.addColorStop(1, `hsl(${(shift + 140) % 360} 100% 55%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

const THERMAL_LUT = (() => {
  const stops = [
    [0.0, [14, 6, 46]],
    [0.2, [58, 12, 118]],
    [0.4, [156, 20, 128]],
    [0.6, [232, 72, 42]],
    [0.8, [255, 194, 34]],
    [1.0, [255, 252, 232]],
  ];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let c = stops[stops.length - 1][1];
    for (let i = 1; i < stops.length; i++) {
      const [p0, c0] = stops[i - 1];
      const [p1, c1] = stops[i];
      if (t <= p1 || i === stops.length - 1) {
        const f = Math.min(1, Math.max(0, (t - p0) / (p1 - p0)));
        c = [
          c0[0] + (c1[0] - c0[0]) * f,
          c0[1] + (c1[1] - c0[1]) * f,
          c0[2] + (c1[2] - c0[2]) * f,
        ];
        break;
      }
    }
    lut[v * 3] = c[0];
    lut[v * 3 + 1] = c[1];
    lut[v * 3 + 2] = c[2];
  }
  return lut;
})();

function drawThermal({ ctx, w, h, video, mirrored, getBuffer }) {
  const lw = 360;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("thermal", lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();

  const img = low.ctx.getImageData(0, 0, lw, lh);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
    const boosted = Math.min(1, Math.max(0, (lum - 0.08) * 1.18));
    const idx = Math.min(255, Math.max(0, (boosted * 255) | 0)) * 3;
    d[i] = THERMAL_LUT[idx];
    d[i + 1] = THERMAL_LUT[idx + 1];
    d[i + 2] = THERMAL_LUT[idx + 2];
  }
  low.ctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(low.canvas, 0, 0, w, h);
  ctx.restore();
}

function drawGlitch({ ctx, w, h, t, video, mirrored, scale, getBuffer }) {
  const sc = scale || 1;
  const src = getBuffer("glitchSrc", w, h);
  src.ctx.clearRect(0, 0, w, h);
  src.ctx.save();
  drawVideo(src.ctx, video, w, h, mirrored);
  src.ctx.restore();

  ctx.drawImage(src.canvas, 0, 0);

  const frame = Math.floor(t * 14);
  const burst = Math.sin(t * 2.7) > 0.25 ? 1 : 0.35;
  const sliceH = Math.max(8, Math.round(16 * sc));
  let rowIdx = 0;
  for (let y = 0; y < h; y += sliceH) {
    rowIdx++;
    const r = seededRandom(frame * 97 + rowIdx * 31);
    if (r > 0.22 * burst + 0.06) continue;
    const shift = (seededRandom(frame * 53 + rowIdx * 17) - 0.5) * 52 * sc * burst;
    const sx = Math.max(0, Math.min(w - 1, -shift));
    ctx.drawImage(src.canvas, 0, y, w, sliceH, shift, y, w, sliceH);
    if (shift > 0) {
      ctx.drawImage(src.canvas, w - shift, y, shift, sliceH, 0, y, shift, sliceH);
    } else if (shift < 0) {
      ctx.drawImage(src.canvas, 0, y, -shift, sliceH, w + shift, y, -shift, sliceH);
    }
    void sx;
  }

  const red = getBuffer("glitchRed", w, h);
  const cyan = getBuffer("glitchCyan", w, h);
  for (const [buf, tint] of [
    [red, "#ff2a6d"],
    [cyan, "#05d9e8"],
  ]) {
    buf.ctx.globalCompositeOperation = "source-over";
    buf.ctx.clearRect(0, 0, w, h);
    buf.ctx.drawImage(src.canvas, 0, 0);
    buf.ctx.globalCompositeOperation = "multiply";
    buf.ctx.fillStyle = tint;
    buf.ctx.fillRect(0, 0, w, h);
    buf.ctx.globalCompositeOperation = "source-over";
  }

  const off = Math.round((4 + Math.sin(t * 8) * 2.5) * sc);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.78;
  ctx.drawImage(red.canvas, -off, 0);
  ctx.drawImage(cyan.canvas, off, 0);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
  const gap = Math.max(2, Math.round(3 * sc));
  for (let y = 0; y < h; y += gap) ctx.fillRect(0, y, w, 1);
  ctx.restore();

  const n = Math.round(45 * sc);
  for (let i = 0; i < n; i++) {
    const rx = seededRandom(frame * 13 + i * 7) * w;
    const ry = seededRandom(frame * 19 + i * 11) * h;
    const rw = seededRandom(i * 23 + frame) * 18 * sc + 3;
    const rh = seededRandom(i * 29 + frame) * 2 * sc + 1;
    const alpha = seededRandom(i * 37 + frame) * 0.28;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillRect(rx, ry, rw, rh);
  }

  const bandY = ((t * 95) % (h + 80)) - 40;
  const band = ctx.createLinearGradient(0, bandY - 22, 0, bandY + 22);
  band.addColorStop(0, "rgba(255, 255, 255, 0)");
  band.addColorStop(0.5, "rgba(255, 255, 255, 0.15)");
  band.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = band;
  ctx.fillRect(0, bandY - 22, w, 44);
}

let halftoneScratch = null;

function drawHalftone({ ctx, w, h, t, video, mirrored, scale, getBuffer }) {
  const lw = 300;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("halftone", lw, lh);
  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();
  const data = low.ctx.getImageData(0, 0, lw, lh).data;

  const n = lw * lh;
  if (!halftoneScratch || halftoneScratch.n !== n) {
    halftoneScratch = {
      n,
      cyan: new Float32Array(n),
      magenta: new Float32Array(n),
      yellow: new Float32Array(n),
      black: new Float32Array(n),
    };
  }
  const { cyan, magenta, yellow, black } = halftoneScratch;

  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const r = data[j] / 255;
    const g = data[j + 1] / 255;
    const b = data[j + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    black[i] = k;
    if (k < 0.999) {
      const inv = 1 / (1 - k);
      cyan[i] = (1 - r - k) * inv;
      magenta[i] = (1 - g - k) * inv;
      yellow[i] = (1 - b - k) * inv;
    } else {
      cyan[i] = 0;
      magenta[i] = 0;
      yellow[i] = 0;
    }
  }

  ctx.fillStyle = ctx.createPattern(getPaperTile(), "repeat");
  ctx.fillRect(0, 0, w, h);

  low.ctx.clearRect(0, 0, lw, lh);
  const step = Math.max(2, Math.min(12, 4 * (scale || 1)));
  const cx = lw / 2;
  const cy = lh / 2;
  const range = Math.hypot(lw, lh) / 2 + step;
  const screens = [
    { ink: "rgba(0, 170, 235, 0.85)", angle: 15, vals: cyan },
    { ink: "rgba(232, 0, 138, 0.85)", angle: 75, vals: magenta },
    { ink: "rgba(255, 238, 0, 0.85)", angle: 0, vals: yellow },
    { ink: "rgba(32, 28, 30, 0.9)", angle: 45, vals: black },
  ];

  for (const { ink, angle, vals } of screens) {
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    low.ctx.fillStyle = ink;
    low.ctx.beginPath();
    for (let v = -range; v <= range; v += step) {
      for (let u = -range; u <= range; u += step) {
        const x = cx + u * cos - v * sin;
        const y = cy + u * sin + v * cos;
        if (x < 0 || y < 0 || x >= lw || y >= lh) continue;
        const val = vals[(y | 0) * lw + (x | 0)];
        const r = val * step * 0.72;
        if (r < 0.35) continue;
        low.ctx.rect(x - r, y - r, r * 2, r * 2);
      }
    }
    low.ctx.fill();
  }

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(low.canvas, 0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${(t * 12) % 360} 70% 96%)`);
  g.addColorStop(1, `hsl(${(t * 12 + 60) % 360} 70% 92%)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

let sketchScratch = null;

function drawSketch({ ctx, w, h, t, scale, video, mirrored, getBuffer }) {
  const lw = 320;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("sketch", lw, lh);
  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();
  const data = low.ctx.getImageData(0, 0, lw, lh).data;
  const alpha = sobelAlpha(lw, lh, data, 1.7);

  const dark = getBuffer("sketchDark", lw, lh);
  const edge = getBuffer("sketchEdge", lw, lh);
  const n = lw * lh;
  if (!sketchScratch || sketchScratch.n !== n) {
    sketchScratch = {
      n,
      dout: dark.ctx.createImageData(lw, lh),
      eout: edge.ctx.createImageData(lw, lh),
    };
  }
  const { dout, eout } = sketchScratch;

  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const lum =
      (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) / 255;
    const d = Math.max(0, 1 - lum * 1.9);
    dout.data[j] = 0;
    dout.data[j + 1] = 0;
    dout.data[j + 2] = 0;
    dout.data[j + 3] = d * 170;

    eout.data[j] = 38;
    eout.data[j + 1] = 44;
    eout.data[j + 2] = 62;
    eout.data[j + 3] = alpha[i];
  }
  dark.ctx.putImageData(dout, 0, 0);
  edge.ctx.putImageData(eout, 0, 0);

  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.strokeStyle = "rgba(58, 64, 86, 0.6)";
  low.ctx.lineWidth = 1;
  const gap = Math.max(2, Math.round(3 * (scale || 1)));
  low.ctx.beginPath();
  for (let d = -lh; d < lw + lh; d += gap) {
    low.ctx.moveTo(d, 0);
    low.ctx.lineTo(d + lh, lh);
    low.ctx.moveTo(d, lh);
    low.ctx.lineTo(d + lh, 0);
  }
  low.ctx.stroke();

  low.ctx.globalCompositeOperation = "destination-in";
  low.ctx.drawImage(dark.canvas, 0, 0);
  low.ctx.globalCompositeOperation = "source-over";

  low.ctx.drawImage(edge.canvas, 0, 0);
  low.ctx.globalAlpha = 0.4;
  low.ctx.drawImage(edge.canvas, 1, 1);
  low.ctx.globalAlpha = 1;

  ctx.fillStyle = ctx.createPattern(getPaperTile(), "repeat");
  ctx.fillRect(0, 0, w, h);

  const jitter = Math.sin(t * 1.7) * 1.5;
  ctx.drawImage(low.canvas, jitter - 2, -1, w + 4, h + 2);
}

let neonScratch = null;

function drawNeon({ ctx, w, h, t, scale, video, mirrored, getBuffer }) {
  ctx.save();
  drawVideo(ctx, video, w, h, mirrored);
  ctx.restore();
  ctx.fillStyle = "rgba(3, 8, 20, 0.62)";
  ctx.fillRect(0, 0, w, h);

  const lw = 360;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("neon", lw, lh);
  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();
  const data = low.ctx.getImageData(0, 0, lw, lh).data;
  const alpha = sobelAlpha(lw, lh, data, 1.8 * (scale || 1));

  const n = lw * lh;
  if (!neonScratch || neonScratch.n !== n) {
    neonScratch = { n, out: low.ctx.createImageData(lw, lh) };
  }
  const out = neonScratch.out;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    out.data[j] = 255;
    out.data[j + 1] = 255;
    out.data[j + 2] = 255;
    out.data[j + 3] = alpha[i];
  }
  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.putImageData(out, 0, 0);

  const tint = getBuffer("neonTint", lw, lh);
  tint.ctx.globalCompositeOperation = "source-over";
  tint.ctx.clearRect(0, 0, lw, lh);
  tint.ctx.drawImage(low.canvas, 0, 0);
  tint.ctx.globalCompositeOperation = "source-in";
  const tg = tint.ctx.createLinearGradient(0, 0, lw, lh);
  tg.addColorStop(0, "#00eaff");
  tg.addColorStop(0.5, "#7a5cff");
  tg.addColorStop(1, "#ff00d4");
  tint.ctx.fillStyle = tg;
  tint.ctx.fillRect(0, 0, lw, lh);
  tint.ctx.globalCompositeOperation = "source-over";

  const small = getBuffer(
    "neonBloomSmall",
    90,
    Math.max(1, Math.round((90 * h) / w))
  );
  small.ctx.clearRect(0, 0, small.canvas.width, small.canvas.height);
  small.ctx.drawImage(tint.canvas, 0, 0, small.canvas.width, small.canvas.height);

  const mid = getBuffer(
    "neonBloomMid",
    240,
    Math.max(1, Math.round((240 * h) / w))
  );
  mid.ctx.clearRect(0, 0, mid.canvas.width, mid.canvas.height);
  mid.ctx.drawImage(tint.canvas, 0, 0, mid.canvas.width, mid.canvas.height);

  const flicker =
    0.82 + 0.18 * (0.5 + 0.5 * Math.sin(t * 8.3) * Math.sin(t * 3.1 + 1.7));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.5 * flicker;
  ctx.drawImage(small.canvas, 0, 0, w, h);
  ctx.globalAlpha = 0.65 * flicker;
  ctx.drawImage(mid.canvas, 0, 0, w, h);
  ctx.globalAlpha = 0.95 * flicker;
  ctx.drawImage(tint.canvas, 0, 0, w, h);
  ctx.restore();

  const scanY = ((t * 120) % (h + 60)) - 30;

  ctx.save();
  ctx.lineWidth = 1;
  const gap = 56;
  const off = (t * 26) % gap;
  ctx.strokeStyle = "rgba(0, 234, 255, 0.1)";
  ctx.beginPath();
  for (let y = -gap + off; y < h; y += gap) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  for (let x = -gap + ((t * 18) % gap); x < w; x += gap) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  ctx.stroke();

  ctx.strokeStyle = "rgba(0, 234, 255, 0.35)";
  ctx.beginPath();
  for (let y = -gap + off; y < h; y += gap) {
    if (Math.abs(y - scanY) > h * 0.18) continue;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.restore();

  const sg = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
  sg.addColorStop(0, "rgba(0, 234, 255, 0)");
  sg.addColorStop(0.45, "rgba(0, 234, 255, 0.18)");
  sg.addColorStop(0.5, "rgba(255, 255, 255, 0.35)");
  sg.addColorStop(0.55, "rgba(255, 0, 212, 0.18)");
sg.addColorStop(1, "rgba(255, 0, 212, 0)");
  ctx.fillStyle = sg;
  ctx.fillRect(0, scanY - 30, w, 60);
}

function drawKaleidoscope({ ctx, w, h, t, video, mirrored, scale, phase, getBuffer }) {
  const src = getBuffer("kaleidoSrc", w, h);
  src.ctx.clearRect(0, 0, w, h);
  src.ctx.save();
  src.ctx.filter = "saturate(1.35) contrast(1.05)";
  drawVideo(src.ctx, video, w, h, mirrored);
  src.ctx.restore();

  const segments = Math.max(3, Math.min(12, Math.round(4 * (scale || 1))));
  const wedge = (Math.PI * 2) / segments;
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.hypot(w, h);
  const rot = t * 0.2 + phase;

  ctx.fillStyle = "#05030a";
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < segments; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot + i * wedge);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, -wedge / 2 - 0.01, wedge / 2 + 0.01);
    ctx.closePath();
    ctx.clip();
    if (i % 2 === 1) ctx.scale(1, -1);
    ctx.drawImage(src.canvas, -cx, -cy);
    ctx.restore();
  }
}

const IR_STOPS = [
  [0, [4, 2, 24]],
  [0.16, [20, 26, 130]],
  [0.32, [0, 120, 255]],
  [0.46, [0, 235, 130]],
  [0.58, [170, 245, 40]],
  [0.68, [255, 235, 0]],
  [0.8, [255, 110, 0]],
  [0.9, [255, 30, 30]],
  [1, [255, 255, 255]],
];

function irColor(lum) {
  for (let i = 1; i < IR_STOPS.length; i++) {
    const [p0, c0] = IR_STOPS[i - 1];
    const [p1, c1] = IR_STOPS[i];
    if (lum <= p1 || i === IR_STOPS.length - 1) {
      const f = Math.min(1, Math.max(0, (lum - p0) / (p1 - p0)));
      return [
        c0[0] + (c1[0] - c0[0]) * f,
        c0[1] + (c1[1] - c0[1]) * f,
        c0[2] + (c1[2] - c0[2]) * f,
      ];
    }
  }
  return [255, 255, 255];
}

let scanTile = null;

function getScanTile() {
  if (!scanTile) {
    scanTile = document.createElement("canvas");
    scanTile.width = 1;
    scanTile.height = 3;
    const sctx = scanTile.getContext("2d");
    sctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    sctx.fillRect(0, 0, 1, 1);
  }
  return scanTile;
}

let irScratch = null;
let irRange = null;

function getIrScratch(n) {
  if (!irScratch || irScratch.n !== n) {
    irScratch = {
      n,
      lums: new Float32Array(n),
      hist: new Uint32Array(256),
      cdf: new Float32Array(256),
      cdfSmooth: new Float32Array(256),
      cdfReady: false,
      hotImg: null,
    };
  }
  irScratch.hist.fill(0);
  return irScratch;
}

function drawInfrared({ ctx, w, h, video, mirrored, getBuffer }) {
  const lw = 480;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("irLow", lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();

  const img = low.ctx.getImageData(0, 0, lw, lh);
  const data = img.data;
  const n = lw * lh;
  const { lums, hist, cdf } = getIrScratch(n);

  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const luma = (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) / 255;
    const warm = (data[j] * 0.5 + data[j + 1] * 0.32 + data[j + 2] * 0.18) / 255;
    const lum = Math.max(luma, warm);
    lums[i] = lum;
    hist[Math.min(255, (lum * 255) | 0)]++;
  }

  let lo = 0;
  let hi = 1;
  const loTarget = n * 0.04;
  const hiTarget = n * 0.985;
  let acc = 0;
  let hiSet = false;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    cdf[v] = acc / n;
    if (acc <= loTarget) lo = v / 255;
    if (!hiSet && acc >= hiTarget) {
      hi = v / 255;
      hiSet = true;
    }
  }
  if (hi - lo < 0.18) {
    const mid = (hi + lo) / 2;
    lo = Math.max(0, mid - 0.09);
    hi = Math.min(1, mid + 0.09);
  }

  if (!irRange) {
    irRange = { lo, hi };
  } else {
    irRange.lo += (lo - irRange.lo) * 0.2;
    irRange.hi += (hi - irRange.hi) * 0.2;
    lo = irRange.lo;
    hi = irRange.hi;
  }
  const span = hi - lo || 1;

  const { cdfSmooth } = irScratch;
  if (!irScratch.cdfReady) {
    cdfSmooth.set(cdf);
    irScratch.cdfReady = true;
  } else {
    for (let v = 0; v < 256; v++) cdfSmooth[v] += (cdf[v] - cdfSmooth[v]) * 0.35;
  }

  const hot = getBuffer("irHot", lw, lh);
  if (!irScratch.hotImg) irScratch.hotImg = hot.ctx.createImageData(lw, lh);
  const hout = irScratch.hotImg;

  for (let i = 0; i < n; i++) {
    const j = i * 4;
    let linear = (lums[i] - lo) / span;
    linear = Math.min(1, Math.max(0, linear));
    const eq = cdfSmooth[Math.min(255, (lums[i] * 255) | 0)];
    let lum = linear * 0.4 + eq * 0.6;
    lum = Math.pow(lum, 1.15);
    const [r, g, b] = irColor(lum);
    data[j] = r;
    data[j + 1] = g;
    data[j + 2] = b;

    const glow = lum > 0.62 ? (lum - 0.62) / 0.38 : 0;
    hout.data[j] = 255;
    hout.data[j + 1] = 240 - glow * 60;
    hout.data[j + 2] = 255 - glow * 160;
    hout.data[j + 3] = glow * glow * 255;
  }
  low.ctx.putImageData(img, 0, 0);
  hot.ctx.putImageData(hout, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(low.canvas, 0, 0, w, h);
  ctx.restore();

  const bw = Math.max(1, Math.round(lw / 4));
  const bh = Math.max(1, Math.round(lh / 4));
  const bloom = getBuffer("irBloom", bw, bh);
  bloom.ctx.clearRect(0, 0, bw, bh);
  bloom.ctx.drawImage(hot.canvas, 0, 0, bw, bh);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.55;
  ctx.drawImage(bloom.canvas, 0, 0, w, h);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = ctx.createPattern(getScanTile(), "repeat");
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  const vg = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.32,
    w / 2,
    h / 2,
    Math.hypot(w, h) * 0.6
  );
  vg.addColorStop(0, "rgba(0, 0, 10, 0)");
  vg.addColorStop(1, "rgba(0, 0, 10, 0.6)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

const ASCII_RAMP = " .:-=+*#%@";
const ASCII_STREAK = "01*#%@+:<>|/\\";

function drawAscii({ ctx, w, h, t, video, mirrored, scale, getBuffer }) {
  const sc = scale || 1;
  const cell = Math.max(4, Math.round(9 * sc));
  const cols = Math.max(1, Math.floor(w / cell));
  const rows = Math.max(1, Math.floor(h / cell));
  const low = getBuffer("ascii", cols, rows);
  low.ctx.clearRect(0, 0, cols, rows);
  low.ctx.save();
  drawVideo(low.ctx, video, cols, rows, mirrored);
  low.ctx.restore();
  const data = low.ctx.getImageData(0, 0, cols, rows).data;

  ctx.save();
  ctx.fillStyle = "#020604";
  ctx.fillRect(0, 0, w, h);
  ctx.font = `${cell}px monospace`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const green = "#39ff85";
  const brightGreen = "#c8ffe0";

  ctx.fillStyle = green;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const j = (r * cols + c) * 4;
      const lum = (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) / 255;
      const idx = Math.min(ASCII_RAMP.length - 1, Math.floor(lum * ASCII_RAMP.length));
      const ch = ASCII_RAMP[idx];
      if (ch === " ") continue;
      ctx.fillText(ch, c * cell, r * cell);
    }
  }

  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = brightGreen;
  ctx.globalAlpha = 0.6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const j = (r * cols + c) * 4;
      const lum = (data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114) / 255;
      if (lum <= 0.78) continue;
      const idx = Math.min(ASCII_RAMP.length - 1, Math.floor(lum * ASCII_RAMP.length));
      const ch = ASCII_RAMP[idx];
      if (ch === " ") continue;
      ctx.fillText(ch, c * cell, r * cell);
    }
  }
  ctx.globalAlpha = 1;

  const frame = Math.floor(t * 12);
  ctx.fillStyle = brightGreen;
  for (let c = 0; c < cols; c++) {
    if (seededRandom(c * 131 + frame * 17) < 0.97) continue;
    const speed = 4 + Math.floor(seededRandom(c * 7 + 11) * 6);
    const len = 3 + Math.floor(seededRandom(c * 13 + 3) * 4);
    const start =
      (Math.floor((t * speed * rows) / 12 + seededRandom(c * 29 + 5) * rows * 2) %
        (rows + len)) -
      len;
    for (let k = 0; k < len; k++) {
      const r = start + k;
      if (r < 0 || r >= rows) continue;
      const glyph =
        ASCII_STREAK[Math.floor(seededRandom(c * 1000 + r + frame) * ASCII_STREAK.length)];
      ctx.globalAlpha = k === len - 1 ? 1 : 0.45;
      ctx.fillText(glyph, c * cell, r * cell);
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.restore();
}

let animeScratch = null;
const ANIME_SAT = 1.4;

function drawAnime({ ctx, w, h, t, video, mirrored, scale, getBuffer }) {
  const sc = scale || 1;
  const lw = 360;
  const lh = Math.max(1, Math.round((lw * h) / w));
  const low = getBuffer("anime", lw, lh);
  low.ctx.clearRect(0, 0, lw, lh);
  low.ctx.save();
  drawVideo(low.ctx, video, lw, lh, mirrored);
  low.ctx.restore();

  const src = low.ctx.getImageData(0, 0, lw, lh);
  const data = src.data;
  const n = lw * lh;
  const { mag: edges } = computeSobel(lw, lh, data);

  const bands = Math.max(3, Math.min(5, Math.round(3 + sc)));
  const outlineStrength = Math.max(0.5, Math.min(1.6, 0.9 + 0.3 * (sc - 1)));

  const bloom = getBuffer("animeBloom", lw, lh);
  if (!animeScratch || animeScratch.n !== n) {
    animeScratch = {
      n,
      out: low.ctx.createImageData(lw, lh),
      bloomImg: bloom.ctx.createImageData(lw, lh),
    };
  }
  const out = animeScratch.out;
  const o = out.data;
  const bloomImg = animeScratch.bloomImg;
  const bd = bloomImg.data;
  bd.fill(0);

  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const r = data[j], g = data[j + 1], b = data[j + 2];
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

    const avg = (r + g + b) / 3;
    let sr = avg + (r - avg) * ANIME_SAT;
    let sg = avg + (g - avg) * ANIME_SAT;
    let sb = avg + (b - avg) * ANIME_SAT;

    const band = Math.round(lum * (bands - 1)) / (bands - 1);
    const gain = Math.max(0.55, Math.min(1.5, band / Math.max(lum, 0.14)));
    sr *= gain * 1.05;
    sg *= gain;
    sb *= gain * 0.97;

    const edge = Math.min(1, edges[i] / 260) * outlineStrength;
    if (edge > 0.22) {
      const k = 1 - Math.min(0.92, (edge - 0.22) * 1.2);
      sr = sr * k + 10 * (1 - k);
      sg = sg * k + 12 * (1 - k);
      sb = sb * k + 18 * (1 - k);
    }

    o[j] = Math.max(0, Math.min(255, sr));
    o[j + 1] = Math.max(0, Math.min(255, sg));
    o[j + 2] = Math.max(0, Math.min(255, sb));
    o[j + 3] = 255;

    if (lum > 0.78) {
      const glow = (lum - 0.78) / 0.22;
      bd[j] = 255;
      bd[j + 1] = 238 - glow * 30;
      bd[j + 2] = 190 - glow * 60;
      bd[j + 3] = glow * 150;
    }
  }

  low.ctx.putImageData(out, 0, 0);
  bloom.ctx.putImageData(bloomImg, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(low.canvas, 0, 0, w, h);
  ctx.restore();

  const bw = Math.max(1, Math.round(lw / 4));
  const bh = Math.max(1, Math.round(lh / 4));
  const bloomSmall = getBuffer("animeBloomSmall", bw, bh);
  bloomSmall.ctx.clearRect(0, 0, bw, bh);
  bloomSmall.ctx.drawImage(bloom.canvas, 0, 0, bw, bh);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.28;
  ctx.drawImage(bloomSmall.canvas, 0, 0, w, h);
  ctx.restore();

  const frame = Math.floor(t * 10);
  const sparkles = Math.max(4, Math.round((w * h) / 30000));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < sparkles; i++) {
    const sx = seededRandom(frame * 131 + i * 2) * w;
    const sy = seededRandom(frame * 131 + i * 2 + 1) * h;
    const tw = seededRandom(frame * 131 + i * 2 + 7);
    if (tw < 0.55) continue;
    const size = 1 + seededRandom(i * 53 + frame) * 2;
    ctx.fillStyle = `rgba(255, 247, 214, ${0.5 + 0.5 * tw})`;
    ctx.fillRect(sx - size, sy - 0.5, size * 2, 1);
    ctx.fillRect(sx - 0.5, sy - size, 1, size * 2);
  }
  ctx.restore();
}
