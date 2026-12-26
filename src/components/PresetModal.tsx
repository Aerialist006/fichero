import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveTeamName, type Translations } from '../lib/i18n';
import type { ShortcutRule, TeamConfig } from '../types';

interface PresetModalProps {
  teams: { teamA: TeamConfig; teamB: TeamConfig };
  maxPoints: number;
  shortcuts: ShortcutRule[];
  t: Translations;
  onClose: () => void;
  onSave: (name: string, description: string) => void;
}

export function PresetModal({
  teams,
  maxPoints,
  shortcuts,
  t,
  onClose,
  onSave,
}: PresetModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed, description.trim());
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="preset-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span id="preset-modal-title" className="modal-title">
            {t.newPresetTitle}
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

        <div
          style={{
            padding: 12,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border)',
            background: 'var(--color-muted)',
            fontSize: 12.5,
            color: 'var(--color-muted-foreground)',
            marginBottom: 14,
            lineHeight: 1.5,
          }}
        >
          {t.newPresetSummary(
            resolveTeamName(teams.teamA.name, 'teamA', t),
            resolveTeamName(teams.teamB.name, 'teamB', t),
            maxPoints,
            shortcuts.length,
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="preset-name">
              {t.presetNameLabel}
            </label>
            <input
              id="preset-name"
              type="text"
              className="text-input"
              placeholder={t.presetNamePlaceholder}
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="preset-desc">
              {t.noteOptionalLabel}
            </label>
            <input
              id="preset-desc"
              type="text"
              className="text-input"
              placeholder={t.presetNotePlaceholder}
              maxLength={72}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%', marginTop: 4 }}
            onClick={handleSave}
            disabled={name.trim().length === 0}
          >
            {t.createConfigureBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
