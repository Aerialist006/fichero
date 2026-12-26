import { isTauriRuntime } from './storage';
import type { DetectedPip, PipDetectionResult, TilePolarity } from '../types';

interface CandidateBlob {
  cx: number;
  cy: number;
  area: number;
  radius: number;
  aspectRatio: number;
  fillFactor: number;
  contrast: number;
  confidence: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function buildGrayscaleAndIntegral(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { gray: Uint8Array; sat: Uint8Array; integral: Float64Array } {
  const count = width * height;
  const gray = new Uint8Array(count);
  const sat = new Uint8Array(count);
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const yOff = y * width;
    const iOff = (y + 1) * stride;
    const prevOff = y * stride;
    for (let x = 0; x < width; x++) {
      const idx = (yOff + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
      gray[yOff + x] = lum;
      sat[yOff + x] = Math.max(r, g, b) - Math.min(r, g, b);
      rowSum += lum;
      integral[iOff + x + 1] = integral[prevOff + x + 1] + rowSum;
    }
  }

  return { gray, sat, integral };
}

function localMean(
  integral: Float64Array,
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
  const sum =
    integral[(y1 + 1) * stride + (x1 + 1)] -
    integral[y0 * stride + (x1 + 1)] -
    integral[(y1 + 1) * stride + x0] +
    integral[y0 * stride + x0];
  return sum / area;
}

function detectForPolarity(
  gray: Uint8Array,
  sat: Uint8Array,
  integral: Float64Array,
  width: number,
  height: number,
  polarity: 'dark-pips' | 'light-pips',
  sensitivity: number,
): { pips: CandidateBlob[]; contrastThreshold: number } {
  const minDim = Math.min(width, height);
  // Adaptive window sized to capture a pip surrounded by tile face
  const winRadius = clamp(Math.round(minDim * 0.055), 11, 30);
  // Crisper contrast delta separates adjacent pips in dense 6-pip rows cleanly
  const contrastThreshold = Math.round(50 - clamp(sensitivity, 0, 1) * 24);
  const total = width * height;
  const mask = new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const g = gray[idx];
      const mean = localMean(integral, width, height, x, y, winRadius);

      if (polarity === 'dark-pips') {
        // Dark pip sitting on brighter ivory/white tile face
        if (mean > 105 && g < mean - contrastThreshold && g < mean * 0.65) {
          mask[idx] = 1;
        }
      } else {
        // Bright pip sitting on dark ebony/black tile face
        if (mean < 165 && g > mean + contrastThreshold) {
          mask[idx] = 1;
        }
      }
    }
  }

  // Pip geometric limits relative to image dimensions
  const minRadius = Math.max(2.2, minDim * 0.008);
  const maxRadius = minDim * 0.068;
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
    let sumGray = 0;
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
      sumGray += gray[curr];

      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      if (cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1) {
        touchesEdge = true;
      }

      // 4-connected neighbors prevent diagonal speckle merging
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
    if (aspectRatio > 1.85) continue; // Reject dividing lines & tile borders

    const fillFactor = area / (bw * bh);
    // Filled circle has fillFactor ≈ π/4 (0.785); allow slight perspective/aliasing
    if (fillFactor < 0.50 || fillFactor > 0.96) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const radius = Math.sqrt(area / Math.PI);
    const meanBlobGray = sumGray / area;

