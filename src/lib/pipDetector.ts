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

interface ColorIntegrals {
  R: Uint8Array;
  G: Uint8Array;
  B: Uint8Array;
  gray: Uint8Array;
  sat: Uint8Array;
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
  const sat = new Uint8Array(count);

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
      const s = Math.max(r, g, b) - Math.min(r, g, b);

      const idx = yOff + x;
      R[idx] = r;
      G[idx] = g;
      B[idx] = b;
      gray[idx] = lum;
      sat[idx] = s;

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

  return { R, G, B, gray, sat, iiR, iiG, iiB, iiL };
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
 * Color-aware adaptive pip detector: combines grayscale luminance contrast
 * with RGB Euclidean color distance so red, blue, green, yellow, and orange
 * pips are detected as reliably as classic black pips.
 */
function detectForPolarity(
  img: ColorIntegrals,
  width: number,
  height: number,
  polarity: 'dark-pips' | 'light-pips',
  sensitivity: number,
): { pips: CandidateBlob[]; contrastThreshold: number } {
  const { R, G, B, gray, sat, iiR, iiG, iiB, iiL } = img;
  const minDim = Math.min(width, height);
  const winRadius = clamp(Math.round(minDim * 0.06), 12, 32);
  const lumThresh = Math.round(48 - clamp(sensitivity, 0, 1) * 24);
  const colorDistThresh = 68 - clamp(sensitivity, 0, 1) * 32;

  const total = width * height;
  const mask = new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const ml = boxMean(iiL, width, height, x, y, winRadius);

      if (polarity === 'dark-pips') {
        if (ml > 110) {
          const l = gray[idx];
          const isDark = l < ml - lumThresh && l < ml * 0.68;
          let isColor = false;
          if (!isDark && sat[idx] > 34) {
            const mr = boxMean(iiR, width, height, x, y, winRadius);
            const mg = boxMean(iiG, width, height, x, y, winRadius);
            const mb = boxMean(iiB, width, height, x, y, winRadius);
            const dist = Math.hypot(R[idx] - mr, G[idx] - mg, B[idx] - mb);
            isColor = dist > colorDistThresh;
          }
          if (isDark || isColor) mask[idx] = 1;
        }
      } else if (ml < 155) {
        const l = gray[idx];
        const isBright = l > ml + lumThresh;
        let isColor = false;
        if (!isBright && sat[idx] > 48) {
          const mr = boxMean(iiR, width, height, x, y, winRadius);
          const mg = boxMean(iiG, width, height, x, y, winRadius);
          const mb = boxMean(iiB, width, height, x, y, winRadius);
          const dist = Math.hypot(R[idx] - mr, G[idx] - mg, B[idx] - mb);
          isColor = dist > colorDistThresh;
        }
        if (isBright || isColor) mask[idx] = 1;
      }
    }
  }

  const minRadius = Math.max(2.4, minDim * 0.009);
  const maxRadius = minDim * 0.065;
  const minArea = Math.PI * minRadius * minRadius * 0.65;
  const maxArea = Math.PI * maxRadius * maxRadius * 1.25;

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
    if (aspectRatio > 1.75) continue;

    const fillFactor = area / (bw * bh);
    if (fillFactor < 0.52 || fillFactor > 0.96) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const radius = Math.sqrt(area / Math.PI);
    const br = sumR / area;
    const bg = sumG / area;
    const bb = sumB / area;

    // Surrounding ring check in RGB color space (works for colored AND black pips!)
    const ringR = Math.max(radius * 1.9, radius + 3.5);
    let ringLumSum = 0;
    let ringSatSum = 0;
    let ringDistSum = 0;
    let ringCount = 0;
    let ringDistinct = 0;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * ringR);
      const ry = Math.round(cy + Math.sin(ang) * ringR);
      if (rx >= 0 && rx < width && ry >= 0 && ry < height) {
        const p = ry * width + rx;
        ringCount++;
        ringLumSum += gray[p];
        ringSatSum += sat[p];
        const d = Math.hypot(R[p] - br, G[p] - bg, B[p] - bb);
        ringDistSum += d;
        if (d > colorDistThresh * 0.8) ringDistinct++;
      }
    }

    if (ringCount < 8 || ringDistinct < Math.ceil(ringCount * 0.66)) continue;

    const ringMean = ringLumSum / ringCount;
    const avgSat = ringSatSum / ringCount;
    const avgColorDist = ringDistSum / ringCount;
    if (polarity === 'dark-pips' && (ringMean < 145 || avgSat > 70)) continue;
    if (polarity === 'light-pips' && ringMean > 110) continue;

    const shapeScore =
      clamp(1 - Math.abs(fillFactor - 0.785) * 1.6, 0, 1) *
      clamp(1 - (aspectRatio - 1) * 0.65, 0, 1);
    const contrastScore = clamp(avgColorDist / 190, 0, 1);
    const confidence = clamp(shapeScore * 0.6 + contrastScore * 0.4, 0, 1);

    rawBlobs.push({ cx, cy, radius, confidence });
  }

  let filtered = rawBlobs;
  if (rawBlobs.length >= 4) {
    const radii = rawBlobs.map((b) => b.radius).sort((a, b) => a - b);
    const medianR = radii[Math.floor(radii.length / 2)];
    filtered = rawBlobs.filter(
      (b) => b.radius >= medianR * 0.55 && b.radius <= medianR * 1.65,
    );
  }

  // Merge overlapping/duplicate pip detections
  const merged: CandidateBlob[] = [];
  const sorted = [...filtered].sort((a, b) => b.confidence - a.confidence);
  for (const blob of sorted) {
    const clash = merged.find(
      (existing) =>
        Math.hypot(existing.cx - blob.cx, existing.cy - blob.cy) <
        Math.max(existing.radius, blob.radius) * 1.25,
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
  const consistencyBonus = clamp(1 - cv * 1.5, 0, 1);
  return avgConf * 0.65 + consistencyBonus * 0.35 + Math.min(blobs.length, 24) * 0.015;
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
    const lightAttempt = detectForPolarity(img, width, height, 'light-pips', sensitivity);
    const darkScore = scoreCandidateSet(result.pips);
    const lightScore = scoreCandidateSet(lightAttempt.pips);
    if (
      lightScore > darkScore + 0.05 ||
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
 * - Outside Tauri: executes the identical color-aware detector directly in-browser.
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
