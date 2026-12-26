import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmModal } from './components/ConfirmModal';
import { HistoryView } from './components/HistoryView';
import { PresetConfigView } from './components/PresetConfigView';
import { PresetModal } from './components/PresetModal';
import { PresetsListView } from './components/PresetsListView';
import { ScannerView } from './components/ScannerView';
import { ScoreboardView } from './components/ScoreboardView';
import { SettingsPage } from './components/SettingsPage';
import { ShortcutModal } from './components/ShortcutModal';
import { TileOverrideModal } from './components/TileOverrideModal';
import { VictoryModal } from './components/VictoryModal';
import { cloneShortcuts, createDefaultState, createId } from './data/defaults';
import { triggerHaptic } from './lib/haptics';
import { getStrings } from './lib/i18n';
import { loadAppState, saveAppState } from './lib/storage';
import { canonicalTileKey, cloneTileOverrides } from './lib/tileRules';
import type {
  AppSettings,
  AppState,
  CompletedMatch,
  DominoSet,
  LanguageCode,
  MatchPreset,
  RoundEntry,
  RoundSource,
  ShortcutRule,
  TabId,
  TeamId,
  ThemeMode,
  TileOverrideRule,
  TilePolarity,
} from './types';

function computeScores(rounds: RoundEntry[]): { teamA: number; teamB: number } {
  let teamA = 0;
  let teamB = 0;
  for (const r of rounds) {
    if (r.teamId === 'teamA') teamA += r.points;
    else teamB += r.points;
  }
  return { teamA, teamB };
}

