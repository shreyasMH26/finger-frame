import {
  HandLandmarker,
  FilesetResolver,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs";
import { EFFECTS, getBuffer, drawVideo, drawSheen, resetBuffers } from "./effects.js";
import { createGestures } from "./gestures.js";
import { matchSlots, smoothAlpha, sortClockwise } from "./tracking.js";
import { renderStyledSnap } from "./snap.js";

const video = document.getElementById("cam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const flashEl = document.getElementById("flash");
const countdownEl = document.getElementById("countdown");
const hint = document.getElementById("hint");
const toast = document.getElementById("toast");
const effectName = document.getElementById("effect-name");
const carousel = document.getElementById("carousel");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const stage = document.getElementById("stage");
const fpsEl = document.getElementById("fps");
const recBadge = document.getElementById("rec-badge");
const btnShot = document.getElementById("btn-shot");
const btnTimer = document.getElementById("btn-timer");
const btnGallery = document.getElementById("btn-gallery");
const btnRec = document.getElementById("btn-rec");
const btnFs = document.getElementById("btn-fs");
const btnSettings = document.getElementById("btn-settings");
const settingsPanel = document.getElementById("settings-panel");
const settingsClose = document.getElementById("settings-close");
const settingsReset = document.getElementById("settings-reset");
const setFrameStyle = document.getElementById("set-frame-style");
const setDim = document.getElementById("set-dim");
const setSmooth = document.getElementById("set-smoothing");
const setPinch = document.getElementById("set-pinch");
const setScale = document.getElementById("set-scale");
const setTransition = document.getElementById("set-transition");
const setMirror = document.getElementById("set-mirror");
const setFps = document.getElementById("set-fps");
const valDim = document.getElementById("val-dim");
const valSmooth = document.getElementById("val-smoothing");
const valPinch = document.getElementById("val-pinch");
const valScale = document.getElementById("val-scale");
const valTransition = document.getElementById("val-transition");

const snapModal = document.getElementById("snap-modal");
const snapPreview = document.getElementById("snap-preview");
const snapMeta = document.getElementById("snap-meta");
const snapStrip = document.getElementById("snap-strip");
const snapClose = document.getElementById("snap-close");
const snapRetake = document.getElementById("snap-retake");
const snapCopy = document.getElementById("snap-copy");
const snapDownload = document.getElementById("snap-download");
const snapStamp = document.getElementById("snap-stamp");
const snapStylePills = document.getElementById("snap-style-pills");
const snapRatioPills = document.getElementById("snap-ratio-pills");

const WASM_PATH = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const THUMB_TIP = 4;
const INDEX_TIP = 8;
const TIP_INDICES = [THUMB_TIP, INDEX_TIP];
const LOST_GRACE_MS = 400;
const PINCH_OFF_GAP = 0.15;
const SETTINGS_KEY = "finger-frame-settings";
const SETTINGS_DEFAULTS = {
  frameStyle: "glow",
  backdropDim: 0.25,
  smoothing: 0.04,
  pinch: 0.4,
  scale: 1,
  transitionMs: 300,
  mirror: true,
  showFps: false,
};
const HINT_TEXT =
  "Show both hands · pinch L/R to switch · Space for 3s snap";

const settings = loadSettings();
const params = { scale: settings.scale, phase: 0, speed: 1 };
const gestures = createGestures();

let visionRuntime = null;
let landmarker = null;
let landmarkerDelegate = "GPU";
let switchingDelegate = false;
let lastVideoTime = -1;
let lastDetectTs = 0;
let lastDetectionAt = 0;
let useVideoFrameCallback = false;
let transitionMs = settings.transitionMs;
let mirrored = settings.mirror;
let recorder = null;
let recording = false;
let recChunks = [];
let fpsFrames = 0;
let fpsSince = 0;
let effect = 0;
let quadAlpha = 0;
let targetAlpha = 0;
let demo = false;
let syntheticFeed = null;
let lostSince = 0;
let lastStamp = 0;
let animTime = 0;
let lastTick = 0;
let toastTimer = 0;
let countdownTimer = 0;
let countdownValue = 0;
let audioCtx = null;

const slots = [null, null, null, null];
let lastQuad = null;
let visibleTips = [];
let transition = null;
const pinchPulses = [];

const snaps = [];
let activeSnapIndex = -1;
const snapOptions = {
  style: "polaroid",
  ratio: "full",
  showStamp: true,
};

const fxLive = document.createElement("canvas");
const fxA = document.createElement("canvas");
const fxB = document.createElement("canvas");
const fxMix = document.createElement("canvas");
const recCanvas = document.createElement("canvas");
const recCtx = recCanvas.getContext("2d");

function setHint(text) {
  hint.textContent = text;
}

function showToast(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 1500);
}

function playTone(freq, duration = 0.06, gainLevel = 0.06) {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audioCtx) audioCtx = new Audio();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainLevel, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {}
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return { ...SETTINGS_DEFAULTS, ...saved };
  } catch {
    return { ...SETTINGS_DEFAULTS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

function syncSettingInputs() {
  setFrameStyle.value = settings.frameStyle;
  setDim.value = String(settings.backdropDim);
  setSmooth.value = String(settings.smoothing);
  setPinch.value = String(settings.pinch);
  setScale.value = String(settings.scale);
  setTransition.value = String(settings.transitionMs);
  setMirror.checked = !!settings.mirror;
  setFps.checked = !!settings.showFps;
  valDim.textContent = `${Math.round(Number(settings.backdropDim) * 100)}%`;
  valSmooth.textContent = Number(settings.smoothing).toFixed(3);
  valPinch.textContent = Number(settings.pinch).toFixed(2);
  valScale.textContent = Number(settings.scale).toFixed(2);
  valTransition.textContent = String(settings.transitionMs);
}

function applySettings() {
  params.scale = Number(settings.scale);
  transitionMs = Number(settings.transitionMs);
  mirrored = !!settings.mirror;
  video.classList.toggle("mirrored", mirrored);
  gestures.configure({
    pinchOn: Number(settings.pinch),
    pinchOff: Number(settings.pinch) + PINCH_OFF_GAP,
  });
  fpsEl.hidden = !settings.showFps;
  syncSettingInputs();
}

function commitSettings() {
  saveSettings();
  applySettings();
}

function createSyntheticFeed(w = 1280, h = 720) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const sctx = c.getContext("2d");
  return {
    canvas: c,
    render(t) {
      const bg = sctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#191c3a");
      bg.addColorStop(0.5, "#282246");
      bg.addColorStop(1, "#16293d");
      sctx.fillStyle = bg;
      sctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 4; i++) {
        const cx = w * (0.25 + 0.18 * i) + Math.sin(t * (0.5 + i * 0.17)) * 70;
        const cy = h * (0.35 + (i % 2) * 0.25) + Math.cos(t * (0.4 + i * 0.13)) * 50;
        const r = 170 + i * 25;
        const g = sctx.createRadialGradient(cx, cy, 10, cx, cy, r);
        g.addColorStop(0, `hsla(${(i * 75 + t * 18) % 360}, 78%, 62%, 0.45)`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, w, h);
      }

      const px = w / 2 + Math.sin(t * 0.7) * 28;
      const py = h * 0.56;
      sctx.fillStyle = "#e8c4a6";
      sctx.beginPath();
      sctx.ellipse(px, py - 90, 62, 78, 0, 0, Math.PI * 2);
      sctx.fill();

      sctx.fillStyle = "#2b3248";
      sctx.beginPath();
      sctx.roundRect(px - 115, py - 5, 230, 260, 48);
      sctx.fill();

      sctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      sctx.lineWidth = 3;
      sctx.beginPath();
      sctx.arc(px - 24, py - 98, 16, 0, Math.PI * 2);
      sctx.arc(px + 24, py - 98, 16, 0, Math.PI * 2);
      sctx.moveTo(px - 8, py - 98);
      sctx.lineTo(px + 8, py - 98);
      sctx.stroke();

      sctx.save();
      sctx.translate(px + Math.cos(t * 0.9) * 140, py - 40 + Math.sin(t * 1.1) * 35);
      sctx.rotate(t * 0.5);
      sctx.fillStyle = "rgba(255, 190, 90, 0.85)";
      sctx.fillRect(-34, -34, 68, 68);
      sctx.restore();
    },
  };
}

