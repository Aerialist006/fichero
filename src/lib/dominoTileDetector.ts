import type {
  DetectedPip,
  DominoSet,
  PairedDominoTile,
  TileOverrideRule,
} from '../types';
import { computeTileScore, getMaxEndValue } from './tileRules';

interface BoxPx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface DividerCandidate {
  orientation: 'H' | 'V';
  cx: number;
  cy: number;
  score: number;
}

function boxSum(
  ii: Float64Array,
  stride: number,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const cx0 = x0 < 0 ? 0 : x0;
  const cy0 = y0 < 0 ? 0 : y0;
  const cx1 = x1 >= w ? w - 1 : x1;
  const cy1 = y1 >= h ? h - 1 : y1;
  if (cx1 < cx0 || cy1 < cy0) return 0;
  return (
    ii[(cy1 + 1) * stride + (cx1 + 1)] -
    ii[cy0 * stride + (cx1 + 1)] -
    ii[(cy1 + 1) * stride + cx0] +
    ii[cy0 * stride + cx0]
  );
}

function boxMean(
  ii: Float64Array,
  stride: number,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const cx0 = x0 < 0 ? 0 : x0;
  const cy0 = y0 < 0 ? 0 : y0;
  const cx1 = x1 >= w ? w - 1 : x1;
  const cy1 = y1 >= h ? h - 1 : y1;
  if (cx1 < cx0 || cy1 < cy0) return 0;
  return boxSum(ii, stride, w, h, cx0, cy0, cx1, cy1) / ((cx1 - cx0 + 1) * (cy1 - cy0 + 1));
}

function boxIoU(a: BoxPx, b: BoxPx): number {
  const ix0 = Math.max(a.x0, b.x0);
  const iy0 = Math.max(a.y0, b.y0);
  const ix1 = Math.min(a.x1, b.x1);
  const iy1 = Math.min(a.y1, b.y1);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  if (inter <= 0) return 0;
  const ua =
    (a.x1 - a.x0) * (a.y1 - a.y0) +
    (b.x1 - b.x0) * (b.y1 - b.y0) -
    inter;
  return ua > 0 ? inter / ua : 0;
}

/**
 * Estimates the exact square domino end size `S` by bridging small dark pip gaps
 * inside foreground tile-width runs and bounding against the median pip radius.
 * Prevents pips from artificially splitting tile runs and producing undersized boxes.
 */
function estimateSquareEndSize(
  fg: Uint8Array,
  w: number,
  h: number,
  pips: DetectedPip[],
): number {
  const minDim = Math.min(w, h);
  const radii = pips.map((p) => p.r * minDim).sort((a, b) => a - b);
  const medPipR = radii.length > 0 ? radii[Math.floor(radii.length / 2)] : 0;

  const minS = medPipR > 0 ? Math.max(36, Math.round(medPipR * 6.0)) : Math.round(minDim * 0.1);
  const maxS = medPipR > 0 ? Math.min(Math.round(minDim * 0.36), Math.round(medPipR * 11.0)) : Math.round(minDim * 0.34);
  const gapAllow = medPipR > 0 ? Math.max(8, Math.round(medPipR * 2.8)) : 10;

  const bins = new Map<number, number>();
  const collectRuns = (isHoriz: boolean) => {
    const outerMax = isHoriz ? h : w;
    const innerLen = isHoriz ? w : h;
    for (let o = 0; o < outerMax; o += 3) {
      let i = 0;
      while (i < innerLen) {
        const px = isHoriz ? fg[o * w + i] : fg[i * w + o];
        if (px) {
          const start = i;
          let gap = 0;
          let lastFg = i;
          while (i < innerLen) {
            const cur = isHoriz ? fg[o * w + i] : fg[i * w + o];
            if (cur) {
              lastFg = i;
              gap = 0;
            } else {
              gap++;
              if (gap > gapAllow) break;
            }
            i++;
          }
          const len = lastFg - start + 1;
          if (len >= minS && len <= maxS) {
            const b = Math.floor(len / 4) * 4;
            bins.set(b, (bins.get(b) ?? 0) + 1);
          }
        } else {
          i++;
        }
      }
    }
  };

  collectRuns(true);
  collectRuns(false);

  let bestBin = -1;
  let bestCount = 0;
  for (const [b, count] of bins.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestBin = b;
    }
  }

  if (bestBin > 0 && bestCount >= 6) {
    return bestBin + 2;
  }
  if (medPipR > 0) {
    return Math.round(Math.max(36, Math.min(minDim * 0.36, medPipR * 8.2)));
  }
  return Math.round(minDim * 0.14);
}

