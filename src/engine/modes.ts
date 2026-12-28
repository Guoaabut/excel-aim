import type { AimModeConfig, TargetSizePreset } from '../types';

export const SIXSHOT_MODE: AimModeConfig = {
  id: 'sixshot',
  name: 'Sixshot',
  targetCount: 6,
  minSpacingDeg: 3.4,
  spawnRangeXDeg: 22,
  spawnRangeYDeg: 12,
};

export const TARGET_RADIUS_DEG: Record<TargetSizePreset, number> = {
  tiny: 0.55,
  standard: 0.85,
  large: 1.25,
};

/**
 * Extensible training mode registry for Sixshot and future Gridshot / Microshot scenarios.
 */
export const AIM_MODES: Record<string, AimModeConfig> = {
  sixshot: SIXSHOT_MODE,
  gridshot: {
    id: 'gridshot',
    name: 'Gridshot',
    targetCount: 3,
    minSpacingDeg: 5.5,
    spawnRangeXDeg: 18,
    spawnRangeYDeg: 10,
  },
  microshot: {
    id: 'microshot',
    name: 'Microshot',
    targetCount: 6,
    minSpacingDeg: 2.2,
    spawnRangeXDeg: 10,
    spawnRangeYDeg: 6,
  },
};