function getSourceElement() {
  return syntheticFeed ? syntheticFeed.canvas : video;
}

function hasLiveSource() {
  return Boolean(syntheticFeed) || video.readyState >= 2;
}

function setupDemoQuad() {
  [[0.32, 0.34], [0.68, 0.3], [0.72, 0.68], [0.28, 0.65]].forEach(([x, y], i) => {
    slots[i] = { x: x * canvas.width, y: y * canvas.height };
  });
  lastQuad = slots.map((s) => ({ ...s }));
  targetAlpha = 1;
}

async function createHandLandmarker(delegate) {
  if (!visionRuntime) {
    visionRuntime = await FilesetResolver.forVisionTasks(WASM_PATH);
  }
  return HandLandmarker.createFromOptions(visionRuntime, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.35,
    minHandPresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  });
}

async function initLandmarker() {
  try {
    landmarkerDelegate = "GPU";
    landmarker = await createHandLandmarker("GPU");
  } catch {
    landmarkerDelegate = "CPU";
    landmarker = await createHandLandmarker("CPU");
  }
}

async function fallbackToCpuLandmarker() {
  if (switchingDelegate || landmarkerDelegate === "CPU") return;
  switchingDelegate = true;
  try {
    landmarker?.close?.();
    landmarker = null;
    landmarkerDelegate = "CPU";
    landmarker = await createHandLandmarker("CPU");
  } catch (err) {
    setHint("Hand tracking error: " + err.message);
  } finally {
    switchingDelegate = false;
  }
}

