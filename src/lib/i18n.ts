import type { LanguageCode, RoundSource, TeamId } from '../types';

export interface Translations {
  // Header & Nav
  appName: string;
  mainNavAria: string;
  navTable: string;
  navHistory: string;
  navRules: string;
  navSettings: string;
  themeLight: string;
  themeDark: string;
  firstTo: (pts: number) => string;
  roundsCount: (n: number) => string;
  rulesSubtitle: string;
  settingsSubtitle: string;

  // Table (Mesa)
  customRules: string;
  series: string;
  active: string;
  select: string;
  left: (pts: number) => string;
  targetReached: string;
  scoringFor: string;
  tapToSwitch: string;
  shortcutBarAria: string;
  addShortcutShort: string;
  pointsPlaceholder: string;
  pointsInputAria: (team: string) => string;
  addBtn: string;
  addItemBtn: string;
  scanDominoes: string;
  cameraPhotoHint: string;
  undo: string;
  reset: string;
  recentPlays: string;
  viewAll: string;

  // Round labels & source badges
  sourceLabel: (source: RoundSource) => string;
  manualCountLabel: string;
  adjustmentLabel: string;
  manualDeltaLabel: (pts: number) => string;
  scanPipsLabel: (pips: number) => string;
  scanComboLabel: (pips: number, bonusName: string) => string;

  // Scanner
  scanTitle: string;
  backToTable: string;
  flashOn: string;
  flashOff: string;
  readyToScan: string;
  scannerHint: string;
  cameraUnavailable: string;
  cameraDenied: string;
  imageReadError: string;
  captureAndCount: string;
  stop: string;
  newScan: string;
  startCamera: string;
  uploadPhoto: string;
  liveCaptureLabel: string;
  lightPips: string;
  darkPips: string;
  pipsDetected: string;
  ptsWithBonus: (base: number, bonusPts: number, bonusName: string) => string;
  removeOnePipAria: string;
  addOnePipAria: string;
  overlayAria: string;
  tapMarkerHint: string;
  optionalBonus: string;
  addScanToTeam: (pts: number, team: string) => string;
  clear: string;
  tileContrast: string;
  rescan: string;
  polarityAuto: string;
  polarityIvory: string;
  polarityDark: string;
  detectionSensitivity: string;
  debugSamplesLabel: string;
  overlayModeEnds: string;
  overlayModePips: string;
  pairedTilesLabel: (n: number) => string;
  tilesBreakdownHint: string;
  addTileBtn: string;
  editTileTitle: string;
  endALabel: string;
  endBLabel: string;
  standardSumLabel: (pts: number) => string;
  ruleOverrideTag: string;
  noTilesFoundFallback: string;
  dominoSetSection: string;
  double6Label: string;
  double6Hint: string;
  double9Label: string;
  double9Hint: string;
  specialTileRulesSection: string;
  customOverridesLabel: string;
  addOverrideBtn: string;
  noOverridesDesc: string;
  overrideModalAddTitle: string;
  overrideModalEditTitle: string;
  overridePointsLabel: string;
  overrideTilePreview: (a: number, b: number, defPts: number, pts: number) => string;
  scanTilesLabel: (tilesCount: number) => string;
  scanTilesComboLabel: (tilesCount: number, bonusName: string) => string;

  // History
  currentTab: (n: number) => string;
  archiveTab: (n: number) => string;
  scoreLabel: string;
  copy: string;
  remove: string;
  delete: string;
  totalPrefix: string;
  noRoundsTitle: string;
  noRoundsDesc: string;
  noArchiveTitle: string;
  noArchiveDesc: string;
  wonSuffix: string;
  roundsWord: string;

  // Rules / Presets List (Screen 1)
  presetsHeading: (n: number) => string;
  newPresetBtn: string;
  presetsSubtitle: string;
  activeBadge: string;
  vs: string;
  firstToShort: (pts: number) => string;
  shortcutsCount: (n: number) => string;
  configure: string;

