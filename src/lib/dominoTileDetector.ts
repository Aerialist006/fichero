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

interface TileCandidate {
  orientation: 'H' | 'V';
  cx: number;
  cy: number;
  e1: BoxPx;
  e2: BoxPx;
  full: BoxPx;
  score: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) * 0.5
    : sorted[mid];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)));
  return sorted[idx];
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
  return (
    boxSum(ii, stride, w, h, cx0, cy0, cx1, cy1) /
    ((cx1 - cx0 + 1) * (cy1 - cy0 + 1))
  );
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
 * Estimates dominant background RGB from the image border perimeter and builds
 * a color-agnostic foreground mask (works on white, black, marble, pink cloth,
 * wood, felt, or yellow tables with ANY domino color: white, cream, black, red,
 * blue, green, purple, etc.).
 */
function buildUniversalForeground(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): {
  gray: Uint8Array;
  fg: Uint8Array;
  grayInt: Float64Array;
  fgInt: Float64Array;
} {
  const total = w * h;
  const stride = w + 1;
  const bStrip = Math.max(4, Math.floor(Math.min(w, h) * 0.04));

  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (y < bStrip || y >= h - bStrip || x < bStrip || x >= w - bStrip) {
        const p = (y * w + x) * 4;
        borderR.push(data[p]);
        borderG.push(data[p + 1]);
        borderB.push(data[p + 2]);
      }
    }
  }

  const bgR = median(borderR);
  const bgG = median(borderG);
  const bgB = median(borderB);
  const borderDists: number[] = [];
  for (let i = 0; i < borderR.length; i++) {
    borderDists.push(
      Math.hypot(borderR[i] - bgR, borderG[i] - bgG, borderB[i] - bgB),
    );
  }
  const fgThresh = Math.max(
    42,
    Math.min(95, percentile(borderDists, 0.9) * 1.4 + 28),
  );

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
      const isFg = Math.hypot(r - bgR, g - bgG, b - bgB) > fgThresh ? 1 : 0;

      gray[yOff + x] = lum;
      fg[yOff + x] = isFg;
      gSum += lum;
      fSum += isFg;
      grayInt[iOff + x + 1] = grayInt[pOff + x + 1] + gSum;
      fgInt[iOff + x + 1] = fgInt[pOff + x + 1] + fSum;
    }
  }

  return { gray, fg, grayInt, fgInt };
}

/** Samples the surrounding domino-face RGB around each detected pip to build a universal color signature. */
function samplePipTileFaces(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  pips: DetectedPip[],
): Array<[number, number, number]> {
  const minDim = Math.min(w, h);
  const faces: Array<[number, number, number]> = [];
  for (const pip of pips) {
    const cx = pip.x * w;
    const cy = pip.y * h;
    const rr = Math.max(pip.r * minDim * 1.9, 6);
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const rx = Math.round(cx + Math.cos(ang) * rr);
      const ry = Math.round(cy + Math.sin(ang) * rr);
      if (rx >= 0 && rx < w && ry >= 0 && ry < h) {
        const p = (ry * w + rx) * 4;
        rs.push(data[p]);
        gs.push(data[p + 1]);
        bs.push(data[p + 2]);
      }
    }
    if (rs.length >= 4) {
      faces.push([median(rs), median(gs), median(bs)]);
    }
  }
  return faces;
}

/**
 * Estimates the square domino end size `S` from gap-bridged foreground runs
 * bounded by median pip radius so pips never split tile-width runs.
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

  const minS = medPipR > 0 ? Math.max(36, Math.round(medPipR * 6.4)) : Math.round(minDim * 0.1);
  const maxS = medPipR > 0 ? Math.min(Math.round(minDim * 0.42), Math.round(medPipR * 12.0)) : Math.round(minDim * 0.36);
  const gapAllow = medPipR > 0 ? Math.max(8, Math.round(medPipR * 3.0)) : 12;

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
    return Math.round(Math.max(36, Math.min(minDim * 0.38, medPipR * 8.2)));
  }
  return Math.round(minDim * 0.14);
}

/**
 * Directly segments clean, isolated rectangular domino tiles (including
 * foreshortened 3D tiles like a red `[5|5]` angled on a white background!)
 * by inspecting connected foreground components that contain detected pips.
 */
