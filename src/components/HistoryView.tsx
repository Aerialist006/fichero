import { useState } from 'react';
import { resolveTeamName, type Translations } from '../lib/i18n';
import type { CompletedMatch, LanguageCode, RoundEntry, TeamConfig } from '../types';

interface HistoryViewProps {
  teams: { teamA: TeamConfig; teamB: TeamConfig };
  scores: { teamA: number; teamB: number };
  rounds: RoundEntry[];
  matchArchive: CompletedMatch[];
  language: LanguageCode;
  t: Translations;
  onDeleteRound: (roundId: string) => void;
  onUndoLast: () => void;
  onDeleteArchivedMatch: (matchId: string) => void;
  onCopySummary: (text: string) => void;
}

function formatTime(ts: number, lang: LanguageCode): string {
  return new Date(ts).toLocaleTimeString(lang === 'es' ? 'es' : 'en', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDate(ts: number, lang: LanguageCode): string {
  return new Date(ts).toLocaleDateString(lang === 'es' ? 'es' : 'en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryView({
  teams,
  scores,
  rounds,
  matchArchive,
  language,
  t,
  onDeleteRound,
  onUndoLast,
  onDeleteArchivedMatch,
  onCopySummary,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'current' | 'archive'>('current');

  const runningMap = new Map<string, { teamA: number; teamB: number }>();
  let runA = 0;
  let runB = 0;
  for (const r of rounds) {
    if (r.teamId === 'teamA') runA += r.points;
    else runB += r.points;
    runningMap.set(r.id, { teamA: runA, teamB: runB });
  }

  const teamAName = resolveTeamName(teams.teamA.name, 'teamA', t);
  const teamBName = resolveTeamName(teams.teamB.name, 'teamB', t);

  const handleCopyCurrent = () => {
    const lines = [
      `${t.appName}: ${teamAName} ${scores.teamA} – ${scores.teamB} ${teamBName}`,
      ...rounds.map(
        (r) =>
          `#${r.roundNumber} ${resolveTeamName(teams[r.teamId].name, r.teamId, t)} ${r.points >= 0 ? `+${r.points}` : r.points} (${r.label})`,
      ),
    ];
    onCopySummary(lines.join('\n'));
  };

  return (
    <div>
      <div className="segmented two" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`seg-btn ${tab === 'current' ? 'active' : ''}`}
          onClick={() => setTab('current')}
        >
          {t.currentTab(rounds.length)}
        </button>
        <button
          type="button"
          className={`seg-btn ${tab === 'archive' ? 'active' : ''}`}
          onClick={() => setTab('archive')}
        >
          {t.archiveTab(matchArchive.length)}
        </button>
      </div>

      {tab === 'current' && (
        <>
          <div
            className="surface-padded"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
              gap: 10,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div className="section-label">{t.scoreLabel}</div>
              <div
                className="tabular"
                style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}
              >
                {scores.teamA} – {scores.teamB}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--color-muted-foreground)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {teamAName} / {teamBName}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleCopyCurrent}
                disabled={rounds.length === 0}
              >
                {t.copy}
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={onUndoLast}
                disabled={rounds.length === 0}
              >
                {t.undo}
              </button>
            </div>
          </div>

          {rounds.length === 0 ? (
            <div className="empty-state">
              <strong>{t.noRoundsTitle}</strong>
              {t.noRoundsDesc}
            </div>
          ) : (
            <div className="list-card">
              {[...rounds].reverse().map((round) => {
                const teamName = resolveTeamName(
                  teams[round.teamId].name,
                  round.teamId,
                  t,
                );
                const running = runningMap.get(round.id);
                return (
                  <div key={round.id} className="list-row">
                    <div className="list-row-main">
                      <div className="list-row-title">
                        <span>{round.label}</span>
                      </div>
                      <div className="list-row-meta">
                        <span className="tabular">#{round.roundNumber}</span>
                        <span>{teamName}</span>
                        <span className="tag">
                          {t.sourceLabel(round.source)}
                        </span>
                        <span className="tabular">
                          {formatTime(round.timestamp, language)}
                        </span>
                      </div>
                      {running && (
                        <div
                          className="tabular"
                          style={{
                            fontSize: 11,
                            color: 'var(--color-muted-foreground)',
                            marginTop: 2,
                          }}
                        >
                          {t.totalPrefix}: {running.teamA} – {running.teamB}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexShrink: 0,
                      }}
                    >
                      <div
                        className={`round-pts tabular ${round.points < 0 ? 'negative' : ''}`}
                      >
                        {round.points > 0 ? `+${round.points}` : round.points}
                      </div>
                      <button
                        type="button"
                        className="text-action-btn"
                        style={{ color: 'var(--color-muted-foreground)' }}
                        onClick={() => onDeleteRound(round.id)}
                        aria-label={`${t.remove} #${round.roundNumber}`}
                      >
                        {t.remove}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'archive' && (
        <>
          {matchArchive.length === 0 ? (
            <div className="empty-state">
              <strong>{t.noArchiveTitle}</strong>
              {t.noArchiveDesc}
            </div>
          ) : (
            <div className="list-card">
              {matchArchive.map((m) => {
                const mTeamA = resolveTeamName(m.teamA.name, 'teamA', t);
                const mTeamB = resolveTeamName(m.teamB.name, 'teamB', t);
                const winnerName =
                  m.winnerId === 'teamA' ? mTeamA : mTeamB;
                return (
                  <div key={m.id} className="list-row">
                    <div className="list-row-main">
                      <div className="list-row-title tabular">
                        <span>
                          {mTeamA} {m.teamAScore} – {m.teamBScore} {mTeamB}
                        </span>
                      </div>
                      <div className="list-row-meta">
                        <span className="tag tag-solid">
                          {winnerName} {t.wonSuffix}
                        </span>
                        <span>{m.presetName}</span>
                        <span>
                          {m.roundsCount} {t.roundsWord}
                        </span>
                        <span>{formatDate(m.finishedAt, language)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="text-action-btn"
                      style={{ color: 'var(--color-muted-foreground)' }}
                      onClick={() => onDeleteArchivedMatch(m.id)}
                      aria-label={`${t.delete} ${mTeamA} ${t.vs} ${mTeamB}`}
                    >
                      {t.delete}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
