import type { AppState, MatchPreset } from '../types';
import { BUILT_IN_PRESETS, createDefaultState } from '../data/defaults';
import { cloneTileOverrides } from './tileRules';

const STORAGE_KEY = 'fichero_app_state_v1';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

function hydrateState(raw: string | null): AppState {
  const fallback = createDefaultState();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const startTab = parsed.settings?.defaultStartTab;
    return {
      ...fallback,
      ...parsed,
      version: 4,
      teams: {
        teamA: {
          id: 'teamA',
          name: parsed.teams?.teamA?.name ?? fallback.teams.teamA.name,
        },
        teamB: {
          id: 'teamB',
          name: parsed.teams?.teamB?.name ?? fallback.teams.teamB.name,
        },
      },
      settings: {
        maxPoints: parsed.settings?.maxPoints ?? fallback.settings.maxPoints,
        dominoSet:
          parsed.settings?.dominoSet === 'double-9' ? 'double-9' : 'double-6',
        doubleBlankValue:
          typeof parsed.settings?.doubleBlankValue === 'number'
            ? parsed.settings.doubleBlankValue
            : 0,
        tileOverrides: Array.isArray(parsed.settings?.tileOverrides)
          ? parsed.settings.tileOverrides
          : [],
        theme: parsed.settings?.theme === 'dark' ? 'dark' : 'light',
        language: parsed.settings?.language === 'es' ? 'es' : 'en',
        hapticsEnabled:
          parsed.settings?.hapticsEnabled ?? fallback.settings.hapticsEnabled,
        confirmBeforeReset:
          parsed.settings?.confirmBeforeReset ??
          fallback.settings.confirmBeforeReset,
        defaultStartTab:
          startTab === 'history' || startTab === 'rules' ? startTab : 'table',
        defaultPolarity:
          parsed.settings?.defaultPolarity ?? fallback.settings.defaultPolarity,
        scannerSensitivity:
          parsed.settings?.scannerSensitivity ??
          fallback.settings.scannerSensitivity,
        autoSwitchActiveTeam:
          parsed.settings?.autoSwitchActiveTeam ??
          fallback.settings.autoSwitchActiveTeam,
        activePresetId:
          parsed.settings?.activePresetId ?? fallback.settings.activePresetId,
      },
      shortcuts: Array.isArray(parsed.shortcuts)
        ? parsed.shortcuts.map((s) => ({
            id: s.id,
            name: s.name,
            points: s.points,
            note: s.note,
          }))
        : fallback.shortcuts,
      presets: (() => {
        if (!Array.isArray(parsed.presets) || parsed.presets.length === 0) {
          return fallback.presets;
        }
        const hydrated: MatchPreset[] = parsed.presets.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          teamAName: p.teamAName,
          teamBName: p.teamBName,
          maxPoints: p.maxPoints,
          dominoSet: p.dominoSet === 'double-9' ? ('double-9' as const) : ('double-6' as const),
          doubleBlankValue:
            typeof p.doubleBlankValue === 'number' ? p.doubleBlankValue : 0,
          tileOverrides: Array.isArray(p.tileOverrides) ? p.tileOverrides : [],
          defaultPolarity: p.defaultPolarity,
          isBuiltIn: p.isBuiltIn,
          shortcuts: Array.isArray(p.shortcuts)
            ? p.shortcuts.map((s) => ({
                id: s.id,
                name: s.name,
                points: s.points,
                note: s.note,
              }))
            : [],
        }));
        // Ensure Cuban Double-9 built-in preset appears when migrating older saved state
        const cuban = BUILT_IN_PRESETS.find((b) => b.id === 'preset-cuban');
        if (cuban && !hydrated.some((p) => p.id === cuban.id)) {
          hydrated.push({
            ...cuban,
            tileOverrides: cloneTileOverrides(cuban.tileOverrides),
            shortcuts: cuban.shortcuts.map((s) => ({ ...s })),
          });
        }
        return hydrated;
      })(),
      rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      seriesWins: {
        teamA: parsed.seriesWins?.teamA ?? 0,
        teamB: parsed.seriesWins?.teamB ?? 0,
      },
      matchArchive: Array.isArray(parsed.matchArchive)
        ? parsed.matchArchive
        : [],
    };
  } catch {
    return fallback;
  }
}

export async function loadAppState(): Promise<AppState> {
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const result = await invoke<string | null>('load_app_state');
      if (result) return hydrateState(result);
    } catch {
      // Fall back to localStorage below
    }
  }
  try {
    return hydrateState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return createDefaultState();
  }
}

export async function saveAppState(state: AppState): Promise<void> {
  const payload = JSON.stringify(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore storage quota errors
  }

  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('save_app_state', { payload });
    } catch {
      // Keep localStorage copy silently
    }
  }
}
