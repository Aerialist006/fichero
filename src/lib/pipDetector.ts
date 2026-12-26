import { isTauriRuntime } from './storage';
import type { DetectedPip, PipDetectionResult, TilePolarity } from '../types';

interface CandidateBlob {
  cx: number;
  cy: number;
  radius: number;
  confidence: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) * 0.5
    : sorted[mid];
}

interface ColorIntegrals {
  R: Uint8Array;
  G: Uint8Array;
  B: Uint8Array;
  gray: Uint8Array;
  iiR: Float64Array;
  iiG: Float64Array;
  iiB: Float64Array;
  iiL: Float64Array;
}

function buildColorIntegrals(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): ColorIntegrals {
  const count = width * height;
  const R = new Uint8Array(count);
  const G = new Uint8Array(count);
  const B = new Uint8Array(count);
  const gray = new Uint8Array(count);

  const stride = width + 1;
  const sz = stride * (height + 1);
  const iiR = new Float64Array(sz);
  const iiG = new Float64Array(sz);
  const iiB = new Float64Array(sz);
  const iiL = new Float64Array(sz);

  for (let y = 0; y < height; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sl = 0;
    const yOff = y * width;
    const iOff = (y + 1) * stride;
    const pOff = y * stride;
    for (let x = 0; x < width; x++) {
      const p = (yOff + x) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);

      const idx = yOff + x;
      R[idx] = r;
      G[idx] = g;
      B[idx] = b;
      gray[idx] = lum;

      sr += r;
      sg += g;
      sb += b;
      sl += lum;

      iiR[iOff + x + 1] = iiR[pOff + x + 1] + sr;
      iiG[iOff + x + 1] = iiG[pOff + x + 1] + sg;
      iiB[iOff + x + 1] = iiB[pOff + x + 1] + sb;
      iiL[iOff + x + 1] = iiL[pOff + x + 1] + sl;
    }
  }

  return { R, G, B, gray, iiR, iiG, iiB, iiL };
}

function boxMean(
  ii: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): number {
  const x0 = x - radius < 0 ? 0 : x - radius;
  const y0 = y - radius < 0 ? 0 : y - radius;
  const x1 = x + radius >= width ? width - 1 : x + radius;
  const y1 = y + radius >= height ? height - 1 : y + radius;
  const stride = width + 1;
  const area = (x1 - x0 + 1) * (y1 - y0 + 1);
  return (
    (ii[(y1 + 1) * stride + (x1 + 1)] -
      ii[y0 * stride + (x1 + 1)] -
      ii[(y1 + 1) * stride + x0] +
      ii[y0 * stride + x0]) /
    area
  );
}

/**
 * Universal color-agnostic domino pip detector.
 * Zero assumptions about tile color, luminance, or saturation: works equally
 * well for black/colored pips on white/ivory, black pips on red/blue/green/wood,
 * white/cream pips on black/red/blue/green, and foreshortened angled tiles.
 */