/**
 * Segments individual square domino ends (including blank `0` ends) using
 * gap-bridged tile size estimation, center divider detection, and HARD
 * non-overlapping NMS (zero double-stacked boxes), then assigns color-aware
 * circular pip detections strictly inside each half's inner padded bounds.
 */
export function pairDominoEnds(
  imageData: ImageData,
  pips: DetectedPip[],
  polarityUsed: 'dark-pips' | 'light-pips',
  dominoSet: DominoSet,
  tileOverrides: TileOverrideRule[],
): PairedDominoTile[] {
  const { width: w, height: h, data } = imageData;
  const total = w * h;
  const stride = w + 1;
  const maxEnd = getMaxEndValue(dominoSet);
  const darkPips = polarityUsed === 'dark-pips';

  const gray = new Uint8Array(total);
  const fg = new Uint8Array(total);
  const grayInt = new Float64Array(stride * (h + 1));
  const fgInt = new Float64Array(stride * (h + 1));

  for (let y = 0; y < h; y++) {
    let gSum = 0;
    let fSum = 0;
    const yOff = y * w;
    const iOff = (y + 1) * stride;
    const pOff = y * stride;
    for (let x = 0; x < w; x++) {
      const p = (yOff + x) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      gray[yOff + x] = lum;

      const isTileFace = darkPips ? lum > 145 && sat < 90 : lum < 85 && sat < 70;
      fg[yOff + x] = isTileFace ? 1 : 0;

      gSum += lum;
      fSum += isTileFace ? 1 : 0;
      grayInt[iOff + x + 1] = grayInt[pOff + x + 1] + gSum;
      fgInt[iOff + x + 1] = fgInt[pOff + x + 1] + fSum;
    }
  }

  const endSize = estimateSquareEndSize(fg, w, h, pips);
  const half = Math.round(endSize * 0.5);
  const barHalf = Math.max(10, Math.round(endSize * 0.3));
  const pad = Math.max(5, Math.round(endSize * 0.09));

  const candidates: DividerCandidate[] = [];

  for (let y = half; y < h - half; y += 2) {
    for (let x = half; x < w - half; x += 2) {
      // --- Vertical tile (horizontal center divider line) ---
      const ft = boxMean(fgInt, stride, w, h, x - half + pad, y - endSize + pad, x + half - pad, y - pad);
      const fb = boxMean(fgInt, stride, w, h, x - half + pad, y + pad, x + half - pad, y + endSize - pad);
      if (ft > 0.56 && fb > 0.56) {
        const barLum = boxMean(grayInt, stride, w, h, x - barHalf, y - 2, x + barHalf, y + 2);
        const fu = boxMean(grayInt, stride, w, h, x - barHalf, y - 10, x + barHalf, y - 5);
        const fd = boxMean(grayInt, stride, w, h, x - barHalf, y + 5, x + barHalf, y + 10);
        const delta = darkPips ? Math.min(fu, fd) - barLum : barLum - Math.max(fu, fd);
        if (delta > 10) {
          let active = 0;
          let samples = 0;
          for (let dx = -barHalf; dx <= barHalf; dx += 2) {
            const sx = x + dx;
            if (sx < 0 || sx >= w) continue;
            samples++;
            let extreme = darkPips ? 255 : 0;
            for (let dy = -3; dy <= 3; dy++) {
              const sy = y + dy;
              if (sy >= 0 && sy < h) {
                const v = gray[sy * w + sx];
                extreme = darkPips ? Math.min(extreme, v) : Math.max(extreme, v);
              }
            }
            if (darkPips ? extreme < 178 : extreme > 95) active++;
          }
          const cont = samples > 0 ? active / samples : 0;
          if (cont > 0.52) {
            const inL = boxMean(fgInt, stride, w, h, x - half + 4, y - 6, x - half + 12, y + 6);
            const inR = boxMean(fgInt, stride, w, h, x + half - 12, y - 6, x + half - 4, y + 6);
            if ((inL + inR) * 0.5 > 0.54) {
              const centerLum = boxMean(grayInt, stride, w, h, x - 2, y - 2, x + 2, y + 2);
              const pin = darkPips
                ? centerLum > barLum + 12
                  ? 14
                  : 0
                : centerLum < barLum - 12
                  ? 14
                  : 0;
              const outL = boxMean(fgInt, stride, w, h, x - half - 6, y - 8, x - half - 2, y + 8);
              const outR = boxMean(fgInt, stride, w, h, x + half + 2, y - 8, x + half + 6, y + 8);
              const edgeBonus = (1 - (outL + outR) * 0.5) * 20;
              candidates.push({
                orientation: 'V',
                cx: x,
                cy: y,
                score: delta * cont + pin + edgeBonus,
              });
            }
          }
        }
      }

      // --- Horizontal tile (vertical center divider line) ---
      const fl = boxMean(fgInt, stride, w, h, x - endSize + pad, y - half + pad, x - pad, y + half - pad);
      const fr = boxMean(fgInt, stride, w, h, x + pad, y - half + pad, x + endSize - pad, y + half - pad);
      if (fl > 0.56 && fr > 0.56) {
        const barLum = boxMean(grayInt, stride, w, h, x - 2, y - barHalf, x + 2, y + barHalf);
        const fL = boxMean(grayInt, stride, w, h, x - 10, y - barHalf, x - 5, y + barHalf);
        const fR = boxMean(grayInt, stride, w, h, x + 5, y - barHalf, x + 10, y + barHalf);
        const delta = darkPips ? Math.min(fL, fR) - barLum : barLum - Math.max(fL, fR);
        if (delta > 10) {
          let active = 0;
          let samples = 0;
          for (let dy = -barHalf; dy <= barHalf; dy += 2) {
            const sy = y + dy;
            if (sy < 0 || sy >= h) continue;
            samples++;
            let extreme = darkPips ? 255 : 0;
            for (let dx = -3; dx <= 3; dx++) {
              const sx = x + dx;
              if (sx >= 0 && sx < w) {
                const v = gray[sy * w + sx];
                extreme = darkPips ? Math.min(extreme, v) : Math.max(extreme, v);
              }
            }
            if (darkPips ? extreme < 178 : extreme > 95) active++;
          }
          const cont = samples > 0 ? active / samples : 0;
          if (cont > 0.52) {
            const inT = boxMean(fgInt, stride, w, h, x - 6, y - half + 4, x + 6, y - half + 12);
            const inB = boxMean(fgInt, stride, w, h, x - 6, y + half - 12, x + 6, y + half - 4);
            if ((inT + inB) * 0.5 > 0.54) {
              const centerLum = boxMean(grayInt, stride, w, h, x - 2, y - 2, x + 2, y + 2);
              const pin = darkPips
                ? centerLum > barLum + 12
                  ? 14
                  : 0
                : centerLum < barLum - 12
                  ? 14
                  : 0;
              const outT = boxMean(fgInt, stride, w, h, x - 8, y - half - 6, x + 8, y - half - 2);
              const outB = boxMean(fgInt, stride, w, h, x - 8, y + half + 2, x + 8, y + half + 6);
              const edgeBonus = (1 - (outT + outB) * 0.5) * 20;
              candidates.push({
                orientation: 'H',
                cx: x,
                cy: y,
                score: delta * cont + pin + edgeBonus,
              });
            }
          }
        }
      }
    }
  }

  // HARD non-overlapping NMS: mathematically prevents double-stacked/overlapping boxes
  candidates.sort((a, b) => b.score - a.score);
  const kept: Array<{
    orientation: 'H' | 'V';
    cx: number;
    cy: number;
    e1: BoxPx;
    e2: BoxPx;
    full: BoxPx;
    score: number;
  }> = [];

  for (const cand of candidates) {
    const full: BoxPx =
      cand.orientation === 'V'
        ? { x0: cand.cx - half, y0: cand.cy - endSize, x1: cand.cx + half, y1: cand.cy + endSize }
        : { x0: cand.cx - endSize, y0: cand.cy - half, x1: cand.cx + endSize, y1: cand.cy + half };
    const e1: BoxPx =
      cand.orientation === 'V'
        ? { x0: cand.cx - half, y0: cand.cy - endSize, x1: cand.cx + half, y1: cand.cy }
        : { x0: cand.cx - endSize, y0: cand.cy - half, x1: cand.cx, y1: cand.cy + half };
    const e2: BoxPx =
      cand.orientation === 'V'
        ? { x0: cand.cx - half, y0: cand.cy, x1: cand.cx + half, y1: cand.cy + endSize }
        : { x0: cand.cx, y0: cand.cy - half, x1: cand.cx + endSize, y1: cand.cy + half };

    const clashes = kept.some(
      (k) =>
        Math.hypot(cand.cx - k.cx, cand.cy - k.cy) < endSize * 0.85 ||
        boxIoU(full, k.full) > 0.14 ||
        boxIoU(e1, k.e1) > 0.18 ||
        boxIoU(e1, k.e2) > 0.18 ||
        boxIoU(e2, k.e1) > 0.18 ||
        boxIoU(e2, k.e2) > 0.18,
    );
    if (!clashes) {
      kept.push({ orientation: cand.orientation, cx: cand.cx, cy: cand.cy, e1, e2, full, score: cand.score });
    }
  }

  // Assign each pip strictly inside its nearest paired end's inner padded bounds
  const counts: Array<[number, number]> = kept.map(() => [0, 0]);
  const innerPad = 2;
  for (const pip of pips) {
    const px = pip.x * w;
    const py = pip.y * h;
    let bestTile = -1;
    let bestEnd = 0;
    let bestDist = Infinity;

    for (let ti = 0; ti < kept.length; ti++) {
      const k = kept[ti];
      const ends = [k.e1, k.e2];
      for (let ei = 0; ei < 2; ei++) {
        const b = ends[ei];
        if (
          px >= b.x0 + innerPad &&
          px <= b.x1 - innerPad &&
          py >= b.y0 + innerPad &&
          py <= b.y1 - innerPad
        ) {
          const d = Math.hypot(px - (b.x0 + b.x1) * 0.5, py - (b.y0 + b.y1) * 0.5);
          if (d < bestDist) {
            bestDist = d;
            bestTile = ti;
            bestEnd = ei;
          }
        }
      }
    }
    if (bestTile >= 0) counts[bestTile][bestEnd]++;
  }

  const ordered = kept
    .map((k, idx) => ({ k, valA: counts[idx][0], valB: counts[idx][1] }))
    .sort((a, b) => {
      const rowDiff = Math.round(a.k.cy / endSize) - Math.round(b.k.cy / endSize);
      return rowDiff !== 0 ? rowDiff : a.k.cx - b.k.cx;
    });

  return ordered.map(({ k, valA, valB }, idx) => {
    const clampedA = Math.min(maxEnd, Math.max(0, valA));
    const clampedB = Math.min(maxEnd, Math.max(0, valB));
    const scored = computeTileScore(clampedA, clampedB, tileOverrides);

    const normBox = (b: BoxPx) => {
      const x0 = Math.max(0, b.x0) / w;
      const y0 = Math.max(0, b.y0) / h;
      const x1 = Math.min(w, b.x1) / w;
      const y1 = Math.min(h, b.y1) / h;
      return {
        x: x0,
        y: y0,
        width: Math.max(0.01, x1 - x0),
        height: Math.max(0.01, y1 - y0),
      };
    };

    return {
      id: `tile-${idx}-${k.cx}-${k.cy}`,
      orientation: k.orientation,
      endA: { id: `end-${idx}-a`, ...normBox(k.e1), value: clampedA },
      endB: { id: `end-${idx}-b`, ...normBox(k.e2), value: clampedB },
      dividerX: k.cx / w,
      dividerY: k.cy / h,
      defaultPoints: scored.defaultPoints,
      finalPoints: scored.finalPoints,
      overrideApplied: scored.overrideApplied,
      confidence: Math.min(1, Number((k.score / 120).toFixed(2))),
    };
  });
}
