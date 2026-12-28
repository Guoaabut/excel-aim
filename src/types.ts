export type SheetId = 'scatter' | 'grid' | 'decoy' | 'pivot';

export type ThemeId = 'excel' | 'wps' | 'feishu';

export type GamePreset = 'native' | 'valorant' | 'cs2' | 'apex' | 'ow2' | 'cm360';

export type AimInputMode = 'fps' | 'direct2d';

export type RoundMode = 'timed60' | 'endless';

export type TargetSizePreset = 'tiny' | 'standard' | 'large';

export type CrosshairStyle = 'stealth' | 'fps';

export interface CrosshairConfig {
  style: CrosshairStyle;
  color: string;
  size: number;
  thickness: number;
  gap: number;
  dot: boolean;
}

export interface SensitivityConfig {
  game: GamePreset;
  nativeScale: number; // Multiplier for native OS mouse movement (1.0 = exact 1:1)
  dpi: number;
  inGameSens: number;
  cmPer360: number;
  fov: number; // Horizontal FOV in degrees (e.g. 103 for Valorant)
}

export interface AppSettings {
  theme: ThemeId;
  inputMode: AimInputMode;
  roundMode: RoundMode;
  targetSize: TargetSizePreset;
  missPenalty: number;
  soundEnabled: boolean;
  soundVolume: number;
  sensitivity: SensitivityConfig;
  crosshair: CrosshairConfig;
  autoDecoyOnBlur: boolean;
  windowTitle: string;
}

export interface LiveRoundState {
  status: 'idle' | 'running' | 'finished';
  timeLeft: number; // Seconds remaining in timed60, or elapsed seconds in endless
  hits: number;
  misses: number;
  clicks: number;
  score: number;
  streak: number;
  accuracy: number; // 0 - 100
  kpm: number; // Kills (hits) per minute
  avgTtkMs: number;
  pointerLocked: boolean;
  selectedCellRef: string; // e.g. "F14"
  formulaText: string; // e.g. "=SUM(C2:C18)"
}

export interface RunRecord {
  id: string;
  timestamp: number;
  sheetMode: 'scatter' | 'grid';
  inputMode: AimInputMode;
  targetSize: TargetSizePreset;
  durationSec: number;
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  kpm: number;
  avgTtkMs: number;
  cmPer360: number;
}

/** Modular training mode contract for future Gridshot / Microshot expansion */
export interface AimModeConfig {
  id: string;
  name: string;
  targetCount: number;
  minSpacingDeg: number;
  spawnRangeXDeg: number;
  spawnRangeYDeg: number;
}

export interface DecoyTableData {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ArenaSheetProps {
  settings: AppSettings;
  isActive: boolean;
  resetToken: number;
  onLiveStateChange: (state: LiveRoundState) => void;
  onRoundComplete: (record: Omit<RunRecord, 'id' | 'timestamp'>) => void;
  onBossKey: () => void;
}

export interface TauriBridge {
  isTauri: () => boolean;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  startDragWindow: () => Promise<void>;
  onWindowBlur: (cb: () => void) => Promise<() => void>;
  saveTextFile: (defaultName: string, content: string) => Promise<boolean>;
  openCsvFile: () => Promise<{ name: string; content: string } | null>;
  loadPersistedJson: <T>(key: string) => Promise<T | null>;
  savePersistedJson: <T>(key: string, data: T) => Promise<void>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'excel',
  inputMode: 'fps',
  roundMode: 'timed60',
  targetSize: 'standard',
  missPenalty: 250,
  soundEnabled: false,
  soundVolume: 0.2,
  sensitivity: {
    game: 'native',
    nativeScale: 1,
    dpi: 800,
    inGameSens: 0.35,
    cmPer360: 46.66,
    fov: 103,
  },
  crosshair: {
    style: 'stealth',
    color: '#00d26a',
    size: 6,
    thickness: 2,
    gap: 2,
    dot: true,
  },
  autoDecoyOnBlur: true,
  windowTitle: '2026_Q4_部门预算核算.xlsx - Excel',
};

export const INITIAL_LIVE_STATE: LiveRoundState = {
  status: 'idle',
  timeLeft: 60,
  hits: 0,
  misses: 0,
  clicks: 0,
  score: 0,
  streak: 0,
  accuracy: 100,
  kpm: 0,
  avgTtkMs: 0,
  pointerLocked: false,
  selectedCellRef: 'D8',
  formulaText: '=CORREL(B2:B24,C2:C24)',
};
