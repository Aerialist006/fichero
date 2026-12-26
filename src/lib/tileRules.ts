import type { DominoSet, PairedDominoTile, TileOverrideRule } from '../types';

export function getMaxEndValue(dominoSet: DominoSet): number {
  return dominoSet === 'double-9' ? 9 : 6;
}

/** Canonical order-independent key for a tile pair, e.g. (4, 5) and (5, 4) -> "5-4". */
export function canonicalTileKey(a: number, b: number): string {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return `${hi}-${lo}`;
}

export function formatTileLabel(a: number, b: number): string {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return `[${hi}|${lo}]`;
}

export function cloneTileOverrides(rules: TileOverrideRule[]): TileOverrideRule[] {
  return rules.map((r) => ({ ...r }));
}

export function computeTileScore(
  a: number,
  b: number,
  doubleBlankValue: number,
  tileOverrides: TileOverrideRule[],
): { defaultPoints: number; finalPoints: number; overrideApplied: boolean } {
  const defaultPoints = a + b;
  const key = canonicalTileKey(a, b);

  // Check explicit custom tile overrides first (allows overriding [0|0] or any [a|b])
  const matched = tileOverrides.find((r) => canonicalTileKey(r.a, r.b) === key);
  if (matched) {
    return {
      defaultPoints,
      finalPoints: matched.points,
      overrideApplied: matched.points !== defaultPoints,
    };
  }

  // Dedicated double-blank [0|0] quick rule
  if (a === 0 && b === 0 && doubleBlankValue !== 0) {
    return {
      defaultPoints: 0,
      finalPoints: doubleBlankValue,
      overrideApplied: true,
    };
  }

  return {
    defaultPoints,
    finalPoints: defaultPoints,
    overrideApplied: false,
  };
}

export function recalculatePairedTiles(
  tiles: PairedDominoTile[],
  doubleBlankValue: number,
  tileOverrides: TileOverrideRule[],
): PairedDominoTile[] {
  return tiles.map((tile) => {
    const score = computeTileScore(
      tile.endA.value,
      tile.endB.value,
      doubleBlankValue,
      tileOverrides,
    );
    return {
      ...tile,
      defaultPoints: score.defaultPoints,
      finalPoints: score.finalPoints,
      overrideApplied: score.overrideApplied,
    };
  });
}

export function sumPairedTiles(tiles: PairedDominoTile[]): number {
  return tiles.reduce((sum, t) => sum + t.finalPoints, 0);
}
