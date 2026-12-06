# Finger Frame

Point four fingertips — the thumb and index finger of each hand — to draw a floating portal window in mid-air and render live visual effects only inside your hands. Everything outside the frame stays untouched (with optional ambient backdrop dimming and viewfinder styles for clean, share-ready snaps).

**Live Demo (GitHub Pages):** https://shreyasMH26.github.io/finger-frame/ (or append `?demo` to preview without hands)

Built with plain ES-module JavaScript, [MediaPipe HandLandmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), and Canvas 2D — zero frameworks and zero build steps.

## Quick Start

```bash
python3 -m http.server 4321
```

Open `http://localhost:4321` in a modern Chromium browser (Chrome or Edge), allow camera access, and hold up both hands with thumbs and index fingers extended.

### Demo Mode

Append `?demo` to preview all 12 effects on a floating frame without needing hands in view (falls back to a procedural studio preview if no camera is attached). Combine with `?effect=<name>` to start on a specific effect, e.g.:

`http://localhost:4321/?demo&effect=anime`

## Taking Aesthetic Snaps

- Press **`Space`** or click **`3s`** for a hands-free **3-2-1 countdown snap** so you can pose with both hands in frame.
- Press **`S`** or click **`Snap`** for an instant capture.
- Every snap opens **Snap Studio**, where you can:
  - Choose a card frame: **Polaroid**, **Cinema**, or **Clean**
  - Crop to **Full**, **4:5**, **1:1**, or **9:16**
  - Toggle the **`FINGER FRAME · <EFFECT>`** stamp
  - Browse recent snaps from your session strip, **Copy** to clipboard, or **Download PNG**

## Controls

| Control | Action |
| --- | --- |
| `Space` / **3s** | 3-second hands-free countdown snap |
| `S` / **Snap** | Instant snap + open Snap Studio |
| `G`, `]`, `→`, `›` | Next effect |
| `[`, `←`, `‹` | Previous effect |
| `1`–`9`, `0` | Select effect 1–10 directly |
| Air-pinch on left half | Previous effect |
| Air-pinch on right half | Next effect |
| `R` / **Rec** | Start / stop WebM video recording |
| `F` / **Full** | Toggle fullscreen |
| `I` | Toggle FPS overlay |
| `P` / **Settings** | Open Studio Settings (Frame style, Backdrop dim, Smoothing, Pinch, Scale, Transition, Mirror) |
| `Esc` | Cancel countdown / close Snap Studio or Settings |

## 12 Live Effects

Vaporwave · X-Ray · Pixel · Thermal · Glitch · Halftone · Sketch · Neon · Kaleidoscope · Infrared · ASCII · Anime

## Testing

```bash
npm test
```
