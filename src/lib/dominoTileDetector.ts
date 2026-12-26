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
  const area = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
  return boxSum(ii, stride, w, h, cx0, cy0, cx1, cy1) / area;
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

function estimateSquareEndSize(
  fg: Uint8Array,
  w: number,
  h: number,
  pips: DetectedPip[],
): number {
  const bins = new Map<number, number>();
  const minRun = Math.max(28, Math.round(Math.min(w, h) * 0.08));
  const maxRun = Math.round(Math.min(w, h) * 0.34);

  // Horizontal tile-width runs
  for (let y = 0; y < h; y += 3) {
    let x = 0;
    const rowOff = y * w;
    while (x < w) {
      if (fg[rowOff + x]) {
        const x0 = x;
        while (x < w && fg[rowOff + x]) x++;
        const len = x - x0;
        if (len >= minRun && len <= maxRun) {
          const b = Math.floor(len / 4) * 4;
          bins.set(b, (bins.get(b) ?? 0) + 1);
        }
      } else {
        x++;
      }
    }
  }

  // Vertical tile-width runs
  for (let x = 0; x < w; x += 3) {
    let y = 0;
    while (y < h) {
      if (fg[y * w + x]) {
        const y0 = y;
        while (y < h && fg[y * w + x]) y++;
        const len = y - y0;
        if (len >= minRun && len <= maxRun) {
          const b = Math.floor(len / 4) * 4;
          bins.set(b, (bins.get(b) ?? 0) + 1);
        }
      } else {
        y++;
      }
    }
  }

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

  // Fallback estimate from median pip radius (square end width ≈ 8.2 * pipRadius)
  if (pips.length >= 2) {
    const minDim = Math.min(w, h);
    const radii = pips.map((p) => p.r * minDim).sort((a, b) => a - b);
    const medR = radii[Math.floor(radii.length / 2)];
    return Math.round(Math.max(36, Math.min(minDim * 0.34, medR * 8.2)));
  }

  return Math.round(Math.min(w, h) * 0.14);
}

/**
 * Detects individual square domino ends (including blank `0` ends) by locating
 * each tile's center dividing line and pairing the two adjacent halves `[endA | endB]`.
 *
 * Counts detected pips inside each end (0–6 for Standard Double-6, 0–9 for Cuban Double-9)
 * and calculates final scores using the active preset's Special Tile Rules.
 */
