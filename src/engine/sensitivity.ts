import type { GamePreset, SensitivityConfig } from '../types';

/**
 * Degrees of yaw rotation per single in-game mouse count for each supported FPS game.
 * - Valorant: 0.07 deg/count
 * - CS2 / Source: 0.022 deg/count
 * - Apex Legends: 0.022 deg/count
 * - Overwatch 2: 0.0066 deg/count
 */
export const GAME_YAW_MAP: Record<Exclude<GamePreset, 'cm360' | 'native'>, number> = {
  valorant: 0.07,
  cs2: 0.022,
  apex: 0.022,
  ow2: 0.0066,
};

const CM_PER_INCH = 2.54;
const DEG_TO_RAD = Math.PI / 180;
const MIN_POSITIVE = 1e-6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safePositive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > MIN_POSITIVE ? value : fallback;
}

/**
 * Computes physical centimeters of mouse travel required for a full 360-degree turn.
 */
export function calculateCmPer360(
  game: GamePreset,
  dpi: number,
  inGameSens: number,
  fallbackCm360 = 40
): number {
  if (game === 'native') {
    return 0;
  }
  const safeFallback = safePositive(fallbackCm360, 40);
  if (game === 'cm360') {
    return Number(safeFallback.toFixed(2));
  }

  const yaw = GAME_YAW_MAP[game];
  const safeDpi = safePositive(dpi, 800);
  const safeSens = safePositive(inGameSens, 1);

  const cmPer360 = (360 * CM_PER_INCH) / (safeDpi * safeSens * yaw);
  return Number(cmPer360.toFixed(2));
}

/**
 * Converts a target cm/360 distance back into the corresponding in-game sensitivity value.
 */
export function calculateSensFromCm360(
  game: GamePreset,
  dpi: number,
  cmPer360: number
): number {
  if (game === 'native') {
    return 1;
  }
  const safeCm = safePositive(cmPer360, 40);
  if (game === 'cm360') {
    return Number(safeCm.toFixed(2));
  }

  const yaw = GAME_YAW_MAP[game];
  const safeDpi = safePositive(dpi, 800);

  const sens = (360 * CM_PER_INCH) / (safeDpi * safeCm * yaw);
  return Number(sens.toFixed(4));
}

/**
 * Returns degrees rotated per raw mouse count using:
 *   360 / ((cmPer360 / 2.54) * dpi)
 */
export function degPerCount(config: SensitivityConfig): number {
  const safeDpi = safePositive(config.dpi, 800);
  const effectiveCm360 =
    Number.isFinite(config.cmPer360) && config.cmPer360 > MIN_POSITIVE
      ? config.cmPer360
      : calculateCmPer360(config.game, safeDpi, config.inGameSens, 40);

  return 360 / ((effectiveCm360 / CM_PER_INCH) * safeDpi);
}

/**
 * Projects relative 3D camera angles (yaw, pitch in degrees) onto a 2D viewport plane
 * using true perspective/tangent projection matching 3D FPS games:
 *   f  = (viewportWidthPx / 2) / tan(fovRad / 2)
 *   dx = f * tan(relYawRad)
 *   dy = f * tan(relPitchRad) / cos(relYawRad)
 */
export function projectAngleToPlane(
  relYawDeg: number,
  relPitchDeg: number,
  fovDeg: number,
  viewportWidthPx: number
): { dx: number; dy: number } {
  const safeFovDeg = clamp(Number.isFinite(fovDeg) ? fovDeg : 103, 30, 150);
  const safeWidth = safePositive(viewportWidthPx, 1);

  const fovRad = safeFovDeg * DEG_TO_RAD;
  const f = safeWidth / 2 / Math.tan(fovRad / 2);

  // Clamp angles shy of +/-90 deg to prevent tangent/cosine singularities behind the camera
  const clampedYawRad = clamp(relYawDeg, -84, 84) * DEG_TO_RAD;
  const clampedPitchRad = clamp(relPitchDeg, -84, 84) * DEG_TO_RAD;

  const cosYaw = Math.max(0.05, Math.cos(clampedYawRad));
  const dx = f * Math.tan(clampedYawRad);
  const dy = (f * Math.tan(clampedPitchRad)) / cosYaw;

  return { dx, dy };
}

/**
 * Computes focal length in pixels for a horizontal FOV and viewport width.
 */
export function focalLengthPx(fovDeg: number, viewportWidthPx: number): number {
  const safeFovDeg = clamp(Number.isFinite(fovDeg) ? fovDeg : 103, 30, 150);
  const safeWidth = safePositive(viewportWidthPx, 1);
  return safeWidth / 2 / Math.tan((safeFovDeg * DEG_TO_RAD) / 2);
}

/**
 * Projects an angular radius (in degrees) at a given horizontal yaw offset to screen pixels.
 */
export function projectAngularRadiusPx(
  radiusDeg: number,
  relYawDeg: number,
  fovDeg: number,
  viewportWidthPx: number
): number {
  const f = focalLengthPx(fovDeg, viewportWidthPx);
  const clampedYawRad = clamp(relYawDeg, -84, 84) * DEG_TO_RAD;
  const cosYaw = Math.max(0.15, Math.cos(clampedYawRad));
  return Math.max(2, (f * Math.tan(Math.max(0.05, radiusDeg) * DEG_TO_RAD)) / cosYaw);
}

/**
 * Advances camera angles in native OS sensitivity mode so that moving the mouse
 * by (dxCssPx, dyCssPx) moves the projected 2D Excel plane by the exact same
 * pixel distance (1:1 with native Windows pointer speed).
 */
export function stepNativeCameraAngles(
  yawDeg: number,
  pitchDeg: number,
  dxCssPx: number,
  dyCssPx: number,
  fovDeg: number,
  viewportWidthPx: number,
  maxYawDeg: number,
  maxPitchDeg: number
): { yawDeg: number; pitchDeg: number } {
  const f = focalLengthPx(fovDeg, viewportWidthPx);
  const yawRad = clamp(yawDeg, -84, 84) * DEG_TO_RAD;
  const pitchRad = clamp(pitchDeg, -84, 84) * DEG_TO_RAD;

  const curScreenX = f * Math.tan(yawRad);
  const curScreenY = (f * Math.tan(pitchRad)) / Math.max(0.05, Math.cos(yawRad));

  const nextScreenX = curScreenX + dxCssPx;
  const nextScreenY = curScreenY + dyCssPx;

  const nextYawDeg = clamp(Math.atan(nextScreenX / f) / DEG_TO_RAD, -maxYawDeg, maxYawDeg);
  const nextYawRad = nextYawDeg * DEG_TO_RAD;
  const nextPitchDeg = clamp(
    Math.atan((nextScreenY * Math.cos(nextYawRad)) / f) / DEG_TO_RAD,
    -maxPitchDeg,
    maxPitchDeg
  );

  return { yawDeg: nextYawDeg, pitchDeg: nextPitchDeg };
}