async function init() {
  applySettings();
  demo = new URLSearchParams(location.search).has("demo");

  const modelPromise = demo
    ? Promise.resolve()
    : initLandmarker().catch((err) => {
        setHint("Could not load hand tracking: " + err.message);
        return null;
      });

  setHint(demo ? "Starting demo…" : "Starting camera…");

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
  } catch (err) {
    if (!demo) {
      setHint("Camera unavailable: " + err.message);
      return;
    }
    syntheticFeed = createSyntheticFeed(1280, 720);
    canvas.width = 1280;
    canvas.height = 720;
    video.hidden = true;
  }

  video.classList.toggle("mirrored", mirrored);
  video.addEventListener("resize", syncCanvasSize);
  syncCanvasSize();
  layout();
  window.addEventListener("resize", layout);
  document.addEventListener("fullscreenchange", layout);

  if (demo) {
    setupDemoQuad();
    setHint("Demo mode · Space for 3s snap · arrows or dots to switch");
  } else {
    setHint("Loading hand tracking…");
  }

  requestAnimationFrame(loop);

  if (!demo) {
    await modelPromise;
    if (!landmarker) return;
    if (!syntheticFeed && typeof video.requestVideoFrameCallback === "function") {
      try {
        video.requestVideoFrameCallback(onVideoFrame);
        useVideoFrameCallback = true;
      } catch {}
    }
    setHint(HINT_TEXT);
  }
}

function detectFrame(now) {
  if (!landmarker || video.readyState < 2 || !video.videoWidth) return;
  syncCanvasSize();
  const ts = Math.max(lastDetectTs + 1, Math.round(now));
  lastDetectTs = ts;
  lastDetectionAt = now;
  try {
    const result = landmarker.detectForVideo(video, ts);
    updatePoints(result, now);
  } catch {
    fallbackToCpuLandmarker();
  }
}

function onVideoFrame(now, metadata) {
  try {
    if (landmarker && video.readyState >= 2) {
      lastVideoTime = metadata?.mediaTime ?? lastVideoTime;
      detectFrame(now);
    }
  } finally {
    try {
      video.requestVideoFrameCallback(onVideoFrame);
    } catch {
      useVideoFrameCallback = false;
    }
  }
}

function syncCanvasSize() {
  const w = syntheticFeed ? syntheticFeed.canvas.width : video.videoWidth;
  const h = syntheticFeed ? syntheticFeed.canvas.height : video.videoHeight;
  if (!w || !h) return;
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  layout();
  if (demo) setupDemoQuad();
  else {
    slots.fill(null);
    lastQuad = null;
  }
}

function layout() {
  const wSrc = syntheticFeed ? syntheticFeed.canvas.width : video.videoWidth;
  const hSrc = syntheticFeed ? syntheticFeed.canvas.height : video.videoHeight;
  const ar = wSrc / hSrc || 16 / 9;
  const w = Math.min(window.innerWidth, window.innerHeight * ar);
  stage.style.width = `${w}px`;
  stage.style.height = `${w / ar}px`;
}

