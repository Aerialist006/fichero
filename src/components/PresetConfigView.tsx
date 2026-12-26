import { ArrowLeft } from 'lucide-react';
import { MAX_POINTS_OPTIONS } from '../data/defaults';
import { localizeBuiltInNote, type Translations } from '../lib/i18n';
import { MiniDomino } from './MiniDomino';
import type {
  DominoSet,
  LanguageCode,
  MatchPreset,
  ShortcutRule,
  TileOverrideRule,
} from '../types';

interface PresetConfigViewProps {
  preset: MatchPreset;
  isActive: boolean;
  language: LanguageCode;
  t: Translations;
  onBack: () => void;
  onActivate: () => void;
  onUpdatePreset: (patch: Partial<MatchPreset>) => void;
  onAddShortcut: () => void;
  onEditShortcut: (shortcut: ShortcutRule) => void;
  onDeleteShortcut: (shortcutId: string) => void;
  onAddTileOverride: () => void;
  onEditTileOverride: (rule: TileOverrideRule) => void;
  onDeleteTileOverride: (ruleId: string) => void;
  onDeletePreset: () => void;
}

/** Screen 2 of Rules flow: preset configuration (teams, max pts, set, special tile rules, shortcuts) */
export function PresetConfigView({
  preset,
  isActive,
  language,
  t,
  onBack,
  onActivate,
  onUpdatePreset,
  onAddShortcut,
  onEditShortcut,
  onDeleteShortcut,
  onAddTileOverride,
  onEditTileOverride,
  onDeleteTileOverride,
  onDeletePreset,
}: PresetConfigViewProps) {
  return (
    <div>
      <div className="subpage-bar">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t.backToPresets}</span>
        </button>

        {isActive ? (
          <span className="tag tag-solid">{t.activeOnTable}</span>
        ) : (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={onActivate}
          >
            {t.useOnTable}
          </button>
        )}
      </div>

      {/* Preset Identity */}
      <div className="section-header first">
        <span className="section-label">{t.presetDetails}</span>
      </div>
      <div
        className="surface-padded"
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div className="field-group">
          <label className="field-label" htmlFor="cfg-preset-name">
            {t.presetNameLabel}
          </label>
          <input
            id="cfg-preset-name"
            type="text"
            className="text-input"
            maxLength={32}
            value={preset.name}
            onChange={(e) => onUpdatePreset({ name: e.target.value })}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cfg-preset-desc">
            {t.noteOptionalLabel}
          </label>
          <input
            id="cfg-preset-desc"
            type="text"
            className="text-input"
            maxLength={72}
            placeholder={t.notePlaceholder}
            value={preset.description ?? ''}
            onChange={(e) =>
              onUpdatePreset({ description: e.target.value || undefined })
            }
          />
        </div>
      </div>

      {/* Teams */}
      <div className="section-header">
        <span className="section-label">{t.teamsSection}</span>
      </div>
      <div
        className="surface-padded"
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
      >
        <div className="field-group">
          <label className="field-label" htmlFor="cfg-team-a">
            {t.team1Label}
          </label>
          <input
            id="cfg-team-a"
            type="text"
            className="text-input"
            maxLength={24}
            placeholder={t.defaultTeamA}
            value={preset.teamAName}
            onChange={(e) => onUpdatePreset({ teamAName: e.target.value })}
          />
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="cfg-team-b">
            {t.team2Label}
          </label>
          <input
            id="cfg-team-b"
            type="text"
            className="text-input"
            maxLength={24}
            placeholder={t.defaultTeamB}
            value={preset.teamBName}
            onChange={(e) => onUpdatePreset({ teamBName: e.target.value })}
          />
        </div>
      </div>

      {/* Max Points */}
      <div className="section-header">
        <span className="section-label">{t.maxPointsSection}</span>
      </div>
      <div className="surface-padded">
        <div className="chip-row" style={{ marginBottom: 12 }}>
          {MAX_POINTS_OPTIONS.map((val) => (
            <button
              key={val}
              type="button"
              className={`chip tabular ${preset.maxPoints === val ? 'active' : ''}`}
              onClick={() => onUpdatePreset({ maxPoints: val })}
            >
              {val}
            </button>
          ))}
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="cfg-max-points">
            {t.customTargetLabel}
          </label>
          <input
            id="cfg-max-points"
            type="number"
            min={10}
            max={9999}
            step={10}
            className="text-input tabular"
            value={preset.maxPoints}
            onChange={(e) => {
              const parsed = Math.max(
                10,
                Math.min(9999, Number(e.target.value) || 100),
              );
              onUpdatePreset({ maxPoints: parsed });
            }}
          />
        </div>
      </div>

      {/* Domino Set (Standard Double-6 / Cuban Double-9) */}
      <div className="section-header">
        <span className="section-label">{t.dominoSetSection}</span>
      </div>
      <div className="surface-padded">
        <div className="segmented two">
          {(
            [
              { id: 'double-6', title: t.double6Label, hint: t.double6Hint },
              { id: 'double-9', title: t.double9Label, hint: t.double9Hint },
            ] as { id: DominoSet; title: string; hint: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`seg-btn ${preset.dominoSet === opt.id ? 'active' : ''}`}
              style={{ height: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}
              onClick={() => onUpdatePreset({ dominoSet: opt.id })}
            >
              <span style={{ fontSize: 13, fontWeight: 700 }}>{opt.title}</span>
              <span style={{ fontSize: 10.5, opacity: 0.78 }}>{opt.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Special Tile Rules (Unified Custom Overrides with CSS Dominoes) */}
      <div className="section-header">
        <span className="section-label">
          {t.specialTileRulesSection} ({preset.tileOverrides.length})
        </span>
        <button
          type="button"
          className="text-action-btn"
          onClick={onAddTileOverride}
        >
          {t.addOverrideBtn}
        </button>
      </div>
      {preset.tileOverrides.length === 0 ? (
        <div className="empty-state" style={{ padding: '16px 14px' }}>
          {t.noOverridesDesc}
        </div>
      ) : (
        <div className="list-card">
          {preset.tileOverrides.map((rule) => (
            <div key={rule.id} className="list-row">
              <div
                className="list-row-main"
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <MiniDomino a={rule.a} b={rule.b} size="sm" />
                <span
                  className="tabular"
                  style={{
                    fontWeight: 700,
                    fontSize: 13.5,
                    color: 'var(--color-foreground)',
                  }}
                >
                  → {rule.points} pts
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => onEditTileOverride(rule)}
                >
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="text-action-btn"
                  style={{ color: 'var(--color-destructive)' }}
                  onClick={() => onDeleteTileOverride(rule.id)}
                >
                  {t.delete}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Shortcuts CRUD (always pinned on Table horizontal bar) */}
      <div className="section-header">
        <span className="section-label">
          {t.shortcutsSection(preset.shortcuts.length)}
        </span>
        <button
          type="button"
          className="text-action-btn"
          onClick={onAddShortcut}
        >
          {t.addShortcutBtn}
        </button>
      </div>
      {preset.shortcuts.length === 0 ? (
        <div className="empty-state">{t.noShortcutsDesc}</div>
      ) : (
        <div className="list-card">
          {preset.shortcuts.map((sc) => (
            <div key={sc.id} className="list-row">
              <div className="list-row-main">
                <div className="list-row-title">
                  <span>{sc.name}</span>
                  <span
                    className="tabular"
                    style={{
                      fontWeight: 700,
                      fontSize: 13,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    {sc.points >= 0 ? `+${sc.points}` : sc.points}
                  </span>
                </div>
                {sc.note && (
                  <div className="list-row-meta">
                    {localizeBuiltInNote(sc.note, language)}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => onEditShortcut(sc)}
                >
                  {t.edit}
                </button>
                <button
                  type="button"
                  className="text-action-btn"
                  style={{ color: 'var(--color-destructive)' }}
                  onClick={() => onDeleteShortcut(sc.id)}
                >
                  {t.delete}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!preset.isBuiltIn && (
        <div style={{ marginTop: 20 }}>
          <button
            type="button"
            className="btn-danger-outline"
            style={{ width: '100%', height: 42 }}
            onClick={onDeletePreset}
          >
            {t.deletePresetBtn}
          </button>
        </div>
      )}
    </div>
  );
}
