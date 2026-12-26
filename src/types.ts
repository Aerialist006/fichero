export type TeamId = 'teamA' | 'teamB';

export type TabId = 'table' | 'history' | 'rules' | 'settings';

export type StartTabId = 'table' | 'history' | 'rules';

export type TilePolarity = 'auto' | 'dark-pips' | 'light-pips';

export type DominoSet = 'double-6' | 'double-9';

export type RoundSource = 'manual' | 'scan' | 'shortcut';

export type ThemeMode = 'light' | 'dark';

export type LanguageCode = 'en' | 'es';

export interface TeamConfig {
  id: TeamId;
  name: string;
}

export interface ShortcutRule {
  id: string;
  name: string;
  points: number;
  note?: string;
}

/** Custom point override for a specific paired tile `[a|b]` (order-independent). */
export interface TileOverrideRule {
  id: string;
  a: number;
  b: number;
  points: number;
}

export interface MatchPreset {
  id: string;
  name: string;
  description?: string;
  teamAName: string;
  teamBName: string;
  maxPoints: number;
  dominoSet: DominoSet;
  /** Special value for double blank `[0|0]`. `null` or `0` counts as 0. */
  doubleBlankValue: number;
  tileOverrides: TileOverrideRule[];
  shortcuts: ShortcutRule[];
  isBuiltIn?: boolean;
  defaultPolarity?: TilePolarity;
}

export interface RoundEntry {
  id: string;
  roundNumber: number;
  teamId: TeamId;
  points: number;
  source: RoundSource;
  label: string;
  shortcutId?: string;
  shortcutBonus?: number;
  timestamp: number;
}

export interface CompletedMatch {
  id: string;
  presetName: string;
  teamA: TeamConfig;
  teamB: TeamConfig;
  teamAScore: number;
  teamBScore: number;
  maxPoints: number;
  winnerId: TeamId;
  roundsCount: number;
  rounds: RoundEntry[];
  finishedAt: number;
}

export interface AppSettings {
  maxPoints: number;
  dominoSet: DominoSet;
  doubleBlankValue: number;
  tileOverrides: TileOverrideRule[];
  theme: ThemeMode;
  language: LanguageCode;
  hapticsEnabled: boolean;
  confirmBeforeReset: boolean;
  defaultStartTab: StartTabId;
  defaultPolarity: TilePolarity;
  scannerSensitivity: number; // 0.1 - 0.95
  autoSwitchActiveTeam: boolean;
  activePresetId: string | null;
}

export interface AppState {
  version: number;
  teams: {
    teamA: TeamConfig;
    teamB: TeamConfig;
  };
  settings: AppSettings;
  shortcuts: ShortcutRule[];
  presets: MatchPreset[];
  rounds: RoundEntry[];
  activeTeamId: TeamId;
  seriesWins: {
    teamA: number;
    teamB: number;
  };
  matchArchive: CompletedMatch[];
}

export interface DetectedPip {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  r: number; // normalized relative to min(width, height)
  confidence: number;
  manual?: boolean;
}

export interface DominoEnd {
  id: string;
  x: number; // normalized top-left x (0..1)
  y: number; // normalized top-left y (0..1)
  width: number; // normalized width (0..1)
  height: number; // normalized height (0..1)
  value: number; // 0..6 (double-6) or 0..9 (double-9)
}

export interface PairedDominoTile {
  id: string;
  orientation: 'H' | 'V';
  endA: DominoEnd;
  endB: DominoEnd;
  dividerX: number; // normalized center x (0..1)
  dividerY: number; // normalized center y (0..1)
  defaultPoints: number;
  finalPoints: number;
  overrideApplied: boolean;
  confidence: number;
  manual?: boolean;
}

export interface DetectedTile {
  x: number; // normalized center x (0..1)
  y: number; // normalized center y (0..1)
  width: number; // normalized width (0..1)
  height: number; // normalized height (0..1)
  confidence: number;
  classId: number;
  label: string;
  pipCount?: number | null;
}

export interface PipDetectionResult {
  pips: DetectedPip[];
  pairedTiles?: PairedDominoTile[];
  tiles?: DetectedTile[];
  backend?: 'onnx' | 'rust-cv' | 'web-cv';
  modelLoaded?: boolean;
  polarityUsed: 'dark-pips' | 'light-pips';
  width: number;
  height: number;
  processingMs: number;
  contrastThreshold: number;
}
