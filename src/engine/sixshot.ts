import type {
  AimModeConfig,
  AppSettings,
  LiveRoundState,
  RoundMode,
  RunRecord,
  TargetSizePreset,
} from '../types';
import { SIXSHOT_MODE, TARGET_RADIUS_DEG } from './modes';
import { calculateCmPer360 } from './sensitivity';

export const TIMED_ROUND_DURATION_SEC = 60;
const BASE_HIT_SCORE = 1000;
const STREAK_BONUS_STEP = 25;
const MAX_STREAK_BONUS_COUNT = 20;

export interface AimTarget {
  id: number;
  yawDeg: number;
  pitchDeg: number;
  radiusDeg: number;
  spawnedAtMs: number;
  variant: number;
  /** Optional discrete grid coordinates used by GridSheet */
  gridCol?: number;
  gridRow?: number;
}

export interface GridSpawnBounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  originCol: number;
  originRow: number;
  cellStepYawDeg: number;
  cellStepPitchDeg: number;
}

export interface ShotOutcome {
  hit: boolean;
  ignored: boolean;
  startedRound: boolean;
  hitTarget: AimTarget | null;
  spawnedTarget: AimTarget | null;
  scoreDelta: number;
}

export interface TickResult {
  finished: boolean;
  record?: Omit<RunRecord, 'id' | 'timestamp'>;
}

export interface LiveStateExtras {
  pointerLocked: boolean;
  selectedCellRef: string;
  formulaText: string;
}

export class SixshotSimulation {
  private readonly mode: AimModeConfig;
  private readonly sheetMode: 'scatter' | 'grid';

  private targets: AimTarget[] = [];
  private nextTargetId = 1;

  private status: 'idle' | 'running' | 'finished' = 'idle';
  private startTimeMs: number | null = null;
  private elapsedSec = 0;
  private timeLeft: number = TIMED_ROUND_DURATION_SEC;

  private hits = 0;
  private misses = 0;
  private clicks = 0;
  private score = 0;
  private streak = 0;
  private lastHitTimeMs: number | null = null;
  private ttkTotalMs = 0;
  private ttkCount = 0;

  private targetSize: TargetSizePreset = 'standard';
  private gridBounds: GridSpawnBounds | null = null;

  constructor(
    sheetMode: 'scatter' | 'grid',
    mode: AimModeConfig = SIXSHOT_MODE,
    targetSize: TargetSizePreset = 'standard',
    roundMode: RoundMode = 'timed60',
    gridBounds: GridSpawnBounds | null = null
  ) {
    this.sheetMode = sheetMode;
    this.mode = mode;
    this.targetSize = targetSize;
    this.gridBounds = gridBounds;
    this.reset(targetSize, roundMode, gridBounds);
  }

  public getMode(): AimModeConfig {
    return this.mode;
  }

  public getStatus(): 'idle' | 'running' | 'finished' {
    return this.status;
  }

  public getTargets(): readonly AimTarget[] {
    return this.targets;
  }

  public getElapsedSec(): number {
    return this.elapsedSec;
  }

  public setGridBounds(bounds: GridSpawnBounds | null, respawnIfIdle = false): void {
    this.gridBounds = bounds;
    if (bounds && respawnIfIdle && this.status === 'idle') {
      this.spawnInitialTargets();
    } else if (bounds) {
      // Refresh angular coordinates for existing grid targets when viewport/cell geometry changes
      this.targets = this.targets.map((t) => {
        if (t.gridCol === undefined || t.gridRow === undefined) {
          return t;
        }
        return {
          ...t,
          yawDeg: (t.gridCol - bounds.originCol) * bounds.cellStepYawDeg,
          pitchDeg: (t.gridRow - bounds.originRow) * bounds.cellStepPitchDeg,
        };
      });
    }
  }

  public updateTargetSize(targetSize: TargetSizePreset): void {
    this.targetSize = targetSize;
    const radiusDeg = TARGET_RADIUS_DEG[targetSize];
    this.targets = this.targets.map((t) => ({
      ...t,
      radiusDeg,
    }));
  }

  public syncRoundMode(roundMode: RoundMode): void {
    if (this.status === 'idle') {
      this.timeLeft = roundMode === 'timed60' ? TIMED_ROUND_DURATION_SEC : 0;
    }
  }