export function pairDominoEnds(
  imageData: ImageData,
  pips: DetectedPip[],
  polarityUsed: 'dark-pips' | 'light-pips',
  dominoSet: DominoSet,
  doubleBlankValue: number,
  tileOverrides: TileOverrideRule[],
): PairedDominoTile[] {
  const { width: w, height: h, data } = imageData;
  const total = w * h;
  const stride = w + 1;
  const maxEnd = getMaxEndValue(dominoSet);
  const darkPips = polarityUsed === 'dark-pips';

  // Build grayscale, foreground tile mask, and integral images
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

      const isTileFace = darkPips
        ? lum > 152 && sat < 85
        : lum < 85 && sat < 70;
      fg[yOff + x] = isTileFace ? 1 : 0;

      gSum += lum;
      fSum += isTileFace ? 1 : 0;
      grayInt[iOff + x + 1] = grayInt[pOff + x + 1] + gSum;
      fgInt[iOff + x + 1] = fgInt[pOff + x + 1] + fSum;
    }
  }

  const endSize = estimateSquareEndSize(fg, w, h, pips);
  const half = Math.round(endSize * 0.5);
  const barHalf = Math.max(8, Math.round(endSize * 0.3));
  const band = 2;
  const pad = Math.max(4, Math.round(endSize * 0.08));

  const candidates: DividerCandidate[] = [];

  for (let y = half; y < h - half; y += 2) {
    for (let x = half; x < w - half; x += 2) {
      // --- Case 1: Vertical tile (horizontal center divider line) ---
      const fgTop = boxMean(
        fgInt,
        stride,
        w,
        h,
        x - half + pad,
        y - endSize + pad,
        x + half - pad,
        y - pad,
      );
      const fgBot = boxMean(
        fgInt,
        stride,
        w,
        h,
        x - half + pad,
        y + pad,
        x + half - pad,
        y + endSize - pad,
      );
      if (fgTop > 0.56 && fgBot > 0.56) {
        const barLum = boxMean(
          grayInt,
          stride,
          w,
          h,
          x - barHalf,
          y - band,
          x + barHalf,
          y + band,
        );
        const flankUp = boxMean(
          grayInt,
          stride,
          w,
          h,
          x - barHalf,
          y - 9,
          x + barHalf,
          y - 4,
        );
        const flankDn = boxMean(
          grayInt,
          stride,
          w,
          h,
          x - barHalf,
          y + 4,
          x + barHalf,
          y + 9,
        );
        const barDelta = darkPips
          ? Math.min(flankUp, flankDn) - barLum
          : barLum - Math.max(flankUp, flankDn);

        if (barDelta > 11) {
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
          if (cont > 0.48) {
            const lFg = boxMean(
              fgInt,
              stride,
              w,
              h,
              x - half + 3,
              y - 4,
              x - half + 11,
              y + 4,
            );
            const rFg = boxMean(
              fgInt,
              stride,
              w,
              h,
              x + half - 11,
              y - 4,
              x + half - 3,
              y + 4,
            );
            if ((lFg + rFg) * 0.5 > 0.52) {
              const centerLum = boxMean(grayInt, stride, w, h, x - 2, y - 2, x + 2, y + 2);
              const pinBoost = darkPips
                ? centerLum > barLum + 12
                  ? 12
                  : 0
                : centerLum < barLum - 12
                  ? 12
                  : 0;
              const outL = boxMean(
                fgInt,
                stride,
                w,
                h,
                x - half - 8,
                y - 6,
                x - half - 3,
                y + 6,
              );
              const outR = boxMean(
                fgInt,
                stride,
                w,
                h,
                x + half + 3,
                y - 6,
                x + half + 8,
                y + 6,
              );
              const edgeBoost = (1 - (outL + outR) * 0.5) * 14;
              candidates.push({
                orientation: 'V',
                cx: x,
                cy: y,
                score: barDelta * cont + pinBoost + edgeBoost,
              });
            }
          }
        }
      }

      // --- Case 2: Horizontal tile (vertical center divider line) ---
      const fgL = boxMean(
        fgInt,
        stride,
        w,
        h,
        x - endSize + pad,
        y - half + pad,
        x - pad,
        y + half - pad,
      );
      const fgR = boxMean(
        fgInt,
        stride,
        w,
        h,
        x + pad,
        y - half + pad,
        x + endSize - pad,
        y + half - pad,
      );
      if (fgL > 0.56 && fgR > 0.56) {
        const barLum = boxMean(
          grayInt,
          stride,
          w,
          h,
          x - band,
          y - barHalf,
          x + band,
          y + barHalf,
        );
        const flankL = boxMean(
          grayInt,
          stride,
          w,
          h,
          x - 9,
          y - barHalf,
          x - 4,
          y + barHalf,
        );
        const flankR = boxMean(
          grayInt,
          stride,
          w,
          h,
          x + 4,
          y - barHalf,
          x + 9,
          y + barHalf,
        );
        const barDelta = darkPips
          ? Math.min(flankL, flankR) - barLum
          : barLum - Math.max(flankL, flankR);

        if (barDelta > 11) {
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
          if (cont > 0.48) {
            const tFg = boxMean(
              fgInt,
              stride,
              w,
              h,
              x - 4,
              y - half + 3,
              x + 4,
              y - half + 11,
            );
            const bFg = boxMean(
              fgInt,
              stride,
              w,
              h,
              x - 4,
              y + half - 11,
              x + 4,
              y + half - 3,
            );
            if ((tFg + bFg) * 0.5 > 0.52) {
              const centerLum = boxMean(grayInt, stride, w, h, x - 2, y - 2, x + 2, y + 2);
              const pinBoost = darkPips
                ? centerLum > barLum + 12
                  ? 12
                  : 0
                : centerLum < barLum - 12
                  ? 12
                  : 0;
              const outT = boxMean(
                fgInt,
                stride,
                w,
                h,
                x - 6,
                y - half - 8,
                x + 6,
                y - half - 3,
              );
              const outB = boxMean(
                fgInt,
                stride,
                w,
                h,
                x - 6,
                y + half + 3,
                x + 6,
                y + half + 8,
              );
              const edgeBoost = (1 - (outT + outB) * 0.5) * 14;
              candidates.push({
                orientation: 'H',
                cx: x,
                cy: y,
                score: barDelta * cont + pinBoost + edgeBoost,
              });
            }
          }
        }
      }
    }
  }

  // Greedy NMS preventing overlapping square ends across different tiles
  candidates.sort((a, b) => b.score - a.score);
  const kept: Array<{
    orientation: 'H' | 'V';
    cx: number;
    cy: number;
    e1: BoxPx;
    e2: BoxPx;
    score: number;
  }> = [];

  for (const cand of candidates) {
    const e1: BoxPx =
      cand.orientation === 'V'
        ? {
            x0: cand.cx - half,
            y0: cand.cy - endSize,
            x1: cand.cx + half,
            y1: cand.cy,
          }
        : {
            x0: cand.cx - endSize,
            y0: cand.cy - half,
            x1: cand.cx,
            y1: cand.cy + half,
          };
    const e2: BoxPx =
      cand.orientation === 'V'
        ? {
            x0: cand.cx - half,
            y0: cand.cy,
            x1: cand.cx + half,
            y1: cand.cy + endSize,
          }
        : {
            x0: cand.cx,
            y0: cand.cy - half,
            x1: cand.cx + endSize,
            y1: cand.cy + half,
          };

    const clashes = kept.some(
      (k) =>
        boxIoU(e1, k.e1) > 0.34 ||
        boxIoU(e1, k.e2) > 0.34 ||
        boxIoU(e2, k.e1) > 0.34 ||
        boxIoU(e2, k.e2) > 0.34,
    );
    if (!clashes) {
      kept.push({
        orientation: cand.orientation,
        cx: cand.cx,
        cy: cand.cy,
        e1,
        e2,
        score: cand.score,
      });
    }
  }

  // Assign every detected pip to the SINGLE nearest paired domino end
  const counts: Array<[number, number]> = kept.map(() => [0, 0]);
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
        if (px >= b.x0 - 4 && px <= b.x1 + 4 && py >= b.y0 - 4 && py <= b.y1 + 4) {
          const ecx = (b.x0 + b.x1) * 0.5;
          const ecy = (b.y0 + b.y1) * 0.5;
          const d = Math.hypot(px - ecx, py - ecy);
          if (d < bestDist) {
            bestDist = d;
            bestTile = ti;
            bestEnd = ei;
          }
        }
      }
    }

    if (bestTile >= 0) {
      counts[bestTile][bestEnd]++;
    }
  }

  // Sort tiles top-to-bottom, left-to-right for clean visual reading
  const ordered = kept
    .map((k, idx) => ({ k, valA: counts[idx][0], valB: counts[idx][1] }))
    .sort((a, b) => {
      const rowDiff = Math.round(a.k.cy / endSize) - Math.round(b.k.cy / endSize);
      return rowDiff !== 0 ? rowDiff : a.k.cx - b.k.cx;
    });

  return ordered.map(({ k, valA, valB }, idx) => {
    const clampedA = Math.min(maxEnd, Math.max(0, valA));
    const clampedB = Math.min(maxEnd, Math.max(0, valB));
    const scored = computeTileScore(
      clampedA,
      clampedB,
      doubleBlankValue,
      tileOverrides,
    );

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

    const nb1 = normBox(k.e1);
    const nb2 = normBox(k.e2);

    return {
      id: `tile-${idx}-${k.cx}-${k.cy}`,
      orientation: k.orientation,
      endA: { id: `end-${idx}-a`, ...nb1, value: clampedA },
      endB: { id: `end-${idx}-b`, ...nb2, value: clampedB },
      dividerX: k.cx / w,
      dividerY: k.cy / h,
      defaultPoints: scored.defaultPoints,
      finalPoints: scored.finalPoints,
      overrideApplied: scored.overrideApplied,
      confidence: Math.min(1, Number((k.score / 120).toFixed(2))),
    };
  });
}