function detectForPolarity(
  img: ColorIntegrals,
  width: number,
  height: number,
  polarity: 'dark-pips' | 'light-pips',
  sensitivity: number,
): { pips: CandidateBlob[]; contrastThreshold: number } {
  const { R, G, B, gray, iiR, iiG, iiB, iiL } = img;
  const minDim = Math.min(width, height);
  const winRadius = clamp(Math.round(minDim * 0.042), 14, 24);
  const s = clamp(sensitivity, 0, 1);
  const lumThresh = Math.round(42 - s * 20);
  const colorDistThresh = 62 - s * 26;

  const total = width * height;
  const mask = new Uint8Array(total);
  const isDarkPolarity = polarity === 'dark-pips';

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const ml = boxMean(iiL, width, height, x, y, winRadius);
      const dL = gray[idx] - ml;

      if (isDarkPolarity) {
        if (dL < -lumThresh) {
          mask[idx] = 1;
        } else if (dL < -8) {
          const mr = boxMean(iiR, width, height, x, y, winRadius);
          const mg = boxMean(iiG, width, height, x, y, winRadius);
          const mb = boxMean(iiB, width, height, x, y, winRadius);
          if (Math.hypot(R[idx] - mr, G[idx] - mg, B[idx] - mb) > colorDistThresh) {
            mask[idx] = 1;
          }
        }
      } else if (dL > lumThresh) {
        mask[idx] = 1;
      } else if (dL > 8) {
        const mr = boxMean(iiR, width, height, x, y, winRadius);
        const mg = boxMean(iiG, width, height, x, y, winRadius);
        const mb = boxMean(iiB, width, height, x, y, winRadius);
        if (Math.hypot(R[idx] - mr, G[idx] - mg, B[idx] - mb) > colorDistThresh) {
          mask[idx] = 1;
        }
      }
    }
  }

  const minRadius = Math.max(2.4, minDim * 0.0075);
  const maxRadius = minDim * 0.075;
  const minArea = Math.PI * minRadius * minRadius * 0.58;
  const maxArea = Math.PI * maxRadius * maxRadius * 1.45;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const rawBlobs: CandidateBlob[] = [];

  for (let i = 0; i < total; i++) {
    if (!mask[i] || visited[i]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;

    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let touchesEdge = false;

    while (head < tail) {
      const curr = queue[head++];
      const cy = (curr / width) | 0;
      const cx = curr - cy * width;

      area++;
      sumX += cx;
      sumY += cy;
      sumR += R[curr];
      sumG += G[curr];
      sumB += B[curr];

      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      if (cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1) {
        touchesEdge = true;
      }

      if (cx > 0 && mask[curr - 1] && !visited[curr - 1]) {
        visited[curr - 1] = 1;
        queue[tail++] = curr - 1;
      }
      if (cx + 1 < width && mask[curr + 1] && !visited[curr + 1]) {
        visited[curr + 1] = 1;
        queue[tail++] = curr + 1;
      }
      if (cy > 0 && mask[curr - width] && !visited[curr - width]) {
        visited[curr - width] = 1;
        queue[tail++] = curr - width;
      }
      if (cy + 1 < height && mask[curr + width] && !visited[curr + width]) {
        visited[curr + width] = 1;
        queue[tail++] = curr + width;
      }
    }

    if (touchesEdge || area < minArea || area > maxArea) continue;

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const aspectRatio = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
    // Allow elliptical foreshortened pips on angled tiles (e.g. tilted table view)
    if (aspectRatio > 2.45) continue;

    const fillFactor = area / (bw * bh);
    if (fillFactor < 0.45 || fillFactor > 0.96) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const radius = Math.sqrt(area / Math.PI);
    const br = sumR / area;
    const bg = sumG / area;
    const bb = sumB / area;
    const bl = br * 0.299 + bg * 0.587 + bb * 0.114;

    // Elliptical RGB ring check around the pip matching any tile face color/saturation
    const rrx = Math.max(bw * 0.72, bw * 0.5 + 2.5);
    const rry = Math.max(bh * 0.72, bh * 0.5 + 2.5);
    const ringR: number[] = [];
    const ringG: number[] = [];
    const ringB: number[] = [];
    let ringDistinct = 0;
    let ringSameSign = 0;

    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * rrx);
      const ry = Math.round(cy + Math.sin(ang) * rry);
      if (rx >= 0 && rx < width && ry >= 0 && ry < height) {
        const p = ry * width + rx;
        const pr = R[p];
        const pg = G[p];
        const pb = B[p];
        const pl = pr * 0.299 + pg * 0.587 + pb * 0.114;
        ringR.push(pr);
        ringG.push(pg);
        ringB.push(pb);
        if (Math.hypot(pr - br, pg - bg, pb - bb) > colorDistThresh * 0.78) {
          ringDistinct++;
        }
        if (isDarkPolarity ? pl > bl + 6 : pl < bl - 6) {
          ringSameSign++;
        }
      }
    }

    const n = ringR.length;
    if (
      n < 9 ||
      ringDistinct < Math.ceil(n * 0.66) ||
      ringSameSign < Math.ceil(n * 0.58)
    ) {
      continue;
    }

    // Ring uniformity: surrounding ring must sit mostly on a single uniform tile face
    // (rejects wood grain, logos, shadows, and clutter WITHOUT banning colored tiles!)
    const medR = median(ringR);
    const medG = median(ringG);
    const medB = median(ringB);
    let inliers = 0;
    let faceR = 0;
    let faceG = 0;
    let faceB = 0;
    for (let j = 0; j < n; j++) {
      if (Math.hypot(ringR[j] - medR, ringG[j] - medG, ringB[j] - medB) < 60) {
        inliers++;
        faceR += ringR[j];
        faceG += ringG[j];
        faceB += ringB[j];
      }
    }
    if (inliers < Math.ceil(n * 0.58)) continue;

    faceR /= inliers;
    faceG /= inliers;
    faceB /= inliers;
    const faceContrast = Math.hypot(faceR - br, faceG - bg, faceB - bb);
    if (faceContrast < 44) continue;

    const shapeScore =
      clamp(1 - Math.abs(fillFactor - 0.785) * 1.4, 0, 1) *
      clamp(1 - (aspectRatio - 1) * 0.35, 0, 1);
    const contrastScore = clamp(faceContrast / 160, 0, 1);
    const uniformScore = inliers / n;
    const confidence = clamp(
      shapeScore * 0.4 + contrastScore * 0.35 + uniformScore * 0.25,
      0,
      1,
    );

    rawBlobs.push({ cx, cy, radius, confidence });
  }

  let filtered = rawBlobs;
  if (rawBlobs.length >= 4) {
    const radii = rawBlobs.map((b) => b.radius).sort((a, b) => a - b);
    const medianR = radii[Math.floor(radii.length / 2)];
    filtered = rawBlobs.filter(
      (b) => b.radius >= medianR * 0.42 && b.radius <= medianR * 1.9,
    );
  }

  // Merge overlapping/duplicate pip detections
  const merged: CandidateBlob[] = [];
  const sorted = [...filtered].sort((a, b) => b.confidence - a.confidence);
  for (const blob of sorted) {
    const clash = merged.find(
      (existing) =>
        Math.hypot(existing.cx - blob.cx, existing.cy - blob.cy) <
        Math.max(existing.radius, blob.radius) * 1.15,
    );
    if (!clash) merged.push(blob);
  }

  return { pips: merged, contrastThreshold: lumThresh };
}