  public reset(
    targetSize: TargetSizePreset = this.targetSize,
    roundMode: RoundMode = 'timed60',
    gridBounds: GridSpawnBounds | null = this.gridBounds
  ): void {
    this.targetSize = targetSize;
    this.gridBounds = gridBounds;
    this.status = 'idle';
    this.startTimeMs = null;
    this.elapsedSec = 0;
    this.timeLeft = roundMode === 'timed60' ? TIMED_ROUND_DURATION_SEC : 0;

    this.hits = 0;
    this.misses = 0;
    this.clicks = 0;
    this.score = 0;
    this.streak = 0;
    this.lastHitTimeMs = null;
    this.ttkTotalMs = 0;
    this.ttkCount = 0;

    this.spawnInitialTargets();
  }

  /**
   * Finds the closest circular target covering the given angular aim point (yawDeg, pitchDeg).
   */
  public findCircularHit(aimYawDeg: number, aimPitchDeg: number): AimTarget | null {
    let best: AimTarget | null = null;
    let bestDist = Infinity;

    for (const target of this.targets) {
      const dist = Math.hypot(aimYawDeg - target.yawDeg, aimPitchDeg - target.pitchDeg);
      if (dist <= target.radiusDeg && dist < bestDist) {
        best = target;
        bestDist = dist;
      }
    }

    return best;
  }

  /**
   * Finds a target occupying the specified grid cell (col, row).
   */
  public findGridCellHit(col: number, row: number): AimTarget | null {
    for (const target of this.targets) {
      if (target.gridCol === col && target.gridRow === row) {
        return target;
      }
    }
    return null;
  }

  /**
   * Finds a target whose rectangular angular footprint contains the given aim point.
   */
  public findAngularBoxHit(
    aimYawDeg: number,
    aimPitchDeg: number,
    halfWidthDeg: number,
    halfHeightDeg: number
  ): AimTarget | null {
    for (const target of this.targets) {
      if (
        Math.abs(aimYawDeg - target.yawDeg) <= halfWidthDeg &&
        Math.abs(aimPitchDeg - target.pitchDeg) <= halfHeightDeg
      ) {
        return target;
      }
    }
    return null;
  }

  /**
   * Processes a shot attempt given an optional matched target ID.
   * Clicking the first target while idle starts the round timer.
   * Missing while idle is ignored so acquiring focus/aim before starting does not penalize the player.
   */
  public registerShot(
    hitTargetId: number | null,
    nowMs: number,
    settings: AppSettings
  ): ShotOutcome {
    if (this.status === 'finished') {
      return {
        hit: false,
        ignored: true,
        startedRound: false,
        hitTarget: null,
        spawnedTarget: null,
        scoreDelta: 0,
      };
    }

    const hitIndex =
      hitTargetId !== null ? this.targets.findIndex((t) => t.id === hitTargetId) : -1;

    if (hitIndex === -1) {
      // Ignore misses before the round has begun
      if (this.status === 'idle') {
        return {
          hit: false,
          ignored: true,
          startedRound: false,
          hitTarget: null,
          spawnedTarget: null,
          scoreDelta: 0,
        };
      }

      this.clicks += 1;
      this.misses += 1;
      this.streak = 0;
      const prevScore = this.score;
      const penalty = Math.max(0, settings.missPenalty);
      this.score = Math.max(0, this.score - penalty);

      return {
        hit: false,
        ignored: false,
        startedRound: false,
        hitTarget: null,
        spawnedTarget: null,
        scoreDelta: this.score - prevScore,
      };
    }

    let startedRound = false;
    if (this.status === 'idle') {
      this.status = 'running';
      this.startTimeMs = nowMs;
      this.elapsedSec = 0;
      this.timeLeft = settings.roundMode === 'timed60' ? TIMED_ROUND_DURATION_SEC : 0;
      startedRound = true;
    }

    const hitTarget = this.targets[hitIndex];
    this.clicks += 1;
    this.hits += 1;
    this.streak += 1;

    if (this.lastHitTimeMs !== null) {
      const ttk = Math.max(0, nowMs - this.lastHitTimeMs);
      this.ttkTotalMs += ttk;
      this.ttkCount += 1;
    }
    this.lastHitTimeMs = nowMs;

    const streakBonus =
      Math.min(Math.max(0, this.streak - 1), MAX_STREAK_BONUS_COUNT) * STREAK_BONUS_STEP;
    const scoreDelta = BASE_HIT_SCORE + streakBonus;
    this.score += scoreDelta;

    const remainingTargets = this.targets.filter((t) => t.id !== hitTarget.id);
    const spawnedTarget = this.createNonOverlappingTarget(remainingTargets, hitTarget, nowMs);
    this.targets = [...remainingTargets, spawnedTarget];

    return {
      hit: true,
      ignored: false,
      startedRound,
      hitTarget,
      spawnedTarget,
      scoreDelta,
    };
  }

