import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createId } from '../data/defaults';
import type { Translations } from '../lib/i18n';
import type { ShortcutRule } from '../types';

interface ShortcutModalProps {
  initial?: ShortcutRule | null;
  t: Translations;
  onClose: () => void;
  onSave: (shortcut: ShortcutRule) => void;
  onDelete?: (id: string) => void;
}

export function ShortcutModal({
  initial,
  t,
  onClose,
  onSave,
  onDelete,
}: ShortcutModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [points, setPoints] = useState(initial ? String(initial.points) : '30');
  const [note, setNote] = useState(initial?.note ?? '');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const canSave = name.trim().length > 0 && Number.isFinite(Number(points));

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      id: initial?.id ?? createId('sc'),
      name: name.trim(),
      points: Math.round(Number(points)),
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sc-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span id="sc-modal-title" className="modal-title">
            {initial ? t.editShortcutTitle : t.newShortcutTitle}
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
            <label className="field-label" htmlFor="sc-name">
              {t.shortcutNameLabel}
            </label>
            <input
              id="sc-name"
              type="text"
              className="text-input"
              placeholder={t.shortcutNamePlaceholder}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sc-points">
              {t.shortcutPointsLabel}
            </label>
            <input
              id="sc-points"
              type="number"
              className="text-input tabular"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
            <div className="chip-row" style={{ marginTop: 4 }}>
              {[10, 20, 25, 30, 50, 100].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`chip tabular ${Number(points) === v ? 'active' : ''}`}
                  onClick={() => setPoints(String(v))}
                >
                  +{v}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sc-note">
              {t.noteOptionalLabel}
            </label>
            <input
              id="sc-note"
              type="text"
              className="text-input"
              placeholder={t.shortcutNotePlaceholder}
              maxLength={64}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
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
