import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createId } from '../data/defaults';
import type { Translations } from '../lib/i18n';
import { getMaxEndValue } from '../lib/tileRules';
import { MiniDomino } from './MiniDomino';
import type { DominoSet, TileOverrideRule } from '../types';

interface TileOverrideModalProps {
  dominoSet: DominoSet;
  initial?: TileOverrideRule | null;
  t: Translations;
  onClose: () => void;
  onSave: (rule: TileOverrideRule) => void;
  onDelete?: (id: string) => void;
}

export function TileOverrideModal({
  dominoSet,
  initial,
  t,
  onClose,
  onSave,
  onDelete,
}: TileOverrideModalProps) {
  const maxEnd = getMaxEndValue(dominoSet);
  const endValues = Array.from({ length: maxEnd + 1 }, (_, i) => i);

  const [a, setA] = useState<number>(initial ? Math.min(initial.a, maxEnd) : maxEnd);
  const [b, setB] = useState<number>(initial ? Math.min(initial.b, maxEnd) : maxEnd);
  const [points, setPoints] = useState<string>(
    initial ? String(initial.points) : String(maxEnd * 2 + 10),
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const parsedPts = Math.round(Number(points));
  const canSave = Number.isFinite(parsedPts) && parsedPts >= 0 && parsedPts <= 9999;

  const handleSave = () => {
    if (!canSave) return;
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    onSave({
      id: initial?.id ?? createId('tr'),
      a: hi,
      b: lo,
      points: parsedPts,
    });
    onClose();
  };

  const hi = Math.max(a, b);
  const lo = Math.min(a, b);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="override-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span id="override-modal-title" className="modal-title">
            {initial ? t.overrideModalEditTitle : t.overrideModalAddTitle}
          </span>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label={t.closeAria}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-group">
            <span className="field-label">{t.endALabel}</span>
            <div className="chip-row">
              {endValues.map((v) => (
                <button
                  key={`a-${v}`}
                  type="button"
                  className={`chip tabular ${a === v ? 'active' : ''}`}
                  style={{ minWidth: 36, justifyContent: 'center', padding: '0 8px' }}
                  onClick={() => setA(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">{t.endBLabel}</span>
            <div className="chip-row">
              {endValues.map((v) => (
                <button
                  key={`b-${v}`}
                  type="button"
                  className={`chip tabular ${b === v ? 'active' : ''}`}
                  style={{ minWidth: 36, justifyContent: 'center', padding: '0 8px' }}
                  onClick={() => setB(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="override-points">
              {t.overridePointsLabel}
            </label>
            <input
              id="override-points"
              type="number"
              min={0}
              max={9999}
              className="text-input tabular"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
          </div>

          <div
            className="tabular"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border)',
              background: 'var(--color-muted)',
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--color-foreground)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <MiniDomino a={hi} b={lo} size="md" />
            <span>
              {t.overrideTilePreview(
                hi,
                lo,
                hi + lo,
                Number.isFinite(parsedPts) ? parsedPts : 0,
              )}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
            {initial && onDelete && (
              <button
                type="button"
                className="btn-danger-outline"
                style={{ height: 44 }}
                onClick={() => {
                  onDelete(initial.id);
                  onClose();
                }}
              >
                {t.delete}
              </button>
            )}
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1 }}
              onClick={handleSave}
              disabled={!canSave}
            >
              {initial ? t.saveChangesBtn : t.addItemBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