  // Preset Config (Screen 2)
  backToPresets: string;
  activeOnTable: string;
  useOnTable: string;
  presetDetails: string;
  presetNameLabel: string;
  noteOptionalLabel: string;
  notePlaceholder: string;
  teamsSection: string;
  team1Label: string;
  team2Label: string;
  defaultTeamA: string;
  defaultTeamB: string;
  maxPointsSection: string;
  customTargetLabel: string;
  shortcutsSection: (n: number) => string;
  addShortcutBtn: string;
  noShortcutsDesc: string;
  edit: string;
  deletePresetBtn: string;

  // Dedicated Settings Page
  generalSection: string;
  languageLabel: string;
  languageDesc: string;
  appearanceLabel: string;
  appearanceDesc: string;
  startTabLabel: string;
  startTabDesc: string;
  behaviorSection: string;
  confirmResetLabel: string;
  confirmResetDesc: string;
  hapticsLabel: string;
  hapticsDesc: string;
  scannerSection: string;
  defaultContrastLabel: string;
  defaultContrastDesc: string;
  dataSection: string;
  restoreDefaultsDesc: string;
  restoreDefaultsBtn: string;
  aboutSection: string;
  versionLabel: string;
  runtimeLabel: string;
  runtimeTauri: string;
  runtimeWeb: string;
  storageLabel: string;
  storageValue: string;
  updatesLabel: string;
  checkForUpdatesBtn: string;
  checkingUpdates: string;
  upToDate: (v: string) => string;
  updateAvailable: (v: string) => string;
  downloadApkBtn: string;
  noReleasesYet: string;
  updateCheckError: string;

  // Shortcut Modal
  editShortcutTitle: string;
  newShortcutTitle: string;
  shortcutNameLabel: string;
  shortcutNamePlaceholder: string;
  shortcutPointsLabel: string;
  shortcutNotePlaceholder: string;
  saveChangesBtn: string;
  closeAria: string;

  // Preset Modal
  newPresetTitle: string;
  newPresetSummary: (a: string, b: string, max: number, count: number) => string;
  presetNamePlaceholder: string;
  presetNotePlaceholder: string;
  createConfigureBtn: string;

  // Confirm Modals
  cancel: string;
  resetMatchTitle: string;
  resetMatchMessage: (n: number) => string;
  resetMatchConfirm: string;
  restoreDefaultsTitle: string;
  restoreDefaultsMessage: string;
  restoreConfirm: string;

  // Victory Modal
  matchComplete: string;
  teamWins: (team: string) => string;
  archivedSummary: (n: number) => string;
  startRematch: string;
  undoWinningPlay: string;

  // Toasts
  toastUndone: string;
  toastRoundRemoved: string;
  toastMatchReset: string;
  toastPresetActivated: (name: string) => string;
  toastPresetCreated: (name: string) => string;
  toastPresetDeleted: string;
  toastShortcutSaved: (name: string, pts: number) => string;
  toastShortcutDeleted: string;
  toastDefaultsRestored: string;
  toastSummaryCopied: string;
  toastCopyUnavailable: string;
}