function loop(now) {
  const dt = lastTick ? Math.min(now - lastTick, 100) : 16.7;
  lastTick = now;
  animTime += dt / 1000;

  fpsFrames++;
  if (!fpsSince) fpsSince = now;
  if (now - fpsSince >= 500) {
    fpsEl.textContent = `${Math.round((fpsFrames * 1000) / (now - fpsSince))} fps`;
    fpsFrames = 0;
    fpsSince = now;
  }

  if (syntheticFeed) {
    syntheticFeed.render(animTime);
    draw(animTime);
    if (recording) compositeFrame();
  } else if (video.readyState >= 2) {
    syncCanvasSize();
    if (
      landmarker &&
      ((!useVideoFrameCallback && video.currentTime !== lastVideoTime) ||
        now - lastDetectionAt > 250)
    ) {
      lastVideoTime = video.currentTime;
      detectFrame(now);
    }
    draw(animTime);
    if (recording) compositeFrame();
  }
  requestAnimationFrame(loop);
}

function updatePoints(result, now) {
  if (demo || !canvas.width || !canvas.height) return;
  const dt = lastStamp ? Math.min(now - lastStamp, 100) : 16.7;
  lastStamp = now;

  const raw = [];
  const hands = result.landmarks || [];
  const gestureHands = [];
  for (let h = 0; h < hands.length; h++) {
    const hand = hands[h];
    gestureHands.push({
      key: handKey(result, h),
      points: toCanvasPoints(hand),
      world: result.worldLandmarks?.[h],
    });
    if (h < 2) {
      for (const idx of TIP_INDICES) {
        const lm = hand[idx];
        if (!lm) continue;
        raw.push({
          x: (mirrored ? 1 - lm.x : lm.x) * canvas.width,
          y: lm.y * canvas.height,
        });
      }
    }
  }

  visibleTips = raw;
  applyGestureEvents(gestures.update(gestureHands, now, { width: canvas.width }));

  // Keep the framed quad locked steady while a hand pinches to cycle effects
  if (gestures.getActivePinches().length > 0 && slots.every(Boolean)) {
    lostSince = 0;
    targetAlpha = 1;
    return;
  }

  if (raw.length === 4) {
    lostSince = 0;
    targetAlpha = 1;
    const baseAlpha = smoothAlpha(settings.smoothing, dt);
    const ordered = matchSlots(slots, raw);
    ordered.forEach((p, i) => {
      const s = slots[i];
      if (!s) {
        slots[i] = { x: p.x, y: p.y };
      } else {
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        // Subtle velocity deadzone reduces micro-shimmer when hands are held steady
        const alpha = d < 4 ? baseAlpha * 0.45 : baseAlpha;
        s.x += (p.x - s.x) * alpha;
        s.y += (p.y - s.y) * alpha;
      }
    });
    lastQuad = slots.map((s) => ({ x: s.x, y: s.y }));
    return;
  }

  if (!lostSince) lostSince = now;
  if (now - lostSince > LOST_GRACE_MS) {
    targetAlpha = 0;
    slots.fill(null);
    lastQuad = null;
    lostSince = 0;
    setHint(
      hands.length === 1
        ? "1 hand detected · show your second hand to draw the frame"
        : HINT_TEXT
    );
  }
}

function handKey(result, i) {
  const handedness = result.handednesses || result.handedness;
  const label = handedness?.[i]?.[0]?.categoryName;
  return label || `hand-${i}`;
}

function toCanvasPoints(hand) {
  return hand.map((lm) => ({
    x: (mirrored ? 1 - lm.x : lm.x) * canvas.width,
    y: lm.y * canvas.height,
  }));
}

function applyGestureEvents(events) {
  for (const e of events) {
    if (e.type === "cycle") {
      cycleEffect(e.dir ?? 1);
      if (Number.isFinite(e.x) && Number.isFinite(e.y)) {
        pinchPulses.push({ x: e.x, y: e.y, start: performance.now(), dir: e.dir ?? 1 });
      }
    }
  }
}