function findIsolatedTileComponents(
  fg: Uint8Array,
  gray: Uint8Array,
  w: number,
  h: number,
  pips: DetectedPip[],
  darkPips: boolean,
): TileCandidate[] {
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const minArea = total * 0.015;
  const maxArea = total * 0.35;
  const candidates: TileCandidate[] = [];

  for (let i = 0; i < total; i++) {
    if (!fg[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    while (head < tail) {
      const curr = queue[head++];
      const cy = (curr / w) | 0;
      const cx = curr - cy * w;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && fg[curr - 1] && !visited[curr - 1]) {
        visited[curr - 1] = 1;
        queue[tail++] = curr - 1;
      }
      if (cx + 1 < w && fg[curr + 1] && !visited[curr + 1]) {
        visited[curr + 1] = 1;
        queue[tail++] = curr + 1;
      }
      if (cy > 0 && fg[curr - w] && !visited[curr - w]) {
        visited[curr - w] = 1;
        queue[tail++] = curr - w;
      }
      if (cy + 1 < h && fg[curr + w] && !visited[curr + w]) {
        visited[curr + w] = 1;
        queue[tail++] = curr + w;
      }
    }

    const area = tail;
    if (area < minArea || area > maxArea) continue;

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const aspect = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
    const fill = area / (bw * bh);
    // Single isolated domino: roughly 2:1 (up to 3.4:1 when foreshortened) & solid rectangle
    if (aspect < 1.5 || aspect > 3.5 || fill < 0.72) continue;

    // Require at least 1 pip inside (or allow blank-blank only if a crisp divider runs down center)
    const pipsInside = pips.filter((p) => {
      const px = p.x * w;
      const py = p.y * h;
      return px >= minX && px <= maxX && py >= minY && py <= maxY;
    }).length;
    if (pipsInside === 0) continue;

    const isHoriz = bw >= bh;
    const cx = Math.round((minX + maxX) * 0.5);
    const cy = Math.round((minY + maxY) * 0.5);

    // Refine divider position around the geometric center (supports slight 3D tilt/thickness)
    let bestDiv = isHoriz ? cx : cy;
    let bestDelta = -Infinity;
    const searchSpan = Math.round((isHoriz ? bw : bh) * 0.14);
    const sampleMin = isHoriz ? minY + Math.round(bh * 0.15) : minX + Math.round(bw * 0.15);
    const sampleMax = isHoriz ? maxY - Math.round(bh * 0.15) : maxX - Math.round(bw * 0.15);

    for (let off = -searchSpan; off <= searchSpan; off += 2) {
      const pos = (isHoriz ? cx : cy) + off;
      let lineSum = 0;
      let flankSum = 0;
      let cnt = 0;
      for (let s = sampleMin; s <= sampleMax; s += 3) {
        if (isHoriz) {
          if (pos - 10 >= 0 && pos + 10 < w) {
            lineSum += gray[s * w + pos];
            flankSum += (gray[s * w + pos - 10] + gray[s * w + pos + 10]) * 0.5;
            cnt++;
          }
        } else if (pos - 10 >= 0 && pos + 10 < h) {
          lineSum += gray[pos * w + s];
          flankSum += (gray[(pos - 10) * w + s] + gray[(pos + 10) * w + s]) * 0.5;
          cnt++;
        }
      }
      if (cnt > 0) {
        const lineMean = lineSum / cnt;
        const flankMean = flankSum / cnt;
        const signed = darkPips ? flankMean - lineMean : lineMean - flankMean;
        if (signed > bestDelta) {
          bestDelta = signed;
          bestDiv = pos;
        }
      }
    }

    const full: BoxPx = { x0: minX, y0: minY, x1: maxX, y1: maxY };
    const e1: BoxPx = isHoriz
      ? { x0: minX, y0: minY, x1: bestDiv, y1: maxY }
      : { x0: minX, y0: minY, x1: maxX, y1: bestDiv };
    const e2: BoxPx = isHoriz
      ? { x0: bestDiv, y0: minY, x1: maxX, y1: maxY }
      : { x0: minX, y0: bestDiv, x1: maxX, y1: maxY };

    candidates.push({
      orientation: isHoriz ? 'H' : 'V',
      cx: isHoriz ? bestDiv : cx,
      cy: isHoriz ? cy : bestDiv,
      e1,
      e2,
      full,
      score: 140 + Math.max(0, bestDelta) + pipsInside * 3,
    });
  }

  return candidates;
}

/**
 * Segments individual square domino ends (including blank `0` ends) using
 * universal RGB border-background subtraction, isolated-tile component
 * splitting (handles red/blue/green/foreshortened tiles on any background),
 * signed-contrast center divider detection, and HARD non-overlapping NMS.
 */
export function pairDominoEnds(
  imageData: ImageData,
  pips: DetectedPip[],
  polarityUsed: 'dark-pips' | 'light-pips',
  dominoSet: DominoSet,
  tileOverrides: TileOverrideRule[],
): PairedDominoTile[] {
  const { width: w, height: h, data } = imageData;
  const stride = w + 1;
  const maxEnd = getMaxEndValue(dominoSet);
  const darkPips = polarityUsed === 'dark-pips';

  const { gray, fg, grayInt, fgInt } = buildUniversalForeground(data, w, h);
  const pipFaces = samplePipTileFaces(data, w, h, pips);
  const matchesKnownTileColor = (box: BoxPx): boolean => {
    if (pipFaces.length < 3) return true;
    // Sample a 5x5 grid and use MEDIAN RGB so 6–9 dark or white pips never skew the face color!
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    const bw = box.x1 - box.x0;
    const bh = box.y1 - box.y0;
    for (let gy = 0; gy < 5; gy++) {
      const sy = Math.min(h - 1, Math.max(0, Math.round(box.y0 + ((gy + 0.5) / 5) * bh)));
      for (let gx = 0; gx < 5; gx++) {
        const sx = Math.min(w - 1, Math.max(0, Math.round(box.x0 + ((gx + 0.5) / 5) * bw)));
        const p = (sy * w + sx) * 4;
        rs.push(data[p]);
        gs.push(data[p + 1]);
        bs.push(data[p + 2]);
      }
    }
    const mr = median(rs);
    const mg = median(gs);
    const mb = median(bs);
    let hits = 0;
    for (const [fr, fgC, fb] of pipFaces) {
      if (Math.hypot(mr - fr, mg - fgC, mb - fb) < 62) hits++;
    }
    return hits >= Math.max(2, Math.floor(pipFaces.length * 0.15));
  };

  // Pass 1: clean isolated single-tile connected components (highest confidence)
  const candidates: TileCandidate[] = findIsolatedTileComponents(
    fg,
    gray,
    w,
    h,
    pips,
    darkPips,
  );

  // Pass 2: divider-line search for touching chains / grids of ANY color
  const endSize = estimateSquareEndSize(fg, w, h, pips);
  const half = Math.round(endSize * 0.5);
  const barHalf = Math.max(10, Math.round(endSize * 0.3));
  const pad = Math.max(5, Math.round(endSize * 0.09));

  const countNearbyPips = (box: BoxPx): number => {
    let c = 0;
    for (const p of pips) {
      const px = p.x * w;
      const py = p.y * h;
      if (px >= box.x0 && px <= box.x1 && py >= box.y0 && py <= box.y1) c++;
    }
    return c;
  };

  for (let y = half; y < h - half; y += 2) {
    for (let x = half; x < w - half; x += 2) {
      // --- Vertical tile (horizontal divider line) ---
      const ft = boxMean(fgInt, stride, w, h, x - half + pad, y - endSize + pad, x + half - pad, y - pad);
      const fb = boxMean(fgInt, stride, w, h, x - half + pad, y + pad, x + half - pad, y + endSize - pad);
      if (ft > 0.56 && fb > 0.56) {
        const barLum = boxMean(grayInt, stride, w, h, x - barHalf, y - 2, x + barHalf, y + 2);
        const fu = boxMean(grayInt, stride, w, h, x - barHalf, y - 10, x + barHalf, y - 5);
        const fd = boxMean(grayInt, stride, w, h, x - barHalf, y + 5, x + barHalf, y + 10);
        const delta = darkPips ? Math.min(fu, fd) - barLum : barLum - Math.max(fu, fd);
        if (delta > 11) {
          let active = 0;
          let samples = 0;
          const faceRef = (fu + fd) * 0.5;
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
            // Relative threshold works on ANY tile face brightness (red, white, black, blue!)
            if (darkPips ? extreme < faceRef - 18 : extreme > faceRef + 18) active++;
          }
          const cont = samples > 0 ? active / samples : 0;
          if (cont > 0.52) {
            const inL = boxMean(fgInt, stride, w, h, x - half + 4, y - 6, x - half + 12, y + 6);
            const inR = boxMean(fgInt, stride, w, h, x + half - 12, y - 6, x + half - 4, y + 6);
            if ((inL + inR) * 0.5 > 0.54) {
              const e1: BoxPx = { x0: x - half, y0: y - endSize, x1: x + half, y1: y };
              const e2: BoxPx = { x0: x - half, y0: y, x1: x + half, y1: y + endSize };
              const full: BoxPx = { x0: x - half, y0: y - endSize, x1: x + half, y1: y + endSize };
              if (!matchesKnownTileColor(e1) || !matchesKnownTileColor(e2)) continue;
              const pipCount = countNearbyPips(full);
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
              const edgeBonus = (1 - (outL + outR) * 0.5) * 28;
              const pipBonus = Math.min(12, pipCount) * 2;
              candidates.push({
                orientation: 'V',
                cx: x,
                cy: y,
                e1,
                e2,
                full,
                score: delta * cont + pin + edgeBonus + pipBonus,
              });
            }
          }
        }
      }

      // --- Horizontal tile (vertical divider line) ---
      const fl = boxMean(fgInt, stride, w, h, x - endSize + pad, y - half + pad, x - pad, y + half - pad);
      const fr = boxMean(fgInt, stride, w, h, x + pad, y - half + pad, x + endSize - pad, y + half - pad);
      if (fl > 0.56 && fr > 0.56) {
        const barLum = boxMean(grayInt, stride, w, h, x - 2, y - barHalf, x + 2, y + barHalf);
        const fL = boxMean(grayInt, stride, w, h, x - 10, y - barHalf, x - 5, y + barHalf);
        const fR = boxMean(grayInt, stride, w, h, x + 5, y - barHalf, x + 10, y + barHalf);
        const delta = darkPips ? Math.min(fL, fR) - barLum : barLum - Math.max(fL, fR);
        if (delta > 11) {
          let active = 0;
          let samples = 0;
          const faceRef = (fL + fR) * 0.5;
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
            if (darkPips ? extreme < faceRef - 18 : extreme > faceRef + 18) active++;
          }
          const cont = samples > 0 ? active / samples : 0;
          if (cont > 0.52) {
            const inT = boxMean(fgInt, stride, w, h, x - 6, y - half + 4, x + 6, y - half + 12);
            const inB = boxMean(fgInt, stride, w, h, x - 6, y + half - 12, x + 6, y + half - 4);
            if ((inT + inB) * 0.5 > 0.54) {
              const e1: BoxPx = { x0: x - endSize, y0: y - half, x1: x, y1: y + half };
              const e2: BoxPx = { x0: x, y0: y - half, x1: x + endSize, y1: y + half };
              const full: BoxPx = { x0: x - endSize, y0: y - half, x1: x + endSize, y1: y + half };
              if (!matchesKnownTileColor(e1) || !matchesKnownTileColor(e2)) continue;
              const pipCount = countNearbyPips(full);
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
              const edgeBonus = (1 - (outT + outB) * 0.5) * 28;
              const pipBonus = Math.min(12, pipCount) * 2;
              candidates.push({
                orientation: 'H',
                cx: x,
                cy: y,
                e1,
                e2,
                full,
                score: delta * cont + pin + edgeBonus + pipBonus,
              });
            }
          }
        }
      }
    }
  }

  // HARD non-overlapping NMS: zero double-stacked or overlapping boxes
  candidates.sort((a, b) => b.score - a.score);
  const kept: TileCandidate[] = [];

  for (const cand of candidates) {
    const clashes = kept.some(
      (k) =>
        Math.hypot(cand.cx - k.cx, cand.cy - k.cy) < endSize * 0.85 ||
        boxIoU(cand.full, k.full) > 0.14 ||
        boxIoU(cand.e1, k.e1) > 0.18 ||
        boxIoU(cand.e1, k.e2) > 0.18 ||
        boxIoU(cand.e2, k.e1) > 0.18 ||
        boxIoU(cand.e2, k.e2) > 0.18,
    );
    if (!clashes) kept.push(cand);
  }

  // Assign each pip strictly inside its nearest paired end's inner bounds
  const counts: Array<[number, number]> = kept.map(() => [0, 0]);
  const innerPad = 1;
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
          const d = Math.hypot(
            px - (b.x0 + b.x1) * 0.5,
            py - (b.y0 + b.y1) * 0.5,
          );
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
      const rowDiff = Math.round(a.k.cy / Math.max(1, endSize)) - Math.round(b.k.cy / Math.max(1, endSize));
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
      confidence: Math.min(1, Number((k.score / 140).toFixed(2))),
    };
  });
}