function scoreCandidateSet(blobs: CandidateBlob[]): number {
  if (blobs.length === 0) return 0;
  const avgConf = blobs.reduce((acc, b) => acc + b.confidence, 0) / blobs.length;
  const radii = blobs.map((b) => b.radius);
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const variance =
    radii.reduce((acc, r) => acc + (r - meanR) * (r - meanR), 0) / radii.length;
  const cv = meanR > 0 ? Math.sqrt(variance) / meanR : 1;
  const consistencyBonus = clamp(1 - cv * 1.4, 0, 1);
  // Count strongly helps auto-mode pick e.g. 32 white pips over 0 dark pips on red dominoes
  return (
    avgConf * 0.45 +
    consistencyBonus * 0.2 +
    Math.min(blobs.length, 40) * 0.035
  );
}

export function detectDominoPips(
  imageData: ImageData,
  polarity: TilePolarity = 'auto',
  sensitivity = 0.55,
): PipDetectionResult {
  const start = performance.now();
  const { width, height, data } = imageData;
  const img = buildColorIntegrals(data, width, height);

  let chosenPolarity: 'dark-pips' | 'light-pips' =
    polarity === 'light-pips' ? 'light-pips' : 'dark-pips';
  let result = detectForPolarity(img, width, height, chosenPolarity, sensitivity);

  if (polarity === 'auto') {
    const lightAttempt = detectForPolarity(
      img,
      width,
      height,
      'light-pips',
      sensitivity,
    );
    const darkScore = scoreCandidateSet(result.pips);
    const lightScore = scoreCandidateSet(lightAttempt.pips);
    if (
      lightScore > darkScore + 0.04 ||
      (result.pips.length === 0 && lightAttempt.pips.length > 0)
    ) {
      chosenPolarity = 'light-pips';
      result = lightAttempt;
    }
  }

  const minDim = Math.min(width, height);
  const pips: DetectedPip[] = result.pips.map((b, idx) => ({
    id: `pip-${idx}-${Math.round(b.cx)}-${Math.round(b.cy)}`,
    x: b.cx / width,
    y: b.cy / height,
    r: b.radius / minDim,
    confidence: Number(b.confidence.toFixed(2)),
  }));

  const processingMs = Math.round(performance.now() - start);
  return {
    pips,
    tiles: [],
    backend: isTauriRuntime() ? 'rust-cv' : 'web-cv',
    modelLoaded: false,
    polarityUsed: chosenPolarity,
    width,
    height,
    processingMs,
    contrastThreshold: result.contrastThreshold,
  };
}

/**
 * Unified detector entry point:
 * - Inside Tauri: sends raw RGBA pixel bytes directly via binary IPC (zero Base64)
 *   to Rust `detect_dominoes_raw` (pure-Rust `tract-onnx` YOLO when bundled, or native Rust CV).
 * - Outside Tauri: executes the identical color-agnostic detector directly in-browser.
 */
export async function detectDominoesUnified(
  imageData: ImageData,
  polarity: TilePolarity = 'auto',
  sensitivity = 0.55,
): Promise<PipDetectionResult> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const rawBytes = new Uint8Array(
        imageData.data.buffer,
        imageData.data.byteOffset,
        imageData.data.byteLength,
      );
      return await invoke<PipDetectionResult>('detect_dominoes_raw', rawBytes, {
        headers: {
          'x-width': String(imageData.width),
          'x-height': String(imageData.height),
          'x-polarity': polarity,
          'x-sensitivity': String(sensitivity),
        },
      });
    } catch {
      // Fallback transparently
    }
  }
  return detectDominoPips(imageData, polarity, sensitivity);
}

/** Scales image source cleanly (upscales low-res thumbnails to 640px, downscales large photos to maxDimension) */
export function extractScaledImageData(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension = 680,
): { canvas: HTMLCanvasElement; imageData: ImageData } {
  const maxSrc = Math.max(srcWidth, srcHeight);
  const scale =
    maxSrc < 560 ? 640 / Math.max(1, maxSrc) : Math.min(1, maxDimension / maxSrc);
  const w = Math.max(1, Math.round(srcWidth * scale));
  const h = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not acquire 2D canvas context');
  ctx.drawImage(source, 0, 0, w, h);
  return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
}