function drawPinchFeedback(now) {
  const active = gestures.getActivePinches();
  for (const p of active) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(180, 120, 255, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "rgba(180, 120, 255, 0.9)";
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();
  }

  for (let i = pinchPulses.length - 1; i >= 0; i--) {
    const pulse = pinchPulses[i];
    const age = (now - pulse.start) / 380;
    if (age >= 1) {
      pinchPulses.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = 1 - age;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, 14 + age * 36, 0, Math.PI * 2);
    ctx.strokeStyle = pulse.dir < 0 ? "#5ce1e6" : "#b478ff";
    ctx.lineWidth = 3 * (1 - age * 0.5);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCornerBrackets(pts) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const d1 = Math.hypot(prev.x - curr.x, prev.y - curr.y) || 1;
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y) || 1;
    const len1 = Math.min(28, d1 * 0.28);
    const len2 = Math.min(28, d2 * 0.28);
    ctx.moveTo(curr.x + ((prev.x - curr.x) / d1) * len1, curr.y + ((prev.y - curr.y) / d1) * len1);
    ctx.lineTo(curr.x, curr.y);
    ctx.lineTo(curr.x + ((next.x - curr.x) / d2) * len2, curr.y + ((next.y - curr.y) / d2) * len2);
  }
  ctx.stroke();
}

function drawFrameBorder(pts, path, w, h) {
  const style = settings.frameStyle || "glow";
  ctx.save();
  ctx.globalAlpha = quadAlpha;

  if (style === "brackets") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 1.25;
    ctx.stroke(path);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(180, 120, 255, 0.85)";
    ctx.shadowBlur = 16;
    drawCornerBrackets(pts);
  } else if (style === "cyber") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#00eaff");
    grad.addColorStop(0.5, "#8b5cf6");
    grad.addColorStop(1, "#ff2a85");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = "rgba(0, 234, 255, 0.85)";
    ctx.shadowBlur = 20;
    ctx.stroke(path);

    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    drawCornerBrackets(pts);
  } else if (style === "clean") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
    ctx.lineWidth = 1.75;
    ctx.stroke(path);
  } else {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    ctx.lineWidth = 3;
    ctx.shadowColor = "rgba(180, 120, 255, 0.9)";
    ctx.shadowBlur = 24;
    ctx.stroke(path);
  }

  const dotR = style === "clean" ? 3.5 : 4.5;
  for (const p of pts) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.shadowBlur = style === "clean" ? 4 : 14;
    ctx.fill();
  }
  ctx.restore();
}

function draw(t) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (syntheticFeed) {
    ctx.save();
    drawVideo(ctx, syntheticFeed.canvas, canvas.width, canvas.height, mirrored);
    ctx.restore();
  }

  quadAlpha += (targetAlpha - quadAlpha) * 0.14;

  if (quadAlpha < 0.01) {
    hint.style.opacity = "1";
    if (!demo && visibleTips.length) {
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "rgba(180, 120, 255, 0.95)";
      ctx.shadowBlur = 16;
      for (const p of visibleTips) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    drawPinchFeedback(performance.now());
    return;
  }
  hint.style.opacity = demo ? "0.65" : String(Math.max(0, 1 - quadAlpha * 1.6));

  const source = slots.every(Boolean) ? slots : lastQuad;
  if (!source) return;
  const pts = sortClockwise(source);

  const path = new Path2D();
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
  path.closePath();

  const dim = Number(settings.backdropDim) || 0;
  if (dim > 0.01) {
    const dimPath = new Path2D();
    dimPath.rect(0, 0, canvas.width, canvas.height);
    dimPath.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) dimPath.lineTo(pts[i].x, pts[i].y);
    dimPath.closePath();
    ctx.save();
    ctx.fillStyle = `rgba(6, 4, 14, ${(dim * quadAlpha).toFixed(3)})`;
    ctx.fill(dimPath, "evenodd");
    ctx.restore();
  }

  const w = canvas.width;
  const h = canvas.height;
  const frameCanvas = transition ? renderTransitionBuffer(w, h, t) : renderLiveBuffer(w, h, t);

  ctx.save();
  ctx.globalAlpha = quadAlpha;
  ctx.clip(path);
  ctx.drawImage(frameCanvas, 0, 0);
  ctx.restore();

  drawFrameBorder(pts, path, w, h);
  drawPinchFeedback(performance.now());
}

function renderLiveBuffer(w, h, t) {
  const target = prepareCanvas(fxLive, w, h);
  renderEffect(effect, target, w, h, t);
  drawSheen(target, w, h, t);
  return fxLive;
}

