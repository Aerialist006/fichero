import type { AppState, MatchPreset, ShortcutRule } from '../types';
import { cloneTileOverrides } from '../lib/tileRules';

export const MAX_POINTS_OPTIONS = [100, 150, 200, 300, 500];
export const DOUBLE_BLANK_OPTIONS = [0, 10, 20, 25, 30];

export const DOMINICAN_SHORTCUTS: ShortcutRule[] = [
  {
    id: 'sc-capicua',
    name: 'Capicúa',
    points: 30,
    note: 'Winning tile plays on either open end',
  },
  {
    id: 'sc-pase',
    name: 'Pase',
    points: 10,
    note: 'Opponent forced to pass',
  },
  {
    id: 'sc-paso-corrido',
    name: 'Paso Corrido',
    points: 20,
    note: 'All three other players pass in a row',
  },
  {
    id: 'sc-chuchazo',
    name: 'Chuchazo',
    points: 30,
    note: 'Win with a double blank tile',
  },
  {
    id: 'sc-trancado',
    name: 'Trancado',
    points: 25,
    note: 'Bonus on a blocked game win',
  },
];

export const CUBAN_SHORTCUTS: ShortcutRule[] = [
  {
    id: 'sc-cu-capicua',
    name: 'Capicúa',
    points: 30,
    note: 'Final tile fits either open end',
  },
  {
    id: 'sc-cu-pase',
    name: 'Pase',
    points: 10,
    note: 'Opponent forced to pass',
  },
  {
    id: 'sc-cu-trancado',
    name: 'Trancado',
    points: 25,
    note: 'Bonus on a blocked game win',
  },
];

export const PR_SHORTCUTS: ShortcutRule[] = [
  {
    id: 'sc-pr-capicua',
    name: 'Capicúa',
    points: 30,
    note: 'Final tile fits either open end',
  },
  {
    id: 'sc-pr-chuchazo',
    name: 'Chuchazo',
    points: 100,
    note: 'Finish the hand on double blank',
  },
  {
    id: 'sc-pr-pase',
    name: 'Pase',
    points: 25,
    note: 'First pass bonus',
  },
  {
    id: 'sc-pr-trancado',
    name: 'Trancado',
    points: 50,
    note: 'Blocked game sweep bonus',
  },
];

export const CASUAL_SHORTCUTS: ShortcutRule[] = [
  {
    id: 'sc-cas-capicua',
    name: 'Capicúa',
    points: 20,
    note: 'Two-ended winning play',
  },
  {
    id: 'sc-cas-doble0',
    name: 'Doble Cero',
    points: 10,
    note: 'Double blank finish bonus',
  },
  {
    id: 'sc-cas-pase',
    name: 'Pase',
    points: 5,
    note: 'Quick pass bonus',
  },
];

export function cloneShortcuts(shortcuts: ShortcutRule[]): ShortcutRule[] {
  return shortcuts.map((s) => ({ ...s }));
}

export const BUILT_IN_PRESETS: MatchPreset[] = [
  {
    id: 'preset-dominican',
    name: 'Dominican Classic',
    description: 'Standard 200-point table rules',
    teamAName: 'Nosotros',
    teamBName: 'Ellos',
    maxPoints: 200,
    dominoSet: 'double-6',
    doubleBlankValue: 0,
    tileOverrides: [],
    shortcuts: cloneShortcuts(DOMINICAN_SHORTCUTS),
    defaultPolarity: 'auto',
    isBuiltIn: true,
  },
  {
    id: 'preset-cuban',
    name: 'Cuban Double-9',
    description: 'Cuban 55-tile set (ends 0–9)',
    teamAName: 'Nosotros',
    teamBName: 'Ellos',
    maxPoints: 100,
    dominoSet: 'double-9',
    doubleBlankValue: 0,
    tileOverrides: [],
    shortcuts: cloneShortcuts(CUBAN_SHORTCUTS),
    defaultPolarity: 'auto',
    isBuiltIn: true,
  },
  {
    id: 'preset-pr',
    name: 'Puerto Rican Mesa',
    description: 'Chuchazo +100 and first-pass bonus',
    teamAName: 'Casa',
    teamBName: 'Visita',
    maxPoints: 200,
    dominoSet: 'double-6',
    doubleBlankValue: 0,
    tileOverrides: [],
    shortcuts: cloneShortcuts(PR_SHORTCUTS),
    defaultPolarity: 'auto',
    isBuiltIn: true,
  },
  {
    id: 'preset-casual',
    name: 'Quick 100',
    description: 'Short game with simple bonuses',
    teamAName: 'Team A',
    teamBName: 'Team B',
    maxPoints: 100,
    dominoSet: 'double-6',
    doubleBlankValue: 0,
    tileOverrides: [],
    shortcuts: cloneShortcuts(CASUAL_SHORTCUTS),
    defaultPolarity: 'auto',
    isBuiltIn: true,
  },
];

export function createDefaultState(): AppState {
  const initialPreset = BUILT_IN_PRESETS[0];
  return {
    version: 4,
    teams: {
      teamA: {
        id: 'teamA',
        name: initialPreset.teamAName,
      },
      teamB: {
        id: 'teamB',
        name: initialPreset.teamBName,
      },
    },
    settings: {
      maxPoints: initialPreset.maxPoints,
      dominoSet: initialPreset.dominoSet,
      doubleBlankValue: initialPreset.doubleBlankValue,
      tileOverrides: cloneTileOverrides(initialPreset.tileOverrides),
      theme: 'light',
      language: 'en',
      hapticsEnabled: true,
      confirmBeforeReset: true,
      defaultStartTab: 'table',
      defaultPolarity: 'auto',
      scannerSensitivity: 0.55,
      autoSwitchActiveTeam: false,
      activePresetId: initialPreset.id,
    },
    shortcuts: cloneShortcuts(initialPreset.shortcuts),
    presets: BUILT_IN_PRESETS.map((p) => ({
      ...p,
      tileOverrides: cloneTileOverrides(p.tileOverrides),
      shortcuts: cloneShortcuts(p.shortcuts),
    })),
    rounds: [],
    activeTeamId: 'teamA',
    seriesWins: {
      teamA: 0,
      teamB: 0,
    },
    matchArchive: [],
  };
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