export default function App() {
  const [state, setState] = useState<AppState>(() => createDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('table');
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Modals & confirmations
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const [shortcutTargetPresetId, setShortcutTargetPresetId] = useState<
    string | null
  >(null);
  const [editingShortcut, setEditingShortcut] = useState<ShortcutRule | null>(
    null,
  );
  const [tileOverrideModalOpen, setTileOverrideModalOpen] = useState(false);
  const [overrideTargetPresetId, setOverrideTargetPresetId] = useState<
    string | null
  >(null);
  const [editingTileOverride, setEditingTileOverride] =
    useState<TileOverrideRule | null>(null);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmFactoryResetOpen, setConfirmFactoryResetOpen] = useState(false);
  const archivedMatchRoundRef = useRef<string | null>(null);

  const t = useMemo(
    () => getStrings(state.settings.language),
    [state.settings.language],
  );

  // Apply monochrome light/dark theme attribute + mobile theme-color meta + html lang
  useEffect(() => {
    const theme = state.settings.theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('lang', state.settings.language);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#09090B' : '#FAFAFA');
    }
  }, [state.settings.theme, state.settings.language]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2200);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadAppState().then((loaded) => {
      if (mounted) {
        setState(loaded);
        setActiveTab(loaded.settings.defaultStartTab);
        setHydrated(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveAppState(state);
  }, [state, hydrated]);

  const scores = useMemo(() => computeScores(state.rounds), [state.rounds]);
  const activePreset = useMemo(
    () =>
      state.presets.find((p) => p.id === state.settings.activePresetId) ?? null,
    [state.presets, state.settings.activePresetId],
  );
  const editingPreset = useMemo(
    () => state.presets.find((p) => p.id === editingPresetId) ?? null,
    [state.presets, editingPresetId],
  );

  // Detect winner when a team reaches maxPoints
  const winnerId: TeamId | null = useMemo(() => {
    if (state.rounds.length === 0) return null;
    if (
      scores.teamA >= state.settings.maxPoints &&
      scores.teamA >= scores.teamB
    ) {
      return 'teamA';
    }
    if (scores.teamB >= state.settings.maxPoints && scores.teamB > scores.teamA) {
      return 'teamB';
    }
    return null;
  }, [scores.teamA, scores.teamB, state.settings.maxPoints, state.rounds.length]);

  useEffect(() => {
    if (!winnerId || state.rounds.length === 0) {
      archivedMatchRoundRef.current = null;
      return;
    }
    const lastRoundId = state.rounds[state.rounds.length - 1]?.id;
    if (!lastRoundId || archivedMatchRoundRef.current === lastRoundId) return;

    archivedMatchRoundRef.current = lastRoundId;
    triggerHaptic(state.settings.hapticsEnabled, [25, 45, 65]);

    setState((prev) => {
      const s = computeScores(prev.rounds);
      const matchRecord: CompletedMatch = {
        id: createId('match'),
        presetName:
          prev.presets.find((p) => p.id === prev.settings.activePresetId)
            ?.name ?? getStrings(prev.settings.language).customRules,
        teamA: { ...prev.teams.teamA },
        teamB: { ...prev.teams.teamB },
        teamAScore: s.teamA,
        teamBScore: s.teamB,
        maxPoints: prev.settings.maxPoints,
        winnerId,
        roundsCount: prev.rounds.length,
        rounds: prev.rounds,
        finishedAt: Date.now(),
      };
      return {
        ...prev,
        seriesWins: {
          ...prev.seriesWins,
          [winnerId]: prev.seriesWins[winnerId] + 1,
        },
        matchArchive: [matchRecord, ...prev.matchArchive].slice(0, 40),
      };
    });
  }, [winnerId, state.rounds, state.settings.hapticsEnabled]);

  const addRound = useCallback(
    (
      teamId: TeamId,
      points: number,
      source: RoundSource,
      label: string,
      shortcut?: ShortcutRule | null,
    ) => {
      if (points === 0) return;
      setState((prev) => {
        const entry: RoundEntry = {
          id: createId('rd'),
          roundNumber: prev.rounds.length + 1,
          teamId,
          points,
          source,
          label,
          shortcutId: shortcut?.id,
          shortcutBonus: shortcut?.points,
          timestamp: Date.now(),
        };
        return {
          ...prev,
          rounds: [...prev.rounds, entry],
        };
      });

      triggerHaptic(
        state.settings.hapticsEnabled,
        source === 'shortcut' ? [14, 24, 14] : 12,
      );
      showToast(
        `${state.teams[teamId].name} ${points > 0 ? `+${points}` : points} · ${label}`,
      );
    },
    [state.teams, state.settings.hapticsEnabled, showToast],
  );

  const handleUndoLast = useCallback(() => {
    setState((prev) => {
      if (prev.rounds.length === 0) return prev;
      const last = prev.rounds[prev.rounds.length - 1];
      const nextRounds = prev.rounds.slice(0, -1);
      const prevScores = computeScores(prev.rounds);
      const wasWin =
        prevScores.teamA >= prev.settings.maxPoints ||
        prevScores.teamB >= prev.settings.maxPoints;
      const nextScores = computeScores(nextRounds);
      const stillWin =
        nextScores.teamA >= prev.settings.maxPoints ||
        nextScores.teamB >= prev.settings.maxPoints;

      let nextSeries = prev.seriesWins;
      let nextArchive = prev.matchArchive;
      if (wasWin && !stillWin && nextArchive.length > 0) {
        const latest = nextArchive[0];
        if (latest.rounds[latest.rounds.length - 1]?.id === last.id) {
          nextSeries = {
            ...nextSeries,
            [latest.winnerId]: Math.max(0, nextSeries[latest.winnerId] - 1),
          };
          nextArchive = nextArchive.slice(1);
        }
      }

      return {
        ...prev,
        rounds: nextRounds,
        seriesWins: nextSeries,
        matchArchive: nextArchive,
      };
    });
    showToast(t.toastUndone);
  }, [showToast, t.toastUndone]);

  const handleDeleteRound = useCallback(
    (roundId: string) => {
      setState((prev) => ({
        ...prev,
        rounds: prev.rounds
          .filter((r) => r.id !== roundId)
          .map((r, i) => ({ ...r, roundNumber: i + 1 })),
      }));
      showToast(t.toastRoundRemoved);
    },
    [showToast, t.toastRoundRemoved],
  );

  const handleResetMatch = useCallback(() => {
    setState((prev) => ({ ...prev, rounds: [] }));
    archivedMatchRoundRef.current = null;
    setConfirmResetOpen(false);
    showToast(t.toastMatchReset);
  }, [showToast, t.toastMatchReset]);

  const handleRequestReset = useCallback(() => {
    if (state.settings.confirmBeforeReset) {
      setConfirmResetOpen(true);
    } else {
      handleResetMatch();
    }
  }, [state.settings.confirmBeforeReset, handleResetMatch]);

  const handleUpdatePreset = useCallback(
    (presetId: string, patch: Partial<MatchPreset>) => {
      setState((prev) => {
        const nextPresets = prev.presets.map((p) =>
          p.id === presetId ? { ...p, ...patch } : p,
        );
        const updated = nextPresets.find((p) => p.id === presetId);
        const isEditingActive = prev.settings.activePresetId === presetId;

        if (!isEditingActive || !updated) {
          return { ...prev, presets: nextPresets };
        }

        return {
          ...prev,
          presets: nextPresets,
          teams: {
            teamA: { id: 'teamA', name: updated.teamAName },
            teamB: { id: 'teamB', name: updated.teamBName },
          },
          settings: {
            ...prev.settings,
            maxPoints: updated.maxPoints,
            dominoSet: updated.dominoSet,
            doubleBlankValue: updated.doubleBlankValue,
            tileOverrides: cloneTileOverrides(updated.tileOverrides),
            defaultPolarity:
              updated.defaultPolarity ?? prev.settings.defaultPolarity,
          },
          shortcuts: cloneShortcuts(updated.shortcuts),
        };
      });
    },
    [],
  );

  const handleActivatePreset = useCallback(
    (preset: MatchPreset) => {
      setState((prev) => ({
        ...prev,
        teams: {
          teamA: { id: 'teamA', name: preset.teamAName },
          teamB: { id: 'teamB', name: preset.teamBName },
        },
        settings: {
          ...prev.settings,
          maxPoints: preset.maxPoints,
          dominoSet: preset.dominoSet,
          doubleBlankValue: preset.doubleBlankValue,
          tileOverrides: cloneTileOverrides(preset.tileOverrides),
          defaultPolarity: preset.defaultPolarity ?? prev.settings.defaultPolarity,
          activePresetId: preset.id,
        },
        shortcuts: cloneShortcuts(preset.shortcuts),
      }));
      showToast(t.toastPresetActivated(preset.name));
    },
    [showToast, t],
  );

  const handleSaveNewPreset = useCallback(
    (name: string, description: string) => {
      const presetId = createId('preset');
      setState((prev) => {
        const newPreset: MatchPreset = {
          id: presetId,
          name,
          description: description || undefined,
          teamAName: prev.teams.teamA.name,
          teamBName: prev.teams.teamB.name,
          maxPoints: prev.settings.maxPoints,
          dominoSet: prev.settings.dominoSet,
          doubleBlankValue: prev.settings.doubleBlankValue,
          tileOverrides: cloneTileOverrides(prev.settings.tileOverrides),
          shortcuts: cloneShortcuts(prev.shortcuts),
          defaultPolarity: prev.settings.defaultPolarity,
          isBuiltIn: false,
        };
        return {
          ...prev,
          presets: [newPreset, ...prev.presets],
          settings: { ...prev.settings, activePresetId: presetId },
        };
      });
      setEditingPresetId(presetId);
      showToast(t.toastPresetCreated(name));
    },
    [showToast, t],
  );

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      setState((prev) => {
        const nextPresets = prev.presets.filter((p) => p.id !== presetId);
        return {
          ...prev,
          presets: nextPresets,
          settings: {
            ...prev.settings,
            activePresetId:
              prev.settings.activePresetId === presetId
                ? (nextPresets[0]?.id ?? null)
                : prev.settings.activePresetId,
          },
        };
      });
      setEditingPresetId(null);
      showToast(t.toastPresetDeleted);
    },
    [showToast, t.toastPresetDeleted],
  );

  const handleSaveShortcut = useCallback(
    (shortcut: ShortcutRule) => {
      setState((prev) => {
        const targetId = shortcutTargetPresetId;
        if (targetId) {
          const nextPresets = prev.presets.map((p) => {
            if (p.id !== targetId) return p;
            const exists = p.shortcuts.some((s) => s.id === shortcut.id);
            const nextShortcuts = exists
              ? p.shortcuts.map((s) => (s.id === shortcut.id ? shortcut : s))
              : [...p.shortcuts, shortcut];
            return { ...p, shortcuts: nextShortcuts };
          });
          const target = nextPresets.find((p) => p.id === targetId);
          const syncActive = prev.settings.activePresetId === targetId && target;
          return {
            ...prev,
            presets: nextPresets,
            shortcuts: syncActive
              ? cloneShortcuts(target.shortcuts)
              : prev.shortcuts,
          };
        }

        const exists = prev.shortcuts.some((s) => s.id === shortcut.id);
        const nextShortcuts = exists
          ? prev.shortcuts.map((s) => (s.id === shortcut.id ? shortcut : s))
          : [...prev.shortcuts, shortcut];
        const nextPresets = prev.presets.map((p) =>
          p.id === prev.settings.activePresetId
            ? { ...p, shortcuts: cloneShortcuts(nextShortcuts) }
            : p,
        );
        return { ...prev, shortcuts: nextShortcuts, presets: nextPresets };
      });
      showToast(t.toastShortcutSaved(shortcut.name, shortcut.points));
    },
    [shortcutTargetPresetId, showToast, t],
  );

  const handleDeleteShortcutFromPreset = useCallback(
    (presetId: string, shortcutId: string) => {
      setState((prev) => {
        const nextPresets = prev.presets.map((p) =>
          p.id === presetId
            ? { ...p, shortcuts: p.shortcuts.filter((s) => s.id !== shortcutId) }
            : p,
        );
        const target = nextPresets.find((p) => p.id === presetId);
        const syncActive = prev.settings.activePresetId === presetId && target;
        return {
          ...prev,
          presets: nextPresets,
          shortcuts: syncActive
            ? cloneShortcuts(target.shortcuts)
            : prev.shortcuts,
        };
      });
      showToast(t.toastShortcutDeleted);
    },
    [showToast, t.toastShortcutDeleted],
  );

  const handleSaveTileOverride = useCallback(
    (rule: TileOverrideRule) => {
      const targetId = overrideTargetPresetId;
      if (!targetId) return;
      setState((prev) => {
        const key = canonicalTileKey(rule.a, rule.b);
        const nextPresets = prev.presets.map((p) => {
          if (p.id !== targetId) return p;
          const existing = p.tileOverrides.findIndex(
            (r) => r.id === rule.id || canonicalTileKey(r.a, r.b) === key,
          );
          const nextRules =
            existing >= 0
              ? p.tileOverrides.map((r, i) => (i === existing ? rule : r))
              : [...p.tileOverrides, rule];
          return { ...p, tileOverrides: nextRules };
        });
        const target = nextPresets.find((p) => p.id === targetId);
        const syncActive = prev.settings.activePresetId === targetId && target;
        return {
          ...prev,
          presets: nextPresets,
          settings: syncActive
            ? {
                ...prev.settings,
                tileOverrides: cloneTileOverrides(target.tileOverrides),
              }
            : prev.settings,
        };
      });
    },
    [overrideTargetPresetId],
  );

  const handleDeleteTileOverride = useCallback(
    (presetId: string, ruleId: string) => {
      setState((prev) => {
        const nextPresets = prev.presets.map((p) =>
          p.id === presetId
            ? {
                ...p,
                tileOverrides: p.tileOverrides.filter((r) => r.id !== ruleId),
              }
            : p,
        );
        const target = nextPresets.find((p) => p.id === presetId);
        const syncActive = prev.settings.activePresetId === presetId && target;
        return {
          ...prev,
          presets: nextPresets,
          settings: syncActive
            ? {
                ...prev.settings,
                tileOverrides: cloneTileOverrides(target.tileOverrides),
              }
            : prev.settings,
        };
      });
    },
    [],
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleSetTheme = useCallback(
    (theme: ThemeMode) => handleUpdateSettings({ theme }),
    [handleUpdateSettings],
  );

  const handleSetLanguage = useCallback(
    (language: LanguageCode) => handleUpdateSettings({ language }),
    [handleUpdateSettings],
  );

  const handleFactoryReset = useCallback(() => {
    setState((prev) => {
      const fresh = createDefaultState();
      return {
        ...fresh,
        settings: {
          ...fresh.settings,
          theme: prev.settings.theme,
          language: prev.settings.language,
        },
      };
    });
    setEditingPresetId(null);
    setConfirmFactoryResetOpen(false);
    archivedMatchRoundRef.current = null;
    showToast(t.toastDefaultsRestored);
  }, [showToast, t.toastDefaultsRestored]);

  const handleCopySummary = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(t.toastSummaryCopied);
      } catch {
        showToast(t.toastCopyUnavailable);
      }
    },
    [showToast, t.toastSummaryCopied, t.toastCopyUnavailable],
  );

  const recentRounds = useMemo(() => [...state.rounds].reverse(), [state.rounds]);
  const headerMeta =
    activeTab === 'table'
      ? t.firstTo(state.settings.maxPoints)
      : activeTab === 'history'
        ? t.roundsCount(state.rounds.length)
        : activeTab === 'settings'
          ? t.settingsSubtitle
          : editingPreset
            ? editingPreset.name
            : t.rulesSubtitle;

  return (
    <div className="app-outer">
      <div className="phone-shell">
        {toast && <div className="toast">{toast}</div>}

        <header className="app-header">
          <div className="brand-lockup">
            <div className="brand-title">{t.appName}</div>
            <div className="brand-meta tabular">{headerMeta}</div>
          </div>
        </header>

        <main className="view-scroll">
          {activeTab === 'table' && (
            <ScoreboardView
              teams={state.teams}
              scores={scores}
              seriesWins={state.seriesWins}
              maxPoints={state.settings.maxPoints}
              activeTeamId={state.activeTeamId}
              activePreset={activePreset}
              shortcuts={state.shortcuts}
              recentRounds={recentRounds}
              t={t}
              onSelectTeam={(teamId) =>
                setState((prev) => ({ ...prev, activeTeamId: teamId }))
              }
              onAddManual={(pts, label) =>
                addRound(state.activeTeamId, pts, 'manual', label)
              }
              onApplyShortcut={(sc) =>
                addRound(state.activeTeamId, sc.points, 'shortcut', sc.name, sc)
              }
              onOpenScanner={() => setScannerOpen(true)}
              onOpenAddShortcut={() => {
                setShortcutTargetPresetId(state.settings.activePresetId);
                setEditingShortcut(null);
                setShortcutModalOpen(true);
              }}
              onOpenPresets={() => {
                setEditingPresetId(null);
                setActiveTab('rules');
              }}
              onOpenHistory={() => setActiveTab('history')}
              onUndoLast={handleUndoLast}
              onRequestReset={handleRequestReset}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              teams={state.teams}
              scores={scores}
              rounds={state.rounds}
              matchArchive={state.matchArchive}
              language={state.settings.language}
              t={t}
              onDeleteRound={handleDeleteRound}
              onUndoLast={handleUndoLast}
              onDeleteArchivedMatch={(id) =>
                setState((prev) => ({
                  ...prev,
                  matchArchive: prev.matchArchive.filter((m) => m.id !== id),
                }))
              }
              onCopySummary={handleCopySummary}
            />
          )}

          {activeTab === 'rules' && !editingPreset && (
            <PresetsListView
              presets={state.presets}
              activePresetId={state.settings.activePresetId}
              language={state.settings.language}
              t={t}
              onSelectPreset={(presetId) => setEditingPresetId(presetId)}
              onNewPreset={() => setPresetModalOpen(true)}
            />
          )}

          {activeTab === 'rules' && editingPreset && (
            <PresetConfigView
              preset={editingPreset}
              isActive={state.settings.activePresetId === editingPreset.id}
              language={state.settings.language}
              t={t}
              onBack={() => setEditingPresetId(null)}
              onActivate={() => handleActivatePreset(editingPreset)}
              onUpdatePreset={(patch) =>
                handleUpdatePreset(editingPreset.id, patch)
              }
              onAddShortcut={() => {
                setShortcutTargetPresetId(editingPreset.id);
                setEditingShortcut(null);
                setShortcutModalOpen(true);
              }}
              onEditShortcut={(sc) => {
                setShortcutTargetPresetId(editingPreset.id);
                setEditingShortcut(sc);
                setShortcutModalOpen(true);
              }}
              onDeleteShortcut={(shortcutId) =>
                handleDeleteShortcutFromPreset(editingPreset.id, shortcutId)
              }
              onAddTileOverride={() => {
                setOverrideTargetPresetId(editingPreset.id);
                setEditingTileOverride(null);
                setTileOverrideModalOpen(true);
              }}
              onEditTileOverride={(rule) => {
                setOverrideTargetPresetId(editingPreset.id);
                setEditingTileOverride(rule);
                setTileOverrideModalOpen(true);
              }}
              onDeleteTileOverride={(ruleId) =>
                handleDeleteTileOverride(editingPreset.id, ruleId)
              }
              onDeletePreset={() => handleDeletePreset(editingPreset.id)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              settings={state.settings}
              t={t}
              onSetTheme={handleSetTheme}
              onSetLanguage={handleSetLanguage}
              onUpdateSettings={handleUpdateSettings}
              onRequestFactoryReset={() => setConfirmFactoryResetOpen(true)}
            />
          )}
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelect={(tab) => {
            if (tab === 'rules' && activeTab !== 'rules') {
              setEditingPresetId(null);
            }
            setActiveTab(tab);
          }}
          roundsCount={state.rounds.length}
          t={t}
        />

        {scannerOpen && (
          <ScannerView
            teams={state.teams}
            activeTeamId={state.activeTeamId}
            dominoSet={state.settings.dominoSet}
            doubleBlankValue={state.settings.doubleBlankValue}
            tileOverrides={state.settings.tileOverrides}
            defaultPolarity={state.settings.defaultPolarity}
            defaultSensitivity={state.settings.scannerSensitivity}
            shortcuts={state.shortcuts}
            t={t}
            onClose={() => setScannerOpen(false)}
            onSelectTeam={(teamId) =>
              setState((prev) => ({ ...prev, activeTeamId: teamId }))
            }
            onChangeDominoSet={(dominoSet: DominoSet) => {
              if (state.settings.activePresetId) {
                handleUpdatePreset(state.settings.activePresetId, { dominoSet });
              } else {
                handleUpdateSettings({ dominoSet });
              }
            }}
            onCommitScan={(totalPoints, unitCount, mode, bonus) => {
              const label = bonus
                ? mode === 'tiles'
                  ? t.scanTilesComboLabel(unitCount, bonus.name)
                  : t.scanComboLabel(unitCount, bonus.name)
                : mode === 'tiles'
                  ? t.scanTilesLabel(unitCount)
                  : t.scanPipsLabel(unitCount);
              addRound(state.activeTeamId, totalPoints, 'scan', label, bonus);
            }}
            onUpdateScannerPrefs={(polarity: TilePolarity, sens: number) =>
              handleUpdateSettings({
                defaultPolarity: polarity,
                scannerSensitivity: sens,
              })
            }
          />
        )}

        {tileOverrideModalOpen && overrideTargetPresetId && (
          <TileOverrideModal
            dominoSet={
              state.presets.find((p) => p.id === overrideTargetPresetId)
                ?.dominoSet ?? state.settings.dominoSet
            }
            initial={editingTileOverride}
            t={t}
            onClose={() => {
              setTileOverrideModalOpen(false);
              setEditingTileOverride(null);
              setOverrideTargetPresetId(null);
            }}
            onSave={handleSaveTileOverride}
            onDelete={(id) =>
              handleDeleteTileOverride(overrideTargetPresetId, id)
            }
          />
        )}

        {shortcutModalOpen && (
          <ShortcutModal
            initial={editingShortcut}
            t={t}
            onClose={() => {
              setShortcutModalOpen(false);
              setEditingShortcut(null);
              setShortcutTargetPresetId(null);
            }}
            onSave={handleSaveShortcut}
            onDelete={
              shortcutTargetPresetId
                ? (id) =>
                    handleDeleteShortcutFromPreset(shortcutTargetPresetId, id)
                : undefined
            }
          />
        )}

        {presetModalOpen && (
          <PresetModal
            teams={state.teams}
            maxPoints={state.settings.maxPoints}
            shortcuts={state.shortcuts}
            t={t}
            onClose={() => setPresetModalOpen(false)}
            onSave={handleSaveNewPreset}
          />
        )}

        {confirmResetOpen && (
          <ConfirmModal
            title={t.resetMatchTitle}
            message={t.resetMatchMessage(state.rounds.length)}
            confirmLabel={t.resetMatchConfirm}
            cancelLabel={t.cancel}
            onCancel={() => setConfirmResetOpen(false)}
            onConfirm={handleResetMatch}
          />
        )}

        {confirmFactoryResetOpen && (
          <ConfirmModal
            title={t.restoreDefaultsTitle}
            message={t.restoreDefaultsMessage}
            confirmLabel={t.restoreConfirm}
            cancelLabel={t.cancel}
            onCancel={() => setConfirmFactoryResetOpen(false)}
            onConfirm={handleFactoryReset}
          />
        )}

        {winnerId && (
          <VictoryModal
            winner={state.teams[winnerId]}
            loser={state.teams[winnerId === 'teamA' ? 'teamB' : 'teamA']}
            winnerScore={scores[winnerId]}
            loserScore={scores[winnerId === 'teamA' ? 'teamB' : 'teamA']}
            roundsCount={state.rounds.length}
            t={t}
            onRematch={handleResetMatch}
            onUndoLast={handleUndoLast}
          />
        )}
      </div>
    </div>
  );
}