function renderTransitionBuffer(w, h, t) {
  const raw = transitionMs
    ? Math.min(1, (performance.now() - transition.start) / transitionMs)
    : 1;
  const p = raw * raw * (3 - 2 * raw);

  if (!transition.snap || fxA.width !== w || fxA.height !== h) {
    renderEffect(transition.from, prepareCanvas(fxA, w, h), w, h, t);
    transition.snap = true;
  }
  renderEffect(effect, prepareCanvas(fxB, w, h), w, h, t);

  const mixCtx = prepareCanvas(fxMix, w, h);
  mixCtx.save();
  mixCtx.setTransform(1, 0, 0, 1, 0, 0);
  mixCtx.globalAlpha = 1;
  mixCtx.globalCompositeOperation = "source-over";
  mixCtx.clearRect(0, 0, w, h);
  mixCtx.drawImage(fxA, 0, 0);
  mixCtx.globalAlpha = p;
  mixCtx.drawImage(fxB, 0, 0);
  mixCtx.restore();
  drawSheen(mixCtx, w, h, t);

  if (raw >= 1) transition = null;
  return fxMix;
}

function prepareCanvas(c, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c.getContext("2d");
}

function renderEffect(idx, target, w, h, t) {
  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalAlpha = 1;
  target.globalCompositeOperation = "source-over";
  target.filter = "none";
  target.clearRect(0, 0, w, h);
  EFFECTS[idx].draw({
    ctx: target,
    w,
    h,
    t,
    scale: params.scale,
    phase: params.phase,
    video: getSourceElement(),
    mirrored,
    getBuffer,
  });
  target.restore();
}

function cycleEffect(dir = 1) {
  selectEffect((effect + dir + EFFECTS.length) % EFFECTS.length);
}

function selectEffect(i) {
  if (i === effect) return;
  transition = { from: effect, start: performance.now() };
  effect = i;
  resetBuffers();
  updateHud();
}

function buildCarousel() {
  EFFECTS.forEach((fx, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "carousel-dot";
    dot.title = fx.name;
    dot.setAttribute("role", "tab");
    dot.setAttribute("aria-label", `Select ${fx.name}`);
    dot.addEventListener("click", () => selectEffect(i));
    carousel.appendChild(dot);
  });
}

function updateHud() {
  effectName.textContent = EFFECTS[effect].name;
  [...carousel.children].forEach((dot, i) => {
    const isActive = i === effect;
    dot.classList.toggle("active", isActive);
    dot.setAttribute("aria-selected", String(isActive));
  });
}

function compositeFrame() {
  const w = canvas.width;
  const h = canvas.height;
  if (recCanvas.width !== w || recCanvas.height !== h) {
    recCanvas.width = w;
    recCanvas.height = h;
  }
  recCtx.save();
  recCtx.setTransform(1, 0, 0, 1, 0, 0);
  recCtx.globalAlpha = 1;
  recCtx.globalCompositeOperation = "source-over";
  recCtx.clearRect(0, 0, w, h);
  if (!syntheticFeed) {
    drawVideo(recCtx, video, w, h, mirrored);
  }
  recCtx.drawImage(canvas, 0, 0);
  recCtx.restore();
  return recCanvas;
}

function triggerShutterFlash() {
  flashEl.classList.add("active");
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      flashEl.classList.remove("active");
    });
  });
  playTone(880, 0.04, 0.05);
  setTimeout(() => playTone(660, 0.05, 0.04), 35);
}

function cancelCountdown() {
  if (!countdownTimer) return;
  clearInterval(countdownTimer);
  countdownTimer = 0;
  countdownValue = 0;
  countdownEl.hidden = true;
  btnTimer.classList.remove("active");
}

function startCountdown(seconds = 3) {
  if (!hasLiveSource()) return;
  if (!snapModal.hidden) closeSnapModal();
  if (countdownTimer) {
    cancelCountdown();
    return;
  }
  countdownValue = seconds;
  countdownEl.textContent = String(countdownValue);
  countdownEl.hidden = false;
  btnTimer.classList.add("active");
  playTone(520, 0.05, 0.04);

  countdownTimer = setInterval(() => {
    countdownValue--;
    if (countdownValue <= 0) {
      cancelCountdown();
      takeScreenshot();
      return;
    }
    countdownEl.textContent = String(countdownValue);
    playTone(520, 0.05, 0.04);
  }, 1000);
}