const EN: Translations = {
  appName: 'Fichero',
  mainNavAria: 'Main navigation',
  navTable: 'Table',
  navHistory: 'History',
  navRules: 'Rules',
  navSettings: 'Settings',
  themeLight: 'Light',
  themeDark: 'Dark',
  firstTo: (pts) => `First to ${pts}`,
  roundsCount: (n) => `${n} ${n === 1 ? 'round' : 'rounds'}`,
  rulesSubtitle: 'Presets & house rules',
  settingsSubtitle: 'App preferences',

  customRules: 'Custom Rules',
  series: 'Series',
  active: 'Active',
  select: 'Select',
  left: (pts) => `${pts} left`,
  targetReached: 'Target',
  scoringFor: 'Scoring for',
  tapToSwitch: 'Tap team above to switch',
  shortcutBarAria: 'Shortcut bonus points',
  addShortcutShort: '+ Add',
  pointsPlaceholder: 'Enter points...',
  pointsInputAria: (team) => `Points for ${team}`,
  addBtn: 'Add',
  addItemBtn: 'Add',
  scanDominoes: 'Scan dominoes',
  cameraPhotoHint: 'Camera / photo →',
  undo: 'Undo',
  reset: 'Reset',
  recentPlays: 'Recent plays',
  viewAll: 'View all',

  sourceLabel: (source) =>
    source === 'scan' ? 'scan' : source === 'shortcut' ? 'shortcut' : 'manual',
  manualCountLabel: 'Manual count',
  adjustmentLabel: 'Adjustment',
  manualDeltaLabel: (pts) => `Manual ${pts > 0 ? `+${pts}` : pts}`,
  scanPipsLabel: (pips) => `Scan (${pips} pips)`,
  scanComboLabel: (pips, bonusName) => `Scan (${pips}) + ${bonusName}`,

  scanTitle: 'Scan dominoes',
  backToTable: 'Table',
  flashOn: 'Flash on',
  flashOff: 'Flash',
  readyToScan: 'Ready to scan',
  scannerHint:
    'Place tiles flat on a contrasting surface, then start the camera or upload a photo.',
  cameraUnavailable: 'Camera API is unavailable here. Upload a photo instead.',
  cameraDenied:
    'Camera access denied or unavailable. Upload a photo of your tiles instead.',
  imageReadError: 'Could not read that image. Select a JPG or PNG photo.',
  captureAndCount: 'Capture & count',
  stop: 'Stop',
  newScan: 'New scan',
  startCamera: 'Start camera',
  uploadPhoto: 'Upload photo',
  liveCaptureLabel: 'Live capture',
  lightPips: 'Light pips',
  darkPips: 'Dark pips',
  pipsDetected: 'pips detected',
  ptsWithBonus: (base, bonusPts, bonusName) =>
    `pts (${base} + ${bonusPts} ${bonusName})`,
  removeOnePipAria: 'Remove one pip',
  addOnePipAria: 'Add one pip',
  overlayAria:
    'Tap empty spot to add pip or tap a detected marker to remove it',
  tapMarkerHint:
    'Tap a marker on the photo to remove it, or tap an empty spot to add a missed pip.',
  optionalBonus: 'Optional shortcut bonus',
  addScanToTeam: (pts, team) => `Add +${pts} to ${team}`,
  clear: 'Clear',
  tileContrast: 'Tile contrast',
  rescan: 'Re-scan',
  polarityAuto: 'Auto',
  polarityIvory: 'Ivory',
  polarityDark: 'Dark',
  detectionSensitivity: 'Detection sensitivity',
  debugSamplesLabel: 'Debug sample photos (local only)',
  overlayModeEnds: 'Ends',
  overlayModePips: 'Pips',
  pairedTilesLabel: (n) => `${n} ${n === 1 ? 'tile' : 'tiles'} paired`,
  tilesBreakdownHint: 'Tap a tile below to edit its ends or remove it.',
  addTileBtn: '+ Add tile',
  editTileTitle: 'Edit tile',
  endALabel: 'End A',
  endBLabel: 'End B',
  standardSumLabel: (pts) => `Standard sum: ${pts}`,
  ruleOverrideTag: 'Rule',
  noTilesFoundFallback: 'No paired tiles detected — showing raw pips. Tap + Add tile to enter manually.',
  dominoSetSection: 'Domino set',
  double6Label: 'Double-6',
  double6Hint: 'Standard (0–6)',
  double9Label: 'Double-9',
  double9Hint: 'Cuban (0–9)',
  specialTileRulesSection: 'Special tile rules',
  customOverridesLabel: 'Custom tile overrides',
  addOverrideBtn: '+ Add rule',
  noOverridesDesc: 'No custom overrides. All other tiles count as A + B.',
  overrideModalAddTitle: 'Add tile rule',
  overrideModalEditTitle: 'Edit tile rule',
  overridePointsLabel: 'Custom points',
  overrideTilePreview: (a, b, defPts, pts) => `[${a}|${b}] normally ${defPts} → counts as ${pts}`,
  scanTilesLabel: (n) => `Scan (${n} ${n === 1 ? 'tile' : 'tiles'})`,
  scanTilesComboLabel: (n, bonusName) => `Scan (${n} ${n === 1 ? 'tile' : 'tiles'}) + ${bonusName}`,

  currentTab: (n) => `Current (${n})`,
  archiveTab: (n) => `Archive (${n})`,
  scoreLabel: 'Score',
  copy: 'Copy',
  remove: 'Remove',
  delete: 'Delete',
  totalPrefix: 'Total',
  noRoundsTitle: 'No rounds logged',
  noRoundsDesc:
    'Enter points, tap a shortcut badge, or scan dominoes on Table.',
  noArchiveTitle: 'No past matches',
  noArchiveDesc:
    'Completed matches are archived automatically when a team reaches max points.',
  wonSuffix: 'won',
  roundsWord: 'rounds',

  presetsHeading: (n) => `Presets (${n})`,
  newPresetBtn: 'New Preset',
  presetsSubtitle:
    'Select a preset to configure team names, max points, and custom shortcuts.',
  activeBadge: 'Active',
  vs: 'vs',
  firstToShort: (pts) => `First to ${pts}`,
  shortcutsCount: (n) => `${n} ${n === 1 ? 'shortcut' : 'shortcuts'}`,
  configure: 'Configure →',

  backToPresets: 'Rules',
  activeOnTable: 'Active on Table',
  useOnTable: 'Use on Table',
  presetDetails: 'Preset details',
  presetNameLabel: 'Preset name',
  noteOptionalLabel: 'Note (optional)',
  notePlaceholder: 'House rules summary',
  teamsSection: 'Teams',
  team1Label: 'Team 1',
  team2Label: 'Team 2',
  defaultTeamA: 'Team A',
  defaultTeamB: 'Team B',
  maxPointsSection: 'Max points per match',
  customTargetLabel: 'Custom target score',
  shortcutsSection: (n) => `Shortcuts (${n})`,
  addShortcutBtn: '+ Add shortcut',
  noShortcutsDesc: 'No shortcuts yet. Add Capicúa, Pase, or custom rules.',
  edit: 'Edit',
  deletePresetBtn: 'Delete this preset',

  generalSection: 'General',
  languageLabel: 'Language',
  languageDesc: 'Interface language (EN / ES)',
  appearanceLabel: 'Theme',
  appearanceDesc: 'Monochrome light or dark surface',
  startTabLabel: 'Default start view',
  startTabDesc: 'Screen opened on launch',
  behaviorSection: 'Behavior',
  confirmResetLabel: 'Confirm before reset',
  confirmResetDesc: 'Ask for confirmation before clearing a match',
  hapticsLabel: 'Haptic feedback',
  hapticsDesc: 'Subtle vibration on supported phones',
  scannerSection: 'Scanner defaults',
  defaultContrastLabel: 'Tile contrast',
  defaultContrastDesc: 'Preferred pip detection mode',
  dataSection: 'Data',
  restoreDefaultsDesc: 'Reset presets, shortcuts, and match history',
  restoreDefaultsBtn: 'Restore defaults',
  aboutSection: 'About',
  versionLabel: 'Version',
  runtimeLabel: 'Runtime',
  runtimeTauri: 'Tauri Native',
  runtimeWeb: 'Web Preview',
  storageLabel: 'Storage',
  storageValue: 'Offline local',
  updatesLabel: 'Updates',
  checkForUpdatesBtn: 'Check for updates',
  checkingUpdates: 'Checking...',
  upToDate: (v) => `Up to date (v${v})`,
  updateAvailable: (v) => `Update available: v${v}`,
  downloadApkBtn: 'Download APK',
  noReleasesYet: 'No releases published yet',
  updateCheckError: 'Could not check for updates',

  editShortcutTitle: 'Edit shortcut',
  newShortcutTitle: 'New shortcut',
  shortcutNameLabel: 'Name',
  shortcutNamePlaceholder: 'Capicúa, Chuchazo, Pase',
  shortcutPointsLabel: 'Points',
  shortcutNotePlaceholder: 'When does this bonus apply?',
  saveChangesBtn: 'Save changes',
  closeAria: 'Close',

  newPresetTitle: 'New preset',
  newPresetSummary: (a, b, max, count) =>
    `Copies current defaults (${a} vs ${b}, first to ${max}, ${count} shortcuts). You can edit everything on the next screen.`,
  presetNamePlaceholder: 'Friday House Rules',
  presetNotePlaceholder: 'Custom scoring note',
  createConfigureBtn: 'Create & configure',

  cancel: 'Cancel',
  resetMatchTitle: 'Reset match?',
  resetMatchMessage: (n) =>
    `This clears all ${n} logged ${n === 1 ? 'round' : 'rounds'} and resets the score to 0–0.`,
  resetMatchConfirm: 'Reset match',
  restoreDefaultsTitle: 'Restore defaults?',
  restoreDefaultsMessage:
    'This resets all presets, shortcuts, and match data back to the initial setup.',
  restoreConfirm: 'Restore',

  matchComplete: 'Match complete',
  teamWins: (team) => `${team} wins`,
  archivedSummary: (n) => `Archived · ${n} ${n === 1 ? 'round' : 'rounds'}`,
  startRematch: 'Start rematch',
  undoWinningPlay: 'Undo winning play',

  toastUndone: 'Last play undone',
  toastRoundRemoved: 'Round removed',
  toastMatchReset: 'Match reset to 0–0',
  toastPresetActivated: (name) => `Activated "${name}"`,
  toastPresetCreated: (name) => `Created "${name}"`,
  toastPresetDeleted: 'Preset deleted',
  toastShortcutSaved: (name, pts) =>
    `Saved "${name}" (${pts >= 0 ? `+${pts}` : pts})`,
  toastShortcutDeleted: 'Shortcut deleted',
  toastDefaultsRestored: 'Defaults restored',
  toastSummaryCopied: 'Summary copied',
  toastCopyUnavailable: 'Copy unavailable',
};

