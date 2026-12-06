/**
 * Computes a cover-crop source rectangle centered on an optional focus point (normalized 0..1).
 * @param {number} srcW
 * @param {number} srcH
 * @param {number} targetAspect
 * @param {{ x: number, y: number } | null} [focusNorm]
 */
export function computeCropRect(srcW, srcH, targetAspect, focusNorm = null) {
  if (!targetAspect || targetAspect <= 0) {
    return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  }
  const srcAspect = srcW / srcH;
  let sw = srcW;
  let sh = srcH;
  if (srcAspect > targetAspect) {
    sw = Math.round(srcH * targetAspect);
  } else if (srcAspect < targetAspect) {
    sh = Math.round(srcW / targetAspect);
  }
  const fx = focusNorm ? Math.min(1, Math.max(0, focusNorm.x)) : 0.5;
  const fy = focusNorm ? Math.min(1, Math.max(0, focusNorm.y)) : 0.5;
  const maxX = Math.max(0, srcW - sw);
  const maxY = Math.max(0, srcH - sh);
  const sx = Math.round(Math.min(maxX, Math.max(0, fx * srcW - sw / 2)));
  const sy = Math.round(Math.min(maxY, Math.max(0, fy * srcH - sh / 2)));
  return { sx, sy, sw, sh };
}

export const SNAP_RATIOS = {
  full: { label: "Full", aspect: null },
  portrait: { label: "4:5", aspect: 4 / 5 },
  square: { label: "1:1", aspect: 1 },
  story: { label: "9:16", aspect: 9 / 16 },
};

export const SNAP_STYLES = {
  clean: { label: "Clean" },
  polaroid: { label: "Polaroid" },
  cinema: { label: "Cinema" },
};

/**
 * Renders an aesthetic snap onto an offscreen canvas with optional ratio crop, border frame, and stamp.
 */
export function renderStyledSnap({
  sourceCanvas,
  ratio = "full",
  style = "polaroid",
  effectName = "Vaporwave",
  showStamp = true,
  timestamp = new Date(),
  targetCanvas = null,
}) {
  const srcW = sourceCanvas.width || 1280;
  const srcH = sourceCanvas.height || 720;
  const ratioDef = SNAP_RATIOS[ratio] || SNAP_RATIOS.full;
  const crop = computeCropRect(srcW, srcH, ratioDef.aspect);

  const outScale = Math.min(1.5, Math.max(1, 1080 / Math.min(crop.sw, crop.sh)));
  const innerW = Math.round(crop.sw * outScale);
  const innerH = Math.round(crop.sh * outScale);

  const padSide =
    style === "polaroid"
      ? Math.round(innerW * 0.055)
      : style === "cinema"
        ? Math.round(innerW * 0.04)
        : 0;
  const padTop =
    style === "polaroid"
      ? Math.round(innerW * 0.055)
      : style === "cinema"
        ? Math.round(innerW * 0.045)
        : 0;
  const padBottom =
    style === "polaroid"
      ? Math.round(innerW * 0.16)
      : style === "cinema"
        ? Math.round(innerW * 0.095)
        : 0;

  const outW = innerW + padSide * 2;
  const outH = innerH + padTop + padBottom;
  const out = targetCanvas || document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d");

  if (style === "polaroid") {
    const paperGrad = ctx.createLinearGradient(0, 0, outW, outH);
    paperGrad.addColorStop(0, "#f7f3eb");
    paperGrad.addColorStop(1, "#ece5d8");
    ctx.fillStyle = paperGrad;
    ctx.fillRect(0, 0, outW, outH);

    // Subtle paper grain
    ctx.fillStyle = "rgba(80, 65, 45, 0.025)";
    for (let i = 0; i < 650; i++) {
      const gx = ((i * 2654435761) % outW);
      const gy = ((i * 2246822519) % outH);
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Photo recess shadow
    ctx.save();
    ctx.shadowColor = "rgba(30, 20, 10, 0.16)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = "#111";
    ctx.fillRect(padSide, padTop, innerW, innerH);
    ctx.restore();
  } else if (style === "cinema") {
    const bg = ctx.createLinearGradient(0, 0, 0, outH);
    bg.addColorStop(0, "#0b0912");
    bg.addColorStop(1, "#141020");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.save();
  if (style === "cinema") {
    ctx.beginPath();
    ctx.roundRect(padSide, padTop, innerW, innerH, Math.round(innerW * 0.012));
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    sourceCanvas,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    padSide,
    padTop,
    innerW,
    innerH
  );

  // Subtle filmic inner vignette
  const vig = ctx.createRadialGradient(
    padSide + innerW / 2,
    padTop + innerH / 2,
    Math.min(innerW, innerH) * 0.35,
    padSide + innerW / 2,
    padTop + innerH / 2,
    Math.hypot(innerW, innerH) * 0.62
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(8, 6, 16, 0.22)");
  ctx.fillStyle = vig;
  ctx.fillRect(padSide, padTop, innerW, innerH);
  ctx.restore();

  if (style === "cinema") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(padSide, padTop, innerW, innerH, Math.round(innerW * 0.012));
    ctx.stroke();
  }

  if (showStamp) {
    const hh = String(timestamp.getHours()).padStart(2, "0");
    const mm = String(timestamp.getMinutes()).padStart(2, "0");
    const dateStr = timestamp.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });

    if (style === "polaroid") {
      const fontSize = Math.max(18, Math.round(innerW * 0.03));
      ctx.fillStyle = "#2b2623";
      ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(
        `Finger Frame · ${effectName}`,
        padSide + 4,
        padTop + innerH + padBottom * 0.52
      );
      ctx.fillStyle = "rgba(43, 38, 35, 0.56)";
      ctx.font = `500 ${Math.round(fontSize * 0.78)}px ui-monospace, monospace`;
      ctx.textAlign = "right";
      ctx.fillText(
        `${dateStr.toUpperCase()} · ${hh}:${mm}`,
        padSide + innerW - 4,
        padTop + innerH + padBottom * 0.52
      );
    } else if (style === "cinema") {
      const fontSize = Math.max(14, Math.round(innerW * 0.022));
      ctx.fillStyle = "rgba(245, 242, 255, 0.88)";
      ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(
        `FINGER FRAME // ${effectName.toUpperCase()}`,
        padSide + 4,
        padTop + innerH + padBottom * 0.52
      );
      ctx.fillStyle = "rgba(203, 182, 255, 0.7)";
      ctx.textAlign = "right";
      ctx.fillText(
        `${dateStr.toUpperCase()} · ${hh}:${mm}`,
        padSide + innerW - 4,
        padTop + innerH + padBottom * 0.52
      );
    } else {
      const fontSize = Math.max(13, Math.round(innerW * 0.019));
      const label = `FINGER FRAME · ${effectName.toUpperCase()}`;
      ctx.save();
      ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
      const metrics = ctx.measureText(label);
      const pillW = metrics.width + fontSize * 1.4;
      const pillH = fontSize * 2;
      const px = innerW - pillW - Math.round(innerW * 0.025);
      const py = innerH - pillH - Math.round(innerH * 0.03);
      ctx.fillStyle = "rgba(10, 8, 20, 0.52)";
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px + pillW / 2, py + pillH / 2);
      ctx.restore();
    }
  }

  return out;
}