function takeScreenshot() {
  if (!hasLiveSource()) return;
  cancelCountdown();
  triggerShutterFlash();

  const src = compositeFrame();
  const snapCanvas = document.createElement("canvas");
  snapCanvas.width = src.width;
  snapCanvas.height = src.height;
  snapCanvas.getContext("2d").drawImage(src, 0, 0);

  const item = {
    id: Date.now(),
    canvas: snapCanvas,
    thumbUrl: snapCanvas.toDataURL("image/jpeg", 0.72),
    effectName: EFFECTS[effect].name,
    timestamp: new Date(),
  };
  snaps.unshift(item);
  if (snaps.length > 12) snaps.pop();

  btnGallery.hidden = false;
  btnGallery.textContent = `Snaps (${snaps.length})`;
  openSnapModal(0);
}

function renderActiveSnap() {
  const item = snaps[activeSnapIndex];
  if (!item) return;
  renderStyledSnap({
    sourceCanvas: item.canvas,
    ratio: snapOptions.ratio,
    style: snapOptions.style,
    effectName: item.effectName,
    showStamp: snapOptions.showStamp,
    timestamp: item.timestamp,
    targetCanvas: snapPreview,
  });
  snapMeta.textContent = `${item.effectName} · ${snapPreview.width}×${snapPreview.height}`;
}

function renderSnapStrip() {
  snapStrip.innerHTML = "";
  snapStrip.hidden = snaps.length <= 1;
  if (snaps.length <= 1) return;
  snaps.forEach((item, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "snap-thumb" + (i === activeSnapIndex ? " active" : "");
    btn.title = `${item.effectName}`;
    const img = document.createElement("img");
    img.src = item.thumbUrl;
    img.alt = item.effectName;
    btn.appendChild(img);
    btn.addEventListener("click", () => {
      activeSnapIndex = i;
      renderSnapStrip();
      renderActiveSnap();
    });
    snapStrip.appendChild(btn);
  });
}

function syncSnapControls() {
  for (const b of snapStylePills.querySelectorAll("button")) {
    b.classList.toggle("active", b.dataset.style === snapOptions.style);
  }
  for (const b of snapRatioPills.querySelectorAll("button")) {
    b.classList.toggle("active", b.dataset.ratio === snapOptions.ratio);
  }
  snapStamp.checked = snapOptions.showStamp;
}

function openSnapModal(index = 0) {
  if (!snaps.length) return;
  activeSnapIndex = Math.max(0, Math.min(snaps.length - 1, index));
  toggleSettings(false);
  syncSnapControls();
  renderSnapStrip();
  renderActiveSnap();
  snapModal.hidden = false;
}

function closeSnapModal() {
  snapModal.hidden = true;
}

function downloadActiveSnap() {
  const item = snaps[activeSnapIndex];
  if (!item) return;
  renderActiveSnap();
  const link = document.createElement("a");
  link.download = `finger-frame-${item.effectName.toLowerCase()}-${item.id}.png`;
  link.href = snapPreview.toDataURL("image/png");
  link.click();
  showToast("PNG downloaded");
}

async function copyActiveSnap() {
  const item = snaps[activeSnapIndex];
  if (!item) return;
  renderActiveSnap();
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    showToast("Clipboard copy not supported here — use Download");
    return;
  }
  try {
    const blob = await new Promise((resolve) =>
      snapPreview.toBlob(resolve, "image/png")
    );
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    showToast("Snap copied to clipboard");
  } catch {
    showToast("Clipboard blocked — use Download PNG");
  }
}

