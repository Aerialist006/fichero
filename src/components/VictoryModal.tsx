import { resolveTeamName, type Translations } from '../lib/i18n';
import type { TeamConfig } from '../types';

interface VictoryModalProps {
  winner: TeamConfig;
  loser: TeamConfig;
  winnerScore: number;
  loserScore: number;
  roundsCount: number;
  t: Translations;
  onRematch: () => void;
  onUndoLast: () => void;
}

export function VictoryModal({
  winner,
  loser,
  winnerScore,
  loserScore,
  roundsCount,
  t,
  onRematch,
  onUndoLast,
}: VictoryModalProps) {
  const winnerName = resolveTeamName(winner.name, winner.id, t);
  const loserName = resolveTeamName(loser.name, loser.id, t);

  return (
    <div className="modal-backdrop center">
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        style={{ textAlign: 'center' }}
      >
        <div className="section-label" style={{ marginBottom: 6 }}>
          {t.matchComplete}
        </div>

        <div
          id="victory-title"
          style={{
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            marginBottom: 16,
          }}
        >
          {t.teamWins(winnerName)}
        </div>

        <div
          className="tabular"
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border)',
            background: 'var(--color-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
              {winnerName}
            </div>
            <div style={{ fontSize: 32, fontWeight: 700 }}>{winnerScore}</div>
          </div>
          <span style={{ color: 'var(--color-muted-foreground)' }}>–</span>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
              {loserName}
            </div>
            <div
              style={{
                fontSize: 32,
                fontWeight: 700,
                color: 'var(--color-muted-foreground)',
              }}
            >
              {loserScore}
            </div>
          </div>
        </div>

        <div
          style={{
            fontSize: 12,
            color: 'var(--color-muted-foreground)',
            marginBottom: 18,
          }}
        >
          {t.archivedSummary(roundsCount)}
        </div>

        <button
          type="button"
          className="btn-primary"
          style={{ width: '100%' }}
          onClick={onRematch}
        >
          {t.startRematch}
        </button>

        <button
          type="button"
          className="btn-secondary"
          style={{ width: '100%', marginTop: 8 }}
          onClick={onUndoLast}
        >
          {t.undoWinningPlay}
        </button>
      </div>
    </div>
  );
}
