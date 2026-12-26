import {
  localizeBuiltInNote,
  resolveTeamName,
  type Translations,
} from '../lib/i18n';
import type { LanguageCode, MatchPreset } from '../types';

interface PresetsListViewProps {
  presets: MatchPreset[];
  activePresetId: string | null;
  language: LanguageCode;
  t: Translations;
  onSelectPreset: (presetId: string) => void;
  onNewPreset: () => void;
}

/** Screen 1 of Rules & Presets flow: selector list + "New Preset" button */
export function PresetsListView({
  presets,
  activePresetId,
  language,
  t,
  onSelectPreset,
  onNewPreset,
}: PresetsListViewProps) {
  return (
    <div>
      <div className="section-header first">
        <span className="section-label">
          {t.presetsHeading(presets.length)}
        </span>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={onNewPreset}
        >
          {t.newPresetBtn}
        </button>
      </div>

      <p
        style={{
          fontSize: 12.5,
          color: 'var(--color-muted-foreground)',
          margin: '0 0 14px',
          lineHeight: 1.45,
        }}
      >
        {t.presetsSubtitle}
      </p>

      <div className="preset-grid">
        {presets.map((preset) => {
          const isActive = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              className={`preset-card ${isActive ? 'active' : ''}`}
              onClick={() => onSelectPreset(preset.id)}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="preset-card-title">
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {preset.name}
                  </span>
                  {isActive && (
                    <span className="tag tag-solid">{t.activeBadge}</span>
                  )}
                </div>
                <div className="preset-card-meta tabular">
                  {resolveTeamName(preset.teamAName, 'teamA', t)} {t.vs}{' '}
                  {resolveTeamName(preset.teamBName, 'teamB', t)} ·{' '}
                  {preset.dominoSet === 'double-9' ? t.double9Label : t.double6Label} ·{' '}
                  {t.firstToShort(preset.maxPoints)}
                </div>
                {preset.description && (
                  <div className="preset-card-meta" style={{ marginTop: 2 }}>
                    {localizeBuiltInNote(preset.description, language)}
                  </div>
                )}
              </div>

              <span className="preset-card-arrow" aria-hidden="true">
                {t.configure}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