const ES: Translations = {
  appName: 'Fichero',
  mainNavAria: 'Navegación principal',
  navTable: 'Mesa',
  navHistory: 'Historial',
  navRules: 'Reglas',
  navSettings: 'Ajustes',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  firstTo: (pts) => `Primero a ${pts}`,
  roundsCount: (n) => `${n} ${n === 1 ? 'ronda' : 'rondas'}`,
  rulesSubtitle: 'Preajustes y reglas',
  settingsSubtitle: 'Preferencias de la app',

  customRules: 'Reglas propias',
  series: 'Serie',
  active: 'Activo',
  select: 'Elegir',
  left: (pts) => `Faltan ${pts}`,
  targetReached: 'Meta',
  scoringFor: 'Sumando a',
  tapToSwitch: 'Toca un equipo arriba',
  shortcutBarAria: 'Atajos de bonificación',
  addShortcutShort: '+ Añadir',
  pointsPlaceholder: 'Ingresar puntos...',
  pointsInputAria: (team) => `Puntos para ${team}`,
  addBtn: 'Sumar',
  addItemBtn: 'Añadir',
  scanDominoes: 'Escanear dominós',
  cameraPhotoHint: 'Cámara / foto →',
  undo: 'Deshacer',
  reset: 'Reiniciar',
  recentPlays: 'Jugadas recientes',
  viewAll: 'Ver todo',

  sourceLabel: (source) =>
    source === 'scan' ? 'escaneo' : source === 'shortcut' ? 'atajo' : 'manual',
  manualCountLabel: 'Conteo manual',
  adjustmentLabel: 'Ajuste',
  manualDeltaLabel: (pts) => `Manual ${pts > 0 ? `+${pts}` : pts}`,
  scanPipsLabel: (pips) => `Escaneo (${pips} pts)`,
  scanComboLabel: (pips, bonusName) => `Escaneo (${pips}) + ${bonusName}`,

  scanTitle: 'Escanear dominós',
  backToTable: 'Mesa',
  flashOn: 'Flash activo',
  flashOff: 'Flash',
  readyToScan: 'Listo para escanear',
  scannerHint:
    'Coloca las fichas planas sobre una superficie contrastante y abre la cámara o sube una foto.',
  cameraUnavailable:
    'La cámara no está disponible aquí. Sube una foto en su lugar.',
  cameraDenied:
    'Permiso de cámara denegado o no disponible. Sube una foto de tus fichas.',
  imageReadError:
    'No se pudo leer la imagen. Selecciona un archivo JPG o PNG.',
  captureAndCount: 'Capturar y contar',
  stop: 'Detener',
  newScan: 'Nuevo escaneo',
  startCamera: 'Iniciar cámara',
  uploadPhoto: 'Subir foto',
  liveCaptureLabel: 'Captura',
  lightPips: 'Puntos claros',
  darkPips: 'Puntos oscuros',
  pipsDetected: 'puntos detectados',
  ptsWithBonus: (base, bonusPts, bonusName) =>
    `pts (${base} + ${bonusPts} ${bonusName})`,
  removeOnePipAria: 'Quitar un punto',
  addOnePipAria: 'Añadir un punto',
  overlayAria:
    'Toca un espacio vacío para añadir un punto o un marcador para quitarlo',
  tapMarkerHint:
    'Toca un marcador para quitarlo o un espacio vacío para añadir un punto faltante.',
  optionalBonus: 'Bono de atajo opcional',
  addScanToTeam: (pts, team) => `Sumar +${pts} a ${team}`,
  clear: 'Limpiar',
  tileContrast: 'Contraste de fichas',
  rescan: 'Reescanear',
  polarityAuto: 'Auto',
  polarityIvory: 'Marfil',
  polarityDark: 'Oscuras',
  detectionSensitivity: 'Sensibilidad',
  debugSamplesLabel: 'Fotos de prueba (solo local)',
  overlayModeEnds: 'Lados',
  overlayModePips: 'Puntos',
  pairedTilesLabel: (n) => `${n} ${n === 1 ? 'ficha' : 'fichas'}`,
  tilesBreakdownHint: 'Toca una ficha para editar sus lados o quitarla.',
  addTileBtn: '+ Añadir ficha',
  editTileTitle: 'Editar ficha',
  endALabel: 'Lado A',
  endBLabel: 'Lado B',
  standardSumLabel: (pts) => `Suma normal: ${pts}`,
  ruleOverrideTag: 'Regla',
  noTilesFoundFallback: 'No se emparejaron fichas — mostrando puntos sueltos. Toca + Añadir ficha.',
  dominoSetSection: 'Juego de dominó',
  double6Label: 'Doble 6',
  double6Hint: 'Estándar (0–6)',
  double9Label: 'Doble 9',
  double9Hint: 'Cubano (0–9)',
  specialTileRulesSection: 'Reglas especiales de fichas',
  customOverridesLabel: 'Reglas personalizadas',
  addOverrideBtn: '+ Añadir regla',
  noOverridesDesc: 'Sin reglas extra. Las demás fichas suman A + B.',
  overrideModalAddTitle: 'Nueva regla de ficha',
  overrideModalEditTitle: 'Editar regla de ficha',
  overridePointsLabel: 'Puntos personalizados',
  overrideTilePreview: (a, b, defPts, pts) => `[${a}|${b}] normal ${defPts} → vale ${pts}`,
  scanTilesLabel: (n) => `Escaneo (${n} ${n === 1 ? 'ficha' : 'fichas'})`,
  scanTilesComboLabel: (n, bonusName) => `Escaneo (${n}) + ${bonusName}`,

  currentTab: (n) => `Actual (${n})`,
  archiveTab: (n) => `Archivo (${n})`,
  scoreLabel: 'Marcador',
  copy: 'Copiar',
  remove: 'Quitar',
  delete: 'Eliminar',
  totalPrefix: 'Total',
  noRoundsTitle: 'Sin rondas registradas',
  noRoundsDesc:
    'Ingresa puntos, toca un atajo o escanea dominós desde Mesa.',
  noArchiveTitle: 'Sin partidas guardadas',
  noArchiveDesc:
    'Las partidas terminadas se archivan al llegar al puntaje máximo.',
  wonSuffix: 'ganó',
  roundsWord: 'rondas',

  presetsHeading: (n) => `Preajustes (${n})`,
  newPresetBtn: 'Nuevo',
  presetsSubtitle:
    'Elige un preajuste para configurar equipos, puntos máximos y atajos.',
  activeBadge: 'Activo',
  vs: 'vs',
  firstToShort: (pts) => `A ${pts} pts`,
  shortcutsCount: (n) => `${n} ${n === 1 ? 'atajo' : 'atajos'}`,
  configure: 'Editar →',

  backToPresets: 'Reglas',
  activeOnTable: 'Activo en Mesa',
  useOnTable: 'Usar en Mesa',
  presetDetails: 'Detalles',
  presetNameLabel: 'Nombre del preajuste',
  noteOptionalLabel: 'Nota (opcional)',
  notePlaceholder: 'Resumen de reglas',
  teamsSection: 'Equipos',
  team1Label: 'Equipo 1',
  team2Label: 'Equipo 2',
  defaultTeamA: 'Equipo A',
  defaultTeamB: 'Equipo B',
  maxPointsSection: 'Puntos máximos por partida',
  customTargetLabel: 'Meta personalizada',
  shortcutsSection: (n) => `Atajos (${n})`,
  addShortcutBtn: '+ Añadir atajo',
  noShortcutsDesc: 'Sin atajos todavía. Añade Capicúa, Pase o reglas propias.',
  edit: 'Editar',
  deletePresetBtn: 'Eliminar preajuste',

  generalSection: 'General',
  languageLabel: 'Idioma',
  languageDesc: 'Idioma de la interfaz (EN / ES)',
  appearanceLabel: 'Tema',
  appearanceDesc: 'Superficie monocromática clara u oscura',
  startTabLabel: 'Vista inicial',
  startTabDesc: 'Pantalla al abrir la app',
  behaviorSection: 'Comportamiento',
  confirmResetLabel: 'Confirmar reinicio',
  confirmResetDesc: 'Pedir confirmación antes de borrar la partida',
  hapticsLabel: 'Vibración',
  hapticsDesc: 'Vibración suave en teléfonos compatibles',
  scannerSection: 'Escáner',
  defaultContrastLabel: 'Contraste inicial',
  defaultContrastDesc: 'Modo preferido de detección',
  dataSection: 'Datos',
  restoreDefaultsDesc: 'Restablece preajustes, atajos e historial',
  restoreDefaultsBtn: 'Restaurar',
  aboutSection: 'Acerca de',
  versionLabel: 'Versión',
  runtimeLabel: 'Entorno',
  runtimeTauri: 'Tauri nativo',
  runtimeWeb: 'Vista web',
  storageLabel: 'Almacenamiento',
  storageValue: 'Local sin conexión',
  updatesLabel: 'Actualizaciones',
  checkForUpdatesBtn: 'Buscar actualizaciones',
  checkingUpdates: 'Comprobando...',
  upToDate: (v) => `Al día (v${v})`,
  updateAvailable: (v) => `Actualización disponible: v${v}`,
  downloadApkBtn: 'Descargar APK',
  noReleasesYet: 'Sin versiones publicadas',
  updateCheckError: 'No se pudo comprobar',

  editShortcutTitle: 'Editar atajo',
  newShortcutTitle: 'Nuevo atajo',
  shortcutNameLabel: 'Nombre',
  shortcutNamePlaceholder: 'Capicúa, Chuchazo, Pase',
  shortcutPointsLabel: 'Puntos',
  shortcutNotePlaceholder: '¿Cuándo aplica este bono?',
  saveChangesBtn: 'Guardar cambios',
  closeAria: 'Cerrar',

  newPresetTitle: 'Nuevo preajuste',
  newPresetSummary: (a, b, max, count) =>
    `Copia la configuración actual (${a} vs ${b}, a ${max} pts, ${count} atajos). Podrás editar todo en la siguiente pantalla.`,
  presetNamePlaceholder: 'Reglas del viernes',
  presetNotePlaceholder: 'Nota de puntuación',
  createConfigureBtn: 'Crear y editar',

  cancel: 'Cancelar',
  resetMatchTitle: '¿Reiniciar partida?',
  resetMatchMessage: (n) =>
    `Esto borra las ${n} ${n === 1 ? 'ronda registrada' : 'rondas registradas'} y vuelve el marcador a 0–0.`,
  resetMatchConfirm: 'Reiniciar',
  restoreDefaultsTitle: '¿Restaurar valores?',
  restoreDefaultsMessage:
    'Esto restablece todos los preajustes, atajos y datos de la partida.',
  restoreConfirm: 'Restaurar',

  matchComplete: 'Partida terminada',
  teamWins: (team) => `Gana ${team}`,
  archivedSummary: (n) => `Archivada · ${n} ${n === 1 ? 'ronda' : 'rondas'}`,
  startRematch: 'Revancha',
  undoWinningPlay: 'Deshacer última jugada',

  toastUndone: 'Última jugada deshecha',
  toastRoundRemoved: 'Ronda eliminada',
  toastMatchReset: 'Partida reiniciada a 0–0',
  toastPresetActivated: (name) => `Activado "${name}"`,
  toastPresetCreated: (name) => `Creado "${name}"`,
  toastPresetDeleted: 'Preajuste eliminado',
  toastShortcutSaved: (name, pts) =>
    `Guardado "${name}" (${pts >= 0 ? `+${pts}` : pts})`,
  toastShortcutDeleted: 'Atajo eliminado',
  toastDefaultsRestored: 'Valores restaurados',
  toastSummaryCopied: 'Resumen copiado',
  toastCopyUnavailable: 'Copia no disponible',
};