  /**
   * Advances round timers and returns a RunRecord payload when a timed60 round finishes.
   */
  public tick(nowMs: number, settings: AppSettings): TickResult {
    if (this.status !== 'running' || this.startTimeMs === null) {
      return { finished: false };
    }

    const elapsed = Math.max(0, (nowMs - this.startTimeMs) / 1000);
    this.elapsedSec = elapsed;

    if (settings.roundMode === 'timed60') {
      const remaining = Math.max(0, TIMED_ROUND_DURATION_SEC - elapsed);
      this.timeLeft = remaining;

      if (remaining <= 0) {
        this.status = 'finished';
        this.elapsedSec = TIMED_ROUND_DURATION_SEC;
        this.timeLeft = 0;

        return {
          finished: true,
          record: this.buildRunRecord(settings, TIMED_ROUND_DURATION_SEC),
        };
      }
    } else {
      this.timeLeft = elapsed;
    }

    return { finished: false };
  }

  public buildRunRecord(
    settings: AppSettings,
    durationSec: number = Math.max(1, Math.round(this.elapsedSec))
  ): Omit<RunRecord, 'id' | 'timestamp'> {
    const accuracy = this.getAccuracy();
    const kpm = durationSec > 0 ? (this.hits / durationSec) * 60 : 0;
    const avgTtkMs = this.getAvgTtkMs();
    const cmPer360 =
      settings.sensitivity.game === 'native'
        ? 0
        : settings.sensitivity.cmPer360 > 0
          ? settings.sensitivity.cmPer360
          : calculateCmPer360(
              settings.sensitivity.game,
              settings.sensitivity.dpi,
              settings.sensitivity.inGameSens
            );

    return {
      sheetMode: this.sheetMode,
      inputMode: settings.inputMode,
      targetSize: settings.targetSize,
      durationSec: Number(durationSec.toFixed(1)),
      score: Math.round(this.score),
      hits: this.hits,
      misses: this.misses,
      accuracy: Number(accuracy.toFixed(1)),
      kpm: Number(kpm.toFixed(1)),
      avgTtkMs: Math.round(avgTtkMs),
      cmPer360: Number(cmPer360.toFixed(2)),
    };
  }

  public getLiveState(extras: LiveStateExtras): LiveRoundState {
    const accuracy = this.getAccuracy();
    const kpm = this.elapsedSec > 0.25 ? (this.hits / this.elapsedSec) * 60 : 0;
    const avgTtkMs = this.getAvgTtkMs();

    return {
      status: this.status,
      timeLeft: Number(this.timeLeft.toFixed(1)),
      hits: this.hits,
      misses: this.misses,
      clicks: this.clicks,
      score: Math.round(this.score),
      streak: this.streak,
      accuracy: Number(accuracy.toFixed(1)),
      kpm: Number(kpm.toFixed(1)),
      avgTtkMs: Math.round(avgTtkMs),
      pointerLocked: extras.pointerLocked,
      selectedCellRef: extras.selectedCellRef,
      formulaText: extras.formulaText,
    };
  }

  private getAccuracy(): number {
    return this.clicks > 0 ? (this.hits / this.clicks) * 100 : 100;
  }

  private getAvgTtkMs(): number {
    return this.ttkCount > 0 ? this.ttkTotalMs / this.ttkCount : 0;
  }