function toggleRecording() {
  if (recording) {
    recorder?.stop();
    return;
  }
  if (!hasLiveSource()) return;
  if (typeof MediaRecorder === "undefined" || !recCanvas.captureStream) {
    showToast("Recording is not supported in this browser");
    return;
  }
  compositeFrame();
  const stream = recCanvas.captureStream(30);
  const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const mime = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  try {
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  } catch {
    showToast("Recording could not start");
    return;
  }
  recChunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) recChunks.push(e.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(recChunks, { type: mime || "video/webm" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = `finger-frame-${Date.now()}.webm`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    stream.getTracks().forEach((track) => track.stop());
    recorder = null;
    recording = false;
    recBadge.hidden = true;
    btnRec.classList.remove("active");
    showToast("Recording saved");
  };
  recorder.start();
  recording = true;
  recBadge.hidden = false;
  btnRec.classList.add("active");
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else stage.requestFullscreen?.();
}

function toggleFps() {
  settings.showFps = !settings.showFps;
  commitSettings();
}

function toggleSettings(force) {
  const show = force ?? settingsPanel.hidden;
  settingsPanel.hidden = !show;
  btnSettings.classList.toggle("active", show);
}

window.addEventListener("keydown", (e) => {
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (!snapModal.hidden) {
    if (e.key === "Escape" || e.key === " ") {
      closeSnapModal();
      e.preventDefault();
    } else if (e.key === "Enter") {
      downloadActiveSnap();
      e.preventDefault();
    }
    return;
  }

  const key = e.key;
  if (key >= "0" && key <= "9") {
    selectEffect(key === "0" ? 9 : Number(key) - 1);
    e.preventDefault();
    return;
  }

  if (key === " ") {
    startCountdown(3);
    e.preventDefault();
    return;
  }

  switch (key.toLowerCase()) {
    case "g":
      cycleEffect();
      break;
    case "[":
    case "arrowleft":
      cycleEffect(-1);
      break;
    case "]":
    case "arrowright":
      cycleEffect(1);
      break;
    case "s":
      takeScreenshot();
      break;
    case "r":
      toggleRecording();
      break;
    case "f":
      toggleFullscreen();
      break;
    case "i":
      toggleFps();
      break;
    case "p":
      toggleSettings();
      break;
    case "escape":
      cancelCountdown();
      toggleSettings(false);
      break;
    default:
      return;
  }
  e.preventDefault();
});

btnPrev.addEventListener("click", () => cycleEffect(-1));
btnNext.addEventListener("click", () => cycleEffect(1));
btnShot.addEventListener("click", takeScreenshot);
btnTimer.addEventListener("click", () => startCountdown(3));
btnGallery.addEventListener("click", () => openSnapModal(0));
btnRec.addEventListener("click", toggleRecording);
btnFs.addEventListener("click", toggleFullscreen);
btnSettings.addEventListener("click", () => toggleSettings());
settingsClose.addEventListener("click", () => toggleSettings(false));
settingsReset.addEventListener("click", () => {
  Object.assign(settings, SETTINGS_DEFAULTS);
  commitSettings();
  showToast("Settings reset");
});

setFrameStyle.addEventListener("change", () => {
  settings.frameStyle = setFrameStyle.value;
  commitSettings();
});
setDim.addEventListener("input", () => {
  settings.backdropDim = Number(setDim.value);
  commitSettings();
});
setSmooth.addEventListener("input", () => {
  settings.smoothing = Number(setSmooth.value);
  commitSettings();
});
setPinch.addEventListener("input", () => {
  settings.pinch = Number(setPinch.value);
  commitSettings();
});
setScale.addEventListener("input", () => {
  settings.scale = Number(setScale.value);
  commitSettings();
});
setTransition.addEventListener("input", () => {
  settings.transitionMs = Number(setTransition.value);
  commitSettings();
});
setMirror.addEventListener("change", () => {
  settings.mirror = setMirror.checked;
  commitSettings();
});
setFps.addEventListener("change", () => {
  settings.showFps = setFps.checked;
  commitSettings();
});

snapClose.addEventListener("click", closeSnapModal);
snapRetake.addEventListener("click", closeSnapModal);
snapDownload.addEventListener("click", downloadActiveSnap);
snapCopy.addEventListener("click", copyActiveSnap);
snapStamp.addEventListener("change", () => {
  snapOptions.showStamp = snapStamp.checked;
  renderActiveSnap();
});
snapStylePills.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-style]");
  if (!btn) return;
  snapOptions.style = btn.dataset.style;
  syncSnapControls();
  renderActiveSnap();
});
snapRatioPills.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-ratio]");
  if (!btn) return;
  snapOptions.ratio = btn.dataset.ratio;
  syncSnapControls();
  renderActiveSnap();
});
snapModal.addEventListener("click", (e) => {
  if (e.target === snapModal) closeSnapModal();
});

function applyEffectParam() {
  const fx = new URLSearchParams(location.search).get("effect");
  if (fx == null) return;
  const want = fx.toLowerCase();
  const idx = EFFECTS.findIndex(
    (e) => e.id.toLowerCase() === want || e.name.toLowerCase() === want
  );
  if (idx >= 0) effect = idx;
}

buildCarousel();
applyEffectParam();
updateHud();
init();
