import { formatTileLabel } from '../lib/tileRules';

/** Authentic 3x3 grid coordinates (row 0..2, col 0..2) for domino pips 0..9 */
const PIP_CELLS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
  7: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
  8: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  9: [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
};

function MiniDominoHalf({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(9, Math.round(value)));
  const active = new Set(
    (PIP_CELLS[clamped] ?? []).map(([r, c]) => `${r}-${c}`),
  );
  return (
    <span className="mini-domino-half" aria-hidden="true">
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <span
            key={`${r}-${c}`}
            className={`mini-domino-pip ${active.has(`${r}-${c}`) ? 'on' : ''}`}
          />
        )),
      )}
    </span>
  );
}

interface MiniDominoProps {
  a: number;
  b: number;
  size?: 'xs' | 'sm' | 'md';
}

/** Crisp monochrome horizontal CSS domino tile supporting Double-6 and Cuban Double-9 (0–9). */
export function MiniDomino({ a, b, size = 'sm' }: MiniDominoProps) {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (
    <span
      className={`mini-domino mini-domino-${size}`}
      role="img"
      aria-label={formatTileLabel(hi, lo)}
    >
      <MiniDominoHalf value={hi} />
      <span className="mini-domino-divider" aria-hidden="true" />
      <MiniDominoHalf value={lo} />
    </span>
  );
}
