import { useState, type FormEvent } from 'react';
import { resolveTeamName, type Translations } from '../lib/i18n';
import type {
  MatchPreset,
  RoundEntry,
  ShortcutRule,
  TeamConfig,
  TeamId,
} from '../types';

interface ScoreboardViewProps {
  teams: { teamA: TeamConfig; teamB: TeamConfig };
  scores: { teamA: number; teamB: number };
  seriesWins: { teamA: number; teamB: number };
  maxPoints: number;
  activeTeamId: TeamId;
  activePreset: MatchPreset | null;
  shortcuts: ShortcutRule[];
  recentRounds: RoundEntry[];
  t: Translations;
  onSelectTeam: (teamId: TeamId) => void;
  onAddManual: (points: number, label: string) => void;
  onApplyShortcut: (shortcut: ShortcutRule) => void;
  onOpenScanner: () => void;
  onOpenAddShortcut: () => void;
  onOpenPresets: () => void;
  onOpenHistory: () => void;
  onUndoLast: () => void;
  onRequestReset: () => void;
}

export function ScoreboardView({
  teams,
  scores,
  seriesWins,
  maxPoints,
  activeTeamId,
  activePreset,
  shortcuts,
  recentRounds,
  t,
  onSelectTeam,
  onAddManual,
  onApplyShortcut,
  onOpenScanner,
  onOpenAddShortcut,
  onOpenPresets,
  onOpenHistory,
  onUndoLast,
  onRequestReset,
}: ScoreboardViewProps) {
  const [manualInput, setManualInput] = useState('');
  const activeTeamName = resolveTeamName(
    teams[activeTeamId].name,
    activeTeamId,
    t,
  );

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(manualInput, 10);
    if (!Number.isFinite(parsed) || parsed === 0) return;
    onAddManual(parsed, t.manualCountLabel);
    setManualInput('');
  };

  return (
    <div>
      {/* Minimal Context Row */}
      <div className="context-row">
        <button
          type="button"
          className="context-preset-btn"
          onClick={onOpenPresets}
        >
          <span>{activePreset ? activePreset.name : t.customRules}</span>
          <span
            style={{ color: 'var(--color-muted-foreground)', fontWeight: 500 }}
          >
            / {maxPoints} pts
          </span>
        </button>

        <span className="tabular" style={{ flexShrink: 0 }}>
          {t.series} {seriesWins.teamA}–{seriesWins.teamB}
        </span>
      </div>

      {/* Dual Scoreboard */}
      <div className="score-grid">
        {(['teamA', 'teamB'] as TeamId[]).map((id) => {
          const team = teams[id];
          const teamName = resolveTeamName(team.name, id, t);
          const score = scores[id];
          const pct = Math.min(
            100,
            Math.round((Math.max(0, score) / maxPoints) * 100),
          );
          const remain = Math.max(0, maxPoints - score);
          const isActive = activeTeamId === id;

          return (
            <button
              key={id}
              type="button"
              className={`team-cell ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTeam(id)}
              aria-pressed={isActive}
            >
              <div className="team-cell-top">
                <span className="team-name">{teamName}</span>
                <span className="team-indicator">
                  {isActive ? t.active : t.select}
                </span>
              </div>

              <div className="team-score tabular">{score}</div>

              <div className="team-progress-meta tabular">
                <span>{pct}%</span>
                <span>{remain === 0 ? t.targetReached : t.left(remain)}</span>
              </div>
              <div className="hairline-track">
                <div className="hairline-fill" style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Manual Count — All shortcuts always pinned in horizontal bar directly above numeric input */}
      <div className="manual-entry-box">
        <div className="manual-entry-header">
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {t.scoringFor} <strong>{activeTeamName}</strong>
          </span>
          <span style={{ flexShrink: 0 }}>{t.tapToSwitch}</span>
        </div>

        <div
          className="shortcuts-strip"
          role="group"
          aria-label={t.shortcutBarAria}
        >
          {shortcuts.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className="shortcut-badge"
              onClick={() => onApplyShortcut(sc)}
            >
              <span>{sc.name}</span>
              <span className="shortcut-badge-pts tabular">
                {sc.points >= 0 ? `+${sc.points}` : sc.points}
              </span>
            </button>
          ))}
          <button
            type="button"
            className="shortcut-badge add-badge"
            onClick={onOpenAddShortcut}
          >
            {t.addShortcutShort}
          </button>
        </div>

        <form className="numeric-form" onSubmit={handleManualSubmit}>
          <input
            type="number"
            inputMode="numeric"
            aria-label={t.pointsInputAria(activeTeamName)}
            className="numeric-input tabular"
            placeholder={t.pointsPlaceholder}
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
          />
          <button
            type="submit"
            className="btn-primary"
            style={{ height: 48, minWidth: 86 }}
            disabled={!manualInput || parseInt(manualInput, 10) === 0}
          >
            {t.addBtn}
          </button>
        </form>

        <div className="quick-delta-row">
          <button
            type="button"
            className="delta-btn minus tabular"
            onClick={() => onAddManual(-1, t.adjustmentLabel)}
          >
            −1
          </button>
          <button
            type="button"
            className="delta-btn tabular"
            onClick={() => onAddManual(1, t.manualDeltaLabel(1))}
          >
            +1
          </button>
          <button
            type="button"
            className="delta-btn tabular"
            onClick={() => onAddManual(5, t.manualDeltaLabel(5))}
          >
            +5
          </button>
          <button
            type="button"
            className="delta-btn tabular"
            onClick={() => onAddManual(10, t.manualDeltaLabel(10))}
          >
            +10
          </button>
        </div>
      </div>

      {/* Direct Scanner Trigger */}
      <button type="button" className="scan-launch-btn" onClick={onOpenScanner}>
        <span>{t.scanDominoes}</span>
        <span
          style={{
            fontSize: 12,
            color: 'var(--color-muted-foreground)',
            fontWeight: 500,
            whiteSpace: 'nowrap',
          }}
        >
          {t.cameraPhotoHint}
        </span>
      </button>

      {/* Small Secondary Undo & Reset Controls */}
      <div className="secondary-actions-row">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={onUndoLast}
          disabled={recentRounds.length === 0}
        >
          {t.undo}
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={onRequestReset}
          disabled={recentRounds.length === 0}
        >
          {t.reset}
        </button>
      </div>

      {/* Recent Rounds Preview */}
      {recentRounds.length > 0 && (
        <>
          <div className="section-header">
            <span className="section-label">{t.recentPlays}</span>
            <button
              type="button"
              className="text-action-btn"
              onClick={onOpenHistory}
            >
              {t.viewAll}
            </button>
          </div>
          <div className="list-card">
            {recentRounds.slice(0, 3).map((round) => {
              const teamName = resolveTeamName(
                teams[round.teamId].name,
                round.teamId,
                t,
              );
              return (
                <div key={round.id} className="list-row">
                  <div className="list-row-main">
                    <div className="list-row-title">{round.label}</div>
                    <div className="list-row-meta">
                      <span className="tabular">#{round.roundNumber}</span>
                      <span>{teamName}</span>
                      <span className="tag">{t.sourceLabel(round.source)}</span>
                    </div>
                  </div>
                  <div
                    className={`round-pts tabular ${round.points < 0 ? 'negative' : ''}`}
                  >
                    {round.points > 0 ? `+${round.points}` : round.points}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