  private spawnInitialTargets(): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.targets = [];
    for (let i = 0; i < this.mode.targetCount; i += 1) {
      const target = this.createNonOverlappingTarget(this.targets, null, nowMs);
      this.targets.push(target);
    }
  }

  private createNonOverlappingTarget(
    existing: readonly AimTarget[],
    avoidTarget: AimTarget | null,
    nowMs: number
  ): AimTarget {
    const radiusDeg = TARGET_RADIUS_DEG[this.targetSize];
    const minSpacing = Math.max(this.mode.minSpacingDeg, radiusDeg * 2.75);
    const variant = this.nextTargetId % 2;

    if (this.gridBounds) {
      return this.createGridTarget(existing, avoidTarget, nowMs, radiusDeg, minSpacing, variant);
    }

    const rangeX = Math.max(1, this.mode.spawnRangeXDeg - radiusDeg);
    const rangeY = Math.max(1, this.mode.spawnRangeYDeg - radiusDeg);

    let bestYaw = 0;
    let bestPitch = 0;
    let bestMinDist = -1;

    for (let attempt = 0; attempt < 90; attempt += 1) {
      const yawDeg = (Math.random() * 2 - 1) * rangeX;
      const pitchDeg = (Math.random() * 2 - 1) * rangeY;

      let minDist = Infinity;
      let valid = true;

      for (const other of existing) {
        const d = Math.hypot(yawDeg - other.yawDeg, pitchDeg - other.pitchDeg);
        if (d < minDist) minDist = d;
        if (d < minSpacing) {
          valid = false;
          break;
        }
      }

      if (valid && avoidTarget) {
        const dAvoid = Math.hypot(yawDeg - avoidTarget.yawDeg, pitchDeg - avoidTarget.pitchDeg);
        if (dAvoid < minSpacing) {
          valid = false;
        }
        if (dAvoid < minDist) minDist = dAvoid;
      }

      if (valid) {
        return {
          id: this.nextTargetId++,
          yawDeg,
          pitchDeg,
          radiusDeg,
          spawnedAtMs: nowMs,
          variant,
        };
      }

      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestYaw = yawDeg;
        bestPitch = pitchDeg;
      }
    }

    return {
      id: this.nextTargetId++,
      yawDeg: bestYaw,
      pitchDeg: bestPitch,
      radiusDeg,
      spawnedAtMs: nowMs,
      variant,
    };
  }

  private createGridTarget(
    existing: readonly AimTarget[],
    avoidTarget: AimTarget | null,
    nowMs: number,
    radiusDeg: number,
    minSpacing: number,
    variant: number
  ): AimTarget {
    const b = this.gridBounds!;
    const minCol = Math.min(b.minCol, b.maxCol);
    const maxCol = Math.max(b.minCol, b.maxCol);
    const minRow = Math.min(b.minRow, b.maxRow);
    const maxRow = Math.max(b.minRow, b.maxRow);
    const colSpan = Math.max(1, maxCol - minCol + 1);
    const rowSpan = Math.max(1, maxRow - minRow + 1);

    let bestCol = Math.round((minCol + maxCol) / 2);
    let bestRow = Math.round((minRow + maxRow) / 2);
    let bestMinDist = -1;

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const col = minCol + Math.floor(Math.random() * colSpan);
      const row = minRow + Math.floor(Math.random() * rowSpan);
      const yawDeg = (col - b.originCol) * b.cellStepYawDeg;
      const pitchDeg = (row - b.originRow) * b.cellStepPitchDeg;

      let occupied = false;
      let minDist = Infinity;

      for (const other of existing) {
        if (other.gridCol === col && other.gridRow === row) {
          occupied = true;
          break;
        }
        const d = Math.hypot(yawDeg - other.yawDeg, pitchDeg - other.pitchDeg);
        if (d < minDist) minDist = d;
      }

      if (occupied) continue;

      if (avoidTarget && avoidTarget.gridCol === col && avoidTarget.gridRow === row) {
        continue;
      }

      const avoidDist = avoidTarget
        ? Math.hypot(yawDeg - avoidTarget.yawDeg, pitchDeg - avoidTarget.pitchDeg)
        : Infinity;
      const effectiveMinDist = Math.min(minDist, avoidDist);

      // Require no touching/same cell and angular spacing when space permits
      const spacingReq = attempt < 70 ? minSpacing : minSpacing * 0.55;
      if (effectiveMinDist >= spacingReq) {
        return {
          id: this.nextTargetId++,
          yawDeg,
          pitchDeg,
          radiusDeg,
          spawnedAtMs: nowMs,
          variant,
          gridCol: col,
          gridRow: row,
        };
      }

      if (effectiveMinDist > bestMinDist) {
        bestMinDist = effectiveMinDist;
        bestCol = col;
        bestRow = row;
      }
    }

    return {
      id: this.nextTargetId++,
      yawDeg: (bestCol - b.originCol) * b.cellStepYawDeg,
      pitchDeg: (bestRow - b.originRow) * b.cellStepPitchDeg,
      radiusDeg,
      spawnedAtMs: nowMs,
      variant,
      gridCol: bestCol,
      gridRow: bestRow,
    };
  }
}