export function getStrings(lang: LanguageCode): Translations {
  return lang === 'es' ? ES : EN;
}

/** Resolves a team display name, falling back cleanly to the localized placeholder when blank. */
export function resolveTeamName(
  name: string | undefined,
  slot: TeamId,
  t: Translations,
): string {
  const trimmed = (name ?? '').trim();
  if (trimmed.length > 0) return trimmed;
  return slot === 'teamA' ? t.defaultTeamA : t.defaultTeamB;
}

const ES_BUILTIN_NOTES: Record<string, string> = {
  'Standard 200-point table rules': 'Reglas estándar a 200 puntos',
  'Cuban 55-tile set (ends 0–9)': 'Juego cubano de 55 fichas (lados 0–9)',
  'Chuchazo +100 and first-pass bonus': 'Chuchazo +100 y bono por primer pase',
  'Short game with simple bonuses': 'Partida rápida con bonos simples',
  'Fast table game with simple bonuses': 'Partida rápida con bonos simples',
  '100 pts · Fast table game with simple bonuses':
    '100 pts · Partida rápida con bonos simples',
  'Winning tile plays on either open end':
    'La ficha ganadora entra por ambos lados',
  'Opponent forced to pass': 'El rival pasa turno',
  'All three other players pass in a row': 'Los tres jugadores pasan seguidos',
  'Win with a double blank tile': 'Ganar con el doble blanco',
  'Bonus on a blocked game win': 'Bono por ganar partida trancada',
  'Final tile fits either open end': 'La última ficha entra por ambos lados',
  'Finish the hand on double blank': 'Cerrar la mano con doble blanco',
  'First pass bonus': 'Bono del primer pase',
  'Blocked game sweep bonus': 'Bono por partida trancada',
  'Two-ended winning play': 'Jugada ganadora a dos puntas',
  'Double blank finish bonus': 'Bono de cierre con doble blanco',
  'Quick pass bonus': 'Bono rápido por pase',
};

/** Translates built-in preset/shortcut descriptions cleanly while preserving custom user text. */
export function localizeBuiltInNote(
  note: string | undefined,
  lang: LanguageCode,
): string | undefined {
  if (!note || lang === 'en') return note;
  return ES_BUILTIN_NOTES[note] ?? note;
}