    // Measure ring luminance + saturation around the blob to confirm it sits on a clean tile face
    const ringR = Math.max(radius * 1.9, radius + 3.5);
    let ringSum = 0;
    let ringSatSum = 0;
    let ringCount = 0;
    let ringSameSide = 0;
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * ringR);
      const ry = Math.round(cy + Math.sin(ang) * ringR);
      if (rx >= 0 && rx < width && ry >= 0 && ry < height) {
        const p = ry * width + rx;
        const rg = gray[p];
        ringSum += rg;
        ringSatSum += sat[p];
        ringCount++;
        if (
          polarity === 'dark-pips'
            ? rg > meanBlobGray + contrastThreshold * 0.65
            : rg < meanBlobGray - contrastThreshold * 0.65
        ) {
          ringSameSide++;
        }
      }
    }
    if (ringCount < 8 || ringSameSide < Math.ceil(ringCount * 0.8)) continue;

    const ringMean = ringSum / ringCount;
    const avgSat = ringSatSum / ringCount;
    const contrast =
      polarity === 'dark-pips' ? ringMean - meanBlobGray : meanBlobGray - ringMean;
    if (contrast < Math.max(contrastThreshold * 1.05, 42)) continue;
    // Reject dark shadows on colored cloth or printed text on wooden boxes
    if (polarity === 'dark-pips' && (ringMean < 145 || avgSat > 65)) continue;
    if (polarity === 'light-pips' && ringMean > 110) continue;

    // Circularity score peaks around fillFactor 0.785 & aspectRatio 1.0
    const shapeScore =
      clamp(1 - Math.abs(fillFactor - 0.785) * 1.6, 0, 1) *
      clamp(1 - (aspectRatio - 1) * 0.65, 0, 1);
    const contrastScore = clamp(contrast / 130, 0, 1);
    const confidence = clamp(shapeScore * 0.6 + contrastScore * 0.4, 0, 1);

    rawBlobs.push({
      cx,
      cy,
      area,
      radius,
      aspectRatio,
      fillFactor,
      contrast,
      confidence,
    });
  }

  // Size-consistency pruning: real domino pips on a flat spread share a similar radius
  let filtered = rawBlobs;
  if (rawBlobs.length >= 4) {
    const radii = rawBlobs.map((b) => b.radius).sort((a, b) => a - b);
    const medianR = radii[Math.floor(radii.length / 2)];
    filtered = rawBlobs.filter(
      (b) => b.radius >= medianR * 0.48 && b.radius <= medianR * 1.85,
    );
  }

  // Deduplicate blobs whose centers nearly overlap
  const merged: CandidateBlob[] = [];
  const sorted = [...filtered].sort((a, b) => b.confidence - a.confidence);
  for (const blob of sorted) {
    const clash = merged.find((existing) => {
      const dist = Math.hypot(existing.cx - blob.cx, existing.cy - blob.cy);
      return dist < Math.max(existing.radius, blob.radius) * 1.2;
    });
    if (!clash) {
      merged.push(blob);
    }
  }

  return { pips: merged, contrastThreshold };
}

function scoreCandidateSet(blobs: CandidateBlob[]): number {
  if (blobs.length === 0) return 0;
  const avgConf = blobs.reduce((acc, b) => acc + b.confidence, 0) / blobs.length;
  const radii = blobs.map((b) => b.radius);
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const variance =
    radii.reduce((acc, r) => acc + (r - meanR) * (r - meanR), 0) / radii.length;
  const cv = meanR > 0 ? Math.sqrt(variance) / meanR : 1; // lower = more consistent pip sizes
  const consistencyBonus = clamp(1 - cv * 1.5, 0, 1);
  return avgConf * 0.65 + consistencyBonus * 0.35 + Math.min(blobs.length, 24) * 0.015;
}

/**
 * Detects circular domino pips inside an ImageData snapshot using adaptive
 * local thresholding + connected-component shape analysis + ring contrast checks.
 * Runs fully offline inside Tauri WebView or any modern browser.
 */
export function detectDominoPips(
  imageData: ImageData,
  polarity: TilePolarity = 'auto',
  sensitivity = 0.55,
): PipDetectionResult {
  const start = performance.now();
  const { width, height, data } = imageData;
  const { gray, sat, integral } = buildGrayscaleAndIntegral(data, width, height);

  let chosenPolarity: 'dark-pips' | 'light-pips' =
    polarity === 'light-pips' ? 'light-pips' : 'dark-pips';
  let result = detectForPolarity(
    gray,
    sat,
    integral,
    width,
    height,
    chosenPolarity,
    sensitivity,
  );

  if (polarity === 'auto') {
    const lightAttempt = detectForPolarity(
      gray,
      sat,
      integral,
      width,
      height,
      'light-pips',
      sensitivity,
    );
    const darkScore = scoreCandidateSet(result.pips);
    const lightScore = scoreCandidateSet(lightAttempt.pips);
    if (lightScore > darkScore + 0.05 || (result.pips.length === 0 && lightAttempt.pips.length > 0)) {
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
    backend: 'web-cv',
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
 *   to Rust `detect_dominoes_raw` (pure-Rust `tract-onnx` YOLO when model is bundled,
 *   otherwise native Rust Stage-2 adaptive pip detector).
 * - In Web Preview: falls back seamlessly to `detectDominoPips`.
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
      const result = await invoke<PipDetectionResult>(
        'detect_dominoes_raw',
        rawBytes,
        {
          headers: {
            'x-width': String(imageData.width),
            'x-height': String(imageData.height),
            'x-polarity': polarity,
            'x-sensitivity': String(sensitivity),
          },
        },
      );
      return result;
    } catch {
      // Fall back to client-side detector if native command fails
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
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  ctx.drawImage(source, 0, 0, w, h);
  return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
}
