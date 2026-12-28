import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ArenaSheetProps,
  CrosshairConfig,
  LiveRoundState,
  TargetSizePreset,
} from '../types';
import { playHitSound, playMissSound } from '../engine/audio';
import { SIXSHOT_MODE } from '../engine/modes';
import {
  degPerCount,
  focalLengthPx,
  projectAngleToPlane,
  stepNativeCameraAngles,
} from '../engine/sensitivity';
import { SixshotSimulation, type GridSpawnBounds } from '../engine/sixshot';
import { THEME_META, type ThemeMeta } from '../theme';

const ROW_HEADER_W = 46;
const COL_HEADER_H = 24;
const FPS_ORIGIN_COL = 14; // Column O
const FPS_ORIGIN_ROW = 22; // Row 23
const MAX_CAM_YAW = 58;
const MAX_CAM_PITCH = 42;
const FLASH_DURATION_MS = 190;

interface CellGeometry {
  cellW: number;
  cellH: number;
  fontSize: number;
}

const CELL_GEOMETRY_MAP: Record<TargetSizePreset, CellGeometry> = {
  tiny: { cellW: 58, cellH: 20, fontSize: 10 },
  standard: { cellW: 78, cellH: 25, fontSize: 11 },
  large: { cellW: 104, cellH: 32, fontSize: 12 },
};

const HEADER_TITLES = [
  '核算编号',
  'Q1实绩',
  'Q2实绩',
  'Q3实绩',
  'Q4预算',
  '偏差率',
  '执行率',
  '成本中心',
  '核销金额',
  '毛利贡献',
];

const DEPT_PREFIXES = ['FIN', 'OPS', 'MKT', 'RND', 'SCM', 'HRG', 'ADM', 'PRD'];

interface CellFlash {
  kind: 'hit' | 'miss';
  col: number;
  row: number;
  createdAtMs: number;
}

function colIndexToLetters(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function hashCell(col: number, row: number): number {
  let h = (Math.imul(col + 1, 374761393) + Math.imul(row + 1, 668265263)) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function formatNumberWithCommas(intPart: number): string {
  const s = String(intPart);
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    const rev = s.length - i;
    if (i > 0 && rev % 3 === 0) out += ',';
    out += s[i];
  }
  return out;
}

function getDeterministicCellContent(
  col: number,
  row: number
): { text: string; align: 'left' | 'right'; color: string } {
  if (row === 0) {
    return {
      text: HEADER_TITLES[col % HEADER_TITLES.length],
      align: 'left',
      color: '#1b4d30',
    };
  }

  const h = hashCell(col, row);
  const kind = col % 6;

  if (kind === 0) {
    const prefix = DEPT_PREFIXES[h % DEPT_PREFIXES.length];
    const num = 1000 + ((h >>> 4) % 8999);
    return { text: `${prefix}-${num}`, align: 'left', color: '#323130' };
  }

  if (kind === 4) {
    const rawPct = ((h % 190) - 95) / 10; // -9.5% to +9.4%
    const sign = rawPct > 0 ? '+' : '';
    return {
      text: `${sign}${rawPct.toFixed(1)}%`,
      align: 'right',
      color: rawPct >= 0 ? '#217346' : '#a4262c',
    };
  }

  if (kind === 5) {
    const execRate = 76 + (h % 290) / 10; // 76.0% - 104.9%
    return {
      text: `${execRate.toFixed(1)}%`,
      align: 'right',
      color: '#323130',
    };
  }

  const whole = 1200 + (h % 68500);
  const dec = (h >>> 16) % 100;
  const decStr = dec < 10 ? `0${dec}` : `${dec}`;
  return {
    text: `${formatNumberWithCommas(whole)}.${decStr}`,
    align: 'right',
    color: '#222222',
  };
}

function buildFormulaForCell(col: number, row: number): string {
  const colLetter = colIndexToLetters(col);
  const prevColLetter = colIndexToLetters(Math.max(0, col - 1));
  const rowNum = row + 1;
  switch ((col + row) % 4) {
    case 0:
      return `=SUM(${colLetter}2:${colLetter}${Math.max(2, rowNum)})`;
    case 1:
      return `=IF(${colLetter}${rowNum}>AVERAGE(${colLetter}$2:${colLetter}$60),"异常","正常")`;
    case 2:
      return `=ROUND(${prevColLetter}${rowNum}*1.045,2)`;
    default:
      return `=VLOOKUP(${colLetter}${rowNum},$A$2:$G$60,5,FALSE)`;
  }
}

function acquirePointerLock(canvas: HTMLCanvasElement, useRawInput: boolean): void {
  const req = canvas.requestPointerLock as (
    options?: { unadjustedMovement?: boolean }
  ) => Promise<void> | void;
  if (!useRawInput) {
    try {
      const result = req.call(canvas);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Pointer lock rejected or unavailable
        });
      }
    } catch {
      // Pointer lock unavailable
    }
    return;
  }
  try {
    const result = req.call(canvas, { unadjustedMovement: true });
    if (result && typeof (result as Promise<void>).catch === 'function') {
      (result as Promise<void>).catch(() => {
        try {
          const fallback = req.call(canvas);
          if (fallback && typeof (fallback as Promise<void>).catch === 'function') {
            (fallback as Promise<void>).catch(() => {
              // Ignore fallback failure
            });
          }
        } catch {
          // Pointer lock unavailable
        }
      });
    }
  } catch {
    try {
      const fallback = req.call(canvas);
      if (fallback && typeof (fallback as Promise<void>).catch === 'function') {
        (fallback as Promise<void>).catch(() => {
          // Ignore fallback failure
        });
      }
    } catch {
      // Pointer lock unavailable
    }
  }
}

function computeGridBounds(
  canvasWidth: number,
  canvasHeight: number,
  targetSize: TargetSizePreset,
  fovDeg: number,
  inputMode: 'fps' | 'direct2d'
): GridSpawnBounds {
  const { cellW, cellH } = CELL_GEOMETRY_MAP[targetSize];
  const gridW = Math.max(200, canvasWidth - ROW_HEADER_W);
  const gridH = Math.max(160, canvasHeight - COL_HEADER_H);
  const f = focalLengthPx(fovDeg, gridW);
  const cellStepYawDeg = (cellW / f) * (180 / Math.PI);
  const cellStepPitchDeg = (cellH / f) * (180 / Math.PI);

  if (inputMode === 'fps') {
    const visibleHalfCols = Math.max(2, Math.floor((gridW * 0.42) / cellW));
    const visibleHalfRows = Math.max(3, Math.floor((gridH * 0.42) / cellH));
    const modeHalfCols = Math.max(2, Math.floor(SIXSHOT_MODE.spawnRangeXDeg / cellStepYawDeg));
    const modeHalfRows = Math.max(3, Math.floor(SIXSHOT_MODE.spawnRangeYDeg / cellStepPitchDeg));

    const halfCols = Math.min(visibleHalfCols, modeHalfCols, FPS_ORIGIN_COL - 1);
    const halfRows = Math.min(visibleHalfRows, modeHalfRows, FPS_ORIGIN_ROW - 2);

    return {
      minCol: Math.max(1, FPS_ORIGIN_COL - halfCols),
      maxCol: FPS_ORIGIN_COL + halfCols,
      minRow: Math.max(2, FPS_ORIGIN_ROW - halfRows),
      maxRow: FPS_ORIGIN_ROW + halfRows,
      originCol: FPS_ORIGIN_COL,
      originRow: FPS_ORIGIN_ROW,
      cellStepYawDeg,
      cellStepPitchDeg,
    };
  }

  const visCols = Math.max(4, Math.floor(gridW / cellW));
  const visRows = Math.max(5, Math.floor(gridH / cellH));
  const minCol = visCols > 6 ? 1 : 0;
  const maxCol = Math.max(minCol + 3, visCols - 2);
  const minRow = 2;
  const maxRow = Math.max(minRow + 3, visRows - 2);

  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    originCol: Math.floor((minCol + maxCol) / 2),
    originRow: Math.floor((minRow + maxRow) / 2),
    cellStepYawDeg,
    cellStepPitchDeg,
  };
}

function drawFpsCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  config: CrosshairConfig
): void {
  const size = Math.max(2, config.size);
  const thickness = Math.max(1, config.thickness);
  const gap = Math.max(0, config.gap);
  const halfT = thickness / 2;

  const drawBar = (rx: number, ry: number, rw: number, rh: number) => {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(rx - 0.75, ry - 0.75, rw + 1.5, rh + 1.5);
    ctx.fillStyle = config.color;
    ctx.fillRect(rx, ry, rw, rh);
  };

  drawBar(x - gap - size, y - halfT, size, thickness);
  drawBar(x + gap, y - halfT, size, thickness);
  drawBar(x - halfT, y - gap - size, thickness, size);
  drawBar(x - halfT, y + gap, thickness, size);

  if (config.dot) {
    const dotSize = Math.max(2, thickness);
    drawBar(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
  }
}

function drawExcelActiveCellFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  showCenterPip: boolean,
  themeMeta: ThemeMeta
): void {
  ctx.save();
  // Crisp themed active-cell border
  ctx.strokeStyle = themeMeta.primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(Math.round(x) + 1, Math.round(y) + 1, Math.round(w) - 2, Math.round(h) - 2);

  // Iconic bottom-right fill handle square
  const handleSize = 5;
  const hx = Math.round(x + w) - handleSize / 2 - 1;
  const hy = Math.round(y + h) - handleSize / 2 - 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(hx - 1, hy - 1, handleSize + 2, handleSize + 2);
  ctx.fillStyle = themeMeta.primary;
  ctx.fillRect(hx, hy, handleSize, handleSize);

  // Ultra-subtle center pip for precision FPS aim feedback
  if (showCenterPip) {
    ctx.fillStyle = themeMeta.stealthPipRgba;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const GridSheet: React.FC<ArenaSheetProps> = ({
  settings,
  isActive,
  resetToken,
  onLiveStateChange,
  onRoundComplete,
  onBossKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const onLiveStateChangeRef = useRef(onLiveStateChange);
  onLiveStateChangeRef.current = onLiveStateChange;

  const onRoundCompleteRef = useRef(onRoundComplete);
  onRoundCompleteRef.current = onRoundComplete;

  const onBossKeyRef = useRef(onBossKey);
  onBossKeyRef.current = onBossKey;

  const canvasSizeRef = useRef({ width: 1080, height: 600 });

  const simRef = useRef<SixshotSimulation>(
    new SixshotSimulation(
      'grid',
      SIXSHOT_MODE,
      settings.targetSize,
      settings.roundMode,
      computeGridBounds(1080, 600, settings.targetSize, settings.sensitivity.fov, settings.inputMode)
    )
  );

  const cameraRef = useRef({ yawDeg: 0, pitchDeg: 0 });
  const pointerLockedRef = useRef(false);
  const lockAcquiredAtRef = useRef(0);
  const suppressBossKeyOnUnlockRef = useRef(false);
  const hoverPosRef = useRef({ x: 0, y: 0, inside: false });
  const flashesRef = useRef<CellFlash[]>([]);
  const lastLiveEmitRef = useRef(0);

  const activeCellRef = useRef({ col: FPS_ORIGIN_COL, row: FPS_ORIGIN_ROW });
  const [summaryState, setSummaryState] = useState<LiveRoundState | null>(null);
  const [pointerLockedUi, setPointerLockedUi] = useState(false);
  const [roundStatusUi, setRoundStatusUi] = useState<'idle' | 'running' | 'finished'>('idle');

  const releasePointerLockProgrammatically = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas && document.pointerLockElement === canvas) {
      suppressBossKeyOnUnlockRef.current = true;
      try {
        document.exitPointerLock?.();
      } catch {
        suppressBossKeyOnUnlockRef.current = false;
      }
    }
  }, []);

  const emitLiveState = useCallback((force = false) => {
    if (!isActiveRef.current) return;
    const now = performance.now();
    if (!force && now - lastLiveEmitRef.current < 90) return;
    lastLiveEmitRef.current = now;

    const { col, row } = activeCellRef.current;
    const cellRefStr = `${colIndexToLetters(col)}${row + 1}`;
    const formulaText = buildFormulaForCell(col, row);

    const live = simRef.current.getLiveState({
      pointerLocked: pointerLockedRef.current,
      selectedCellRef: cellRefStr,
      formulaText,
    });
    setRoundStatusUi(live.status);
    onLiveStateChangeRef.current(live);
  }, []);

  const refreshBounds = useCallback(
    (respawnIfIdle: boolean) => {
      const cur = settingsRef.current;
      const { width, height } = canvasSizeRef.current;
      const bounds = computeGridBounds(
        width,
        height,
        cur.targetSize,
        cur.sensitivity.fov,
        cur.inputMode
      );
      simRef.current.setGridBounds(bounds, respawnIfIdle);
    },
    []
  );

  const handleRestart = useCallback(() => {
    const cur = settingsRef.current;
    const { width, height } = canvasSizeRef.current;
    const bounds = computeGridBounds(
      width,
      height,
      cur.targetSize,
      cur.sensitivity.fov,
      cur.inputMode
    );
    simRef.current.reset(cur.targetSize, cur.roundMode, bounds);
    cameraRef.current = { yawDeg: 0, pitchDeg: 0 };
    flashesRef.current = [];
    setSummaryState(null);
    setRoundStatusUi('idle');
    emitLiveState(true);
  }, [emitLiveState]);

  // Update simulation when targetSize / roundMode / fov / inputMode change
  useEffect(() => {
    simRef.current.updateTargetSize(settings.targetSize);
    simRef.current.syncRoundMode(settings.roundMode);
    if (settings.inputMode !== 'fps') {
      releasePointerLockProgrammatically();
      cameraRef.current = { yawDeg: 0, pitchDeg: 0 };
    }
    refreshBounds(true);
    emitLiveState(true);
  }, [
    settings.targetSize,
    settings.roundMode,
    settings.sensitivity.fov,
    settings.inputMode,
    refreshBounds,
    releasePointerLockProgrammatically,
    emitLiveState,
  ]);

  // Reset on resetToken increment
  const prevResetTokenRef = useRef(resetToken);
  useEffect(() => {
    if (resetToken !== prevResetTokenRef.current) {
      prevResetTokenRef.current = resetToken;
      handleRestart();
    }
  }, [resetToken, handleRestart]);

  // Handle sheet activation / deactivation
  useEffect(() => {
    if (!isActive) {
      releasePointerLockProgrammatically();
    } else {
      refreshBounds(true);
      emitLiveState(true);
    }
  }, [isActive, releasePointerLockProgrammatically, refreshBounds, emitLiveState]);

  useEffect(() => {
    const activeTheme = THEME_META[settings.theme];

  return () => {
      releasePointerLockProgrammatically();
    };
  }, [releasePointerLockProgrammatically]);

  // Pointer lock lifecycle, mouse movement & Esc Boss-Key
  useEffect(() => {
    const handlePointerLockChange = () => {
      const canvas = canvasRef.current;
      const lockedNow = Boolean(canvas && document.pointerLockElement === canvas);
      const wasLocked = pointerLockedRef.current;
      pointerLockedRef.current = lockedNow;
      setPointerLockedUi(lockedNow);

      if (lockedNow) {
        lockAcquiredAtRef.current = performance.now();
        suppressBossKeyOnUnlockRef.current = false;
      } else if (wasLocked) {
        if (suppressBossKeyOnUnlockRef.current) {
          suppressBossKeyOnUnlockRef.current = false;
        } else if (isActiveRef.current) {
          onBossKeyRef.current();
        }
      }

      emitLiveState(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isActiveRef.current) return;
      if (e.key === 'Escape') {
        releasePointerLockProgrammatically();
        onBossKeyRef.current();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isActiveRef.current || !pointerLockedRef.current) return;
      if (settingsRef.current.inputMode !== 'fps') return;

      const sinceLock = performance.now() - lockAcquiredAtRef.current;
      if (sinceLock < 35 && (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600)) {
        return;
      }

      const sens = settingsRef.current.sensitivity;
      if (sens.game === 'native') {
        const dpr = window.devicePixelRatio || 1;
        const scale =
          Number.isFinite(sens.nativeScale) && sens.nativeScale > 0 ? sens.nativeScale : 1;
        const dxCss = (e.movementX / dpr) * scale;
        const dyCss = (e.movementY / dpr) * scale;
        const gridW = Math.max(200, canvasSizeRef.current.width - ROW_HEADER_W);
        const next = stepNativeCameraAngles(
          cameraRef.current.yawDeg,
          cameraRef.current.pitchDeg,
          dxCss,
          dyCss,
          sens.fov,
          gridW,
          MAX_CAM_YAW,
          MAX_CAM_PITCH
        );
        cameraRef.current.yawDeg = next.yawDeg;
        cameraRef.current.pitchDeg = next.pitchDeg;
      } else {
        const dpc = degPerCount(sens);
        const nextYaw = cameraRef.current.yawDeg + e.movementX * dpc;
        const nextPitch = cameraRef.current.pitchDeg + e.movementY * dpc;

        cameraRef.current.yawDeg = Math.max(-MAX_CAM_YAW, Math.min(MAX_CAM_YAW, nextYaw));
        cameraRef.current.pitchDeg = Math.max(-MAX_CAM_PITCH, Math.min(MAX_CAM_PITCH, nextPitch));
      }
    };

    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('keydown', handleKeyDown);

    const activeTheme = THEME_META[settings.theme];

  return () => {
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [emitLiveState, releasePointerLockProgrammatically]);

  // High-DPI ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(360, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);

      canvasSizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      refreshBounds(true);
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    window.addEventListener('resize', updateSize);

    const activeTheme = THEME_META[settings.theme];

  return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [refreshBounds]);

  // Compute current virtual spreadsheet scroll offset in pixels
  const computeScroll = useCallback(() => {
    const cur = settingsRef.current;
    const { width, height } = canvasSizeRef.current;
    const { cellW, cellH } = CELL_GEOMETRY_MAP[cur.targetSize];
    const gridW = Math.max(200, width - ROW_HEADER_W);
    const gridH = Math.max(160, height - COL_HEADER_H);

    if (cur.inputMode !== 'fps') {
      return { scrollX: 0, scrollY: 0, gridW, gridH, cellW, cellH };
    }

    const originCenterX = (FPS_ORIGIN_COL + 0.5) * cellW;
    const originCenterY = (FPS_ORIGIN_ROW + 0.5) * cellH;
    const proj = projectAngleToPlane(
      cameraRef.current.yawDeg,
      cameraRef.current.pitchDeg,
      cur.sensitivity.fov,
      gridW
    );

    const scrollX = Math.max(0, originCenterX + proj.dx - gridW / 2);
    const scrollY = Math.max(0, originCenterY + proj.dy - gridH / 2);
    return { scrollX, scrollY, gridW, gridH, cellW, cellH };
  }, []);

  // Main 60-240Hz Canvas 2D render & simulation tick loop
  useEffect(() => {
    let rafId = 0;

    const render = (nowMs: number) => {
      rafId = requestAnimationFrame(render);
      if (!isActiveRef.current) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cur = settingsRef.current;
      const sim = simRef.current;

      // Advance simulation timer
      const tickRes = sim.tick(nowMs, cur);
      if (tickRes.finished && tickRes.record) {
        releasePointerLockProgrammatically();
        const { col, row } = activeCellRef.current;
        const finalLive = sim.getLiveState({
          pointerLocked: false,
          selectedCellRef: `${colIndexToLetters(col)}${row + 1}`,
          formulaText: buildFormulaForCell(col, row),
        });
        setSummaryState(finalLive);
        setRoundStatusUi('finished');
        onLiveStateChangeRef.current(finalLive);
        onRoundCompleteRef.current(tickRes.record);
      } else if (sim.getStatus() === 'running') {
        emitLiveState(false);
      }

      if (flashesRef.current.length > 0) {
        flashesRef.current = flashesRef.current.filter(
          (f) => nowMs - f.createdAtMs < FLASH_DURATION_MS
        );
      }

      const { width, height } = canvasSizeRef.current;
      const dpr = canvas.width / Math.max(1, width);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { scrollX, scrollY, gridW, gridH, cellW, cellH } = computeScroll();
      const { fontSize } = CELL_GEOMETRY_MAP[cur.targetSize];
      const centerX = ROW_HEADER_W + gridW / 2;
      const centerY = COL_HEADER_H + gridH / 2;

      // Determine active cell under aim point (center in fps, cursor in direct2d)
      let aimCol = activeCellRef.current.col;
      let aimRow = activeCellRef.current.row;

      if (cur.inputMode === 'fps') {
        aimCol = Math.max(0, Math.floor((gridW / 2 + scrollX) / cellW));
        aimRow = Math.max(0, Math.floor((gridH / 2 + scrollY) / cellH));
      } else if (
        hoverPosRef.current.inside &&
        hoverPosRef.current.x >= ROW_HEADER_W &&
        hoverPosRef.current.y >= COL_HEADER_H
      ) {
        aimCol = Math.max(
          0,
          Math.floor((hoverPosRef.current.x - ROW_HEADER_W + scrollX) / cellW)
        );
        aimRow = Math.max(
          0,
          Math.floor((hoverPosRef.current.y - COL_HEADER_H + scrollY) / cellH)
        );
      }

      if (aimCol !== activeCellRef.current.col || aimRow !== activeCellRef.current.row) {
        activeCellRef.current = { col: aimCol, row: aimRow };
        emitLiveState(false);
      }

      // Build quick lookup of active targets by cell key
      const targetMap = new Map<string, { id: number; variant: number }>();
      for (const t of sim.getTargets()) {
        if (t.gridCol !== undefined && t.gridRow !== undefined) {
          targetMap.set(`${t.gridCol}:${t.gridRow}`, { id: t.id, variant: t.variant });
        }
      }

      // Clear background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      const firstCol = Math.max(0, Math.floor(scrollX / cellW));
      const lastCol = Math.ceil((scrollX + gridW) / cellW);
      const firstRow = Math.max(0, Math.floor(scrollY / cellH));
      const lastRow = Math.ceil((scrollY + gridH) / cellH);

      // Clip cell grid interior
      ctx.save();
      ctx.beginPath();
      ctx.rect(ROW_HEADER_W, COL_HEADER_H, gridW, gridH);
      ctx.clip();

      // Draw row 0 spreadsheet header tint if visible
      const themeMeta = THEME_META[cur.theme];
      if (firstRow === 0) {
        const y0 = COL_HEADER_H - scrollY;
        ctx.fillStyle = themeMeta.headerRowBg;
        ctx.fillRect(ROW_HEADER_W, y0, gridW, cellH);
      }

      // Draw highlighted target cells & hit/miss flashes
      for (let r = firstRow; r <= lastRow; r += 1) {
        const cy = COL_HEADER_H + r * cellH - scrollY;
        for (let c = firstCol; c <= lastCol; c += 1) {
          const cx = ROW_HEADER_W + c * cellW - scrollX;
          const targetInfo = targetMap.get(`${c}:${r}`);

          if (targetInfo) {
            const isBlue = targetInfo.variant === 0;
            const isHovered = c === aimCol && r === aimRow;

            ctx.fillStyle = isBlue
              ? isHovered
                ? themeMeta.cellFillAHover
                : themeMeta.cellFillA
              : isHovered
                ? themeMeta.cellFillBHover
                : themeMeta.cellFillB;
            ctx.fillRect(cx, cy, cellW, cellH);

            // Subtle conditional-format inner accent border
            ctx.strokeStyle = isBlue ? themeMeta.cellBorderA : themeMeta.cellBorderB;
            ctx.lineWidth = 1;
            ctx.strokeRect(
              Math.round(cx) + 0.5,
              Math.round(cy) + 0.5,
              Math.round(cellW) - 1,
              Math.round(cellH) - 1
            );

            // Tiny red Excel comment triangle in top-right corner
            ctx.fillStyle = '#e81123';
            ctx.beginPath();
            ctx.moveTo(cx + cellW - 7, cy + 1);
            ctx.lineTo(cx + cellW - 1, cy + 1);
            ctx.lineTo(cx + cellW - 1, cy + 7);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // Draw brief subtle hit/miss cell flashes
      for (const fl of flashesRef.current) {
        const alpha = 1 - Math.min(1, (nowMs - fl.createdAtMs) / FLASH_DURATION_MS);
        const fx = ROW_HEADER_W + fl.col * cellW - scrollX;
        const fy = COL_HEADER_H + fl.row * cellH - scrollY;
        ctx.fillStyle =
          fl.kind === 'hit'
            ? `rgba(198, 239, 206, ${(alpha * 0.85).toFixed(3)})`
            : `rgba(255, 199, 206, ${(alpha * 0.55).toFixed(3)})`;
        ctx.fillRect(fx + 1, fy + 1, cellW - 2, cellH - 2);
      }

      // Draw crisp 1px Excel cell gridlines (#d4d4d4)
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = firstCol; c <= lastCol + 1; c += 1) {
        const x = Math.round(ROW_HEADER_W + c * cellW - scrollX) + 0.5;
        ctx.moveTo(x, COL_HEADER_H);
        ctx.lineTo(x, height);
      }
      for (let r = firstRow; r <= lastRow + 1; r += 1) {
        const y = Math.round(COL_HEADER_H + r * cellH - scrollY) + 0.5;
        ctx.moveTo(ROW_HEADER_W, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Render deterministic financial text inside every visible cell
      ctx.textBaseline = 'middle';
      const padX = 5;

      for (let r = firstRow; r <= lastRow; r += 1) {
        const cy = COL_HEADER_H + r * cellH - scrollY;
        const textY = cy + cellH / 2;

        for (let c = firstCol; c <= lastCol; c += 1) {
          const cx = ROW_HEADER_W + c * cellW - scrollX;
          const cell = getDeterministicCellContent(c, r);
          const targetInfo = targetMap.get(`${c}:${r}`);

          ctx.font =
            r === 0 || targetInfo
              ? `600 ${fontSize}px "Segoe UI", "Microsoft YaHei", Calibri, sans-serif`
              : `400 ${fontSize}px "Segoe UI", "Microsoft YaHei", Calibri, sans-serif`;

          ctx.fillStyle = targetInfo
            ? targetInfo.variant === 0
              ? themeMeta.cellTextA
              : themeMeta.cellTextB
            : r === 0
              ? themeMeta.headerRowText
              : cell.color;

          ctx.textAlign = cell.align;
          const maxTextW = cellW - padX * 2;
          const textX = cell.align === 'right' ? cx + cellW - padX : cx + padX;
          ctx.fillText(cell.text, textX, textY, maxTextW);
        }
      }

      // Draw aiming indicator / centered active focus frame
      if (cur.inputMode === 'fps') {
        if (cur.crosshair.style === 'stealth') {
          drawExcelActiveCellFrame(
            ctx,
            centerX - cellW / 2,
            centerY - cellH / 2,
            cellW,
            cellH,
            true,
            themeMeta
          );
        } else {
          drawFpsCrosshair(ctx, centerX, centerY, cur.crosshair);
        }
      } else if (hoverPosRef.current.inside) {
        if (cur.crosshair.style === 'stealth') {
          const hx = ROW_HEADER_W + aimCol * cellW - scrollX;
          const hy = COL_HEADER_H + aimRow * cellH - scrollY;
          drawExcelActiveCellFrame(ctx, hx, hy, cellW, cellH, false, themeMeta);
        } else {
          drawFpsCrosshair(ctx, hoverPosRef.current.x, hoverPosRef.current.y, cur.crosshair);
        }
      }

      ctx.restore();

      // Draw pinned Excel Column Headers (A..Z, AA..)
      ctx.fillStyle = '#f3f2f1';
      ctx.fillRect(ROW_HEADER_W, 0, gridW, COL_HEADER_H);

      ctx.save();
      ctx.beginPath();
      ctx.rect(ROW_HEADER_W, 0, gridW, COL_HEADER_H);
      ctx.clip();

      ctx.font = '400 11px "Segoe UI", Calibri, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = firstCol; c <= lastCol; c += 1) {
        const cx = ROW_HEADER_W + c * cellW - scrollX;
        const isCurrent = c === aimCol;

        if (isCurrent) {
          ctx.fillStyle = themeMeta.activeHeaderBg;
          ctx.fillRect(cx, 0, cellW, COL_HEADER_H);
          ctx.fillStyle = themeMeta.primary;
          ctx.fillRect(cx, COL_HEADER_H - 2, cellW, 2);
        }

        ctx.strokeStyle = '#c8c6c4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(cx + cellW) + 0.5, 0);
        ctx.lineTo(Math.round(cx + cellW) + 0.5, COL_HEADER_H);
        ctx.stroke();

        ctx.fillStyle = isCurrent ? themeMeta.primary : '#323130';
        ctx.font = isCurrent
          ? '600 11px "Segoe UI", Calibri, sans-serif'
          : '400 11px "Segoe UI", Calibri, sans-serif';
        ctx.fillText(colIndexToLetters(c), cx + cellW / 2, COL_HEADER_H / 2);
      }
      ctx.restore();

      // Column header bottom rule
      ctx.strokeStyle = '#c8c6c4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, COL_HEADER_H - 0.5);
      ctx.lineTo(width, COL_HEADER_H - 0.5);
      ctx.stroke();

      // Draw pinned Excel Row Headers (1..)
      ctx.fillStyle = '#f3f2f1';
      ctx.fillRect(0, COL_HEADER_H, ROW_HEADER_W, gridH);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, COL_HEADER_H, ROW_HEADER_W, gridH);
      ctx.clip();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = firstRow; r <= lastRow; r += 1) {
        const cy = COL_HEADER_H + r * cellH - scrollY;
        const isCurrent = r === aimRow;

        if (isCurrent) {
          ctx.fillStyle = themeMeta.activeHeaderBg;
          ctx.fillRect(0, cy, ROW_HEADER_W, cellH);
          ctx.fillStyle = themeMeta.primary;
          ctx.fillRect(ROW_HEADER_W - 2, cy, 2, cellH);
        }

        ctx.strokeStyle = '#c8c6c4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(cy + cellH) + 0.5);
        ctx.lineTo(ROW_HEADER_W, Math.round(cy + cellH) + 0.5);
        ctx.stroke();

        ctx.fillStyle = isCurrent ? themeMeta.primary : '#323130';
        ctx.font = isCurrent
          ? '600 11px "Segoe UI", Calibri, sans-serif'
          : '400 11px "Segoe UI", Calibri, sans-serif';
        ctx.fillText(String(r + 1), ROW_HEADER_W / 2, cy + cellH / 2);
      }
      ctx.restore();

      // Row header right rule
      ctx.strokeStyle = '#c8c6c4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ROW_HEADER_W - 0.5, 0);
      ctx.lineTo(ROW_HEADER_W - 0.5, height);
      ctx.stroke();

      // Top-left Select-All Corner Cell
      ctx.fillStyle = '#f3f2f1';
      ctx.fillRect(0, 0, ROW_HEADER_W - 1, COL_HEADER_H - 1);
      ctx.fillStyle = '#b3b0ad';
      ctx.beginPath();
      ctx.moveTo(ROW_HEADER_W - 4, COL_HEADER_H - 4);
      ctx.lineTo(ROW_HEADER_W - 12, COL_HEADER_H - 4);
      ctx.lineTo(ROW_HEADER_W - 4, COL_HEADER_H - 12);
      ctx.closePath();
      ctx.fill();
    };

    rafId = requestAnimationFrame(render);
    const activeTheme = THEME_META[settings.theme];

  return () => cancelAnimationFrame(rafId);
  }, [computeScroll, emitLiveState, releasePointerLockProgrammatically]);

  // Firing & pointer-lock acquisition on mousedown
  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      if (!isActiveRef.current) return;

      const cur = settingsRef.current;
      const sim = simRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;

      if (sim.getStatus() === 'finished') {
        return;
      }

      const nowMs = performance.now();
      const { scrollX, scrollY, gridW, gridH, cellW, cellH } = computeScroll();

      if (cur.inputMode === 'fps') {
        if (!pointerLockedRef.current) {
          acquirePointerLock(canvas, cur.sensitivity.game !== 'native');
          return;
        }

        const aimCol = Math.max(0, Math.floor((gridW / 2 + scrollX) / cellW));
        const aimRow = Math.max(0, Math.floor((gridH / 2 + scrollY) / cellH));
        const hitTarget = sim.findGridCellHit(aimCol, aimRow);
        const outcome = sim.registerShot(hitTarget ? hitTarget.id : null, nowMs, cur);

        if (!outcome.ignored) {
          if (outcome.hit && outcome.hitTarget) {
            playHitSound(cur.soundEnabled, cur.soundVolume);
            flashesRef.current.push({
              kind: 'hit',
              col: aimCol,
              row: aimRow,
              createdAtMs: nowMs,
            });
          } else {
            playMissSound(cur.soundEnabled, cur.soundVolume);
            flashesRef.current.push({
              kind: 'miss',
              col: aimCol,
              row: aimRow,
              createdAtMs: nowMs,
            });
          }
          emitLiveState(true);
        }
      } else {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        if (mx < ROW_HEADER_W || my < COL_HEADER_H) return;

        const aimCol = Math.max(0, Math.floor((mx - ROW_HEADER_W + scrollX) / cellW));
        const aimRow = Math.max(0, Math.floor((my - COL_HEADER_H + scrollY) / cellH));
        activeCellRef.current = { col: aimCol, row: aimRow };

        const hitTarget = sim.findGridCellHit(aimCol, aimRow);
        const outcome = sim.registerShot(hitTarget ? hitTarget.id : null, nowMs, cur);

        if (!outcome.ignored) {
          if (outcome.hit && outcome.hitTarget) {
            playHitSound(cur.soundEnabled, cur.soundVolume);
            flashesRef.current.push({
              kind: 'hit',
              col: aimCol,
              row: aimRow,
              createdAtMs: nowMs,
            });
          } else {
            playMissSound(cur.soundEnabled, cur.soundVolume);
            flashesRef.current.push({
              kind: 'miss',
              col: aimCol,
              row: aimRow,
              createdAtMs: nowMs,
            });
          }
          emitLiveState(true);
        }
      }
    },
    [computeScroll, emitLiveState]
  );

  const handleCanvasMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    hoverPosRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      inside: true,
    };
  }, []);

  const handleCanvasMouseLeave = useCallback(() => {
    hoverPosRef.current.inside = false;
  }, []);

  const canvasCursor =
    settings.inputMode === 'fps'
      ? pointerLockedUi
        ? 'none'
        : 'cell'
      : settings.crosshair.style === 'fps'
        ? 'none'
        : 'cell';

  const activeTheme = THEME_META[settings.theme];

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
        userSelect: 'none',
        fontFamily: '"Segoe UI", "Microsoft YaHei", Calibri, sans-serif',
      }}
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseLeave={handleCanvasMouseLeave}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: canvasCursor,
        }}
      />

      {/* Subtle Excel-styled Idle Prompt Badge */}
      {roundStatusUi === 'idle' && !summaryState && (
        <div
          style={{
            position: 'absolute',
            right: 14,
            bottom: 12,
            pointerEvents: 'none',
            backgroundColor: 'rgba(243, 242, 241, 0.94)',
            border: '1px solid #c8c6c4',
            color: '#323130',
            fontSize: 11,
            padding: '4px 10px',
            boxShadow: '0 1px 4px rgba(0, 0, 0, 0.08)',
          }}
        >
          {settings.inputMode === 'fps'
            ? pointerLockedUi
              ? '异常核对就绪 · 移动选框点击任意高亮单元格开始 (Esc 返回报表)'
              : '异常核对就绪 · 点击网格锁定视角并核对高亮单元格'
            : '异常核对就绪 · 直接点击任意条件格式高亮单元格开始'}
        </div>
      )}

      {/* Clean Excel-styled Round Completion Summary Overlay */}
      {summaryState && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(255, 255, 255, 0.76)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
          }}
        >
          <div
            style={{
              width: 340,
              backgroundColor: '#ffffff',
              border: '1px solid #c8c6c4',
              boxShadow: '0 6px 20px rgba(0, 0, 0, 0.12)',
            }}
          >
            <div
              style={{
                backgroundColor: activeTheme.primary,
                color: '#ffffff',
                padding: '8px 12px',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>数据校验报告 · 异常单元格核对</span>
              <span style={{ fontSize: 11, opacity: 0.9 }}>60s 周期</span>
            </div>

            <div style={{ padding: 14 }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 12,
                  marginBottom: 14,
                }}
              >
                <tbody>
                  {[
                    ['综合校验评分', summaryState.score.toLocaleString()],
                    ['核对命中 / 总点击', `${summaryState.hits} / ${summaryState.clicks}`],
                    ['核对准确率', `${summaryState.accuracy.toFixed(1)}%`],
                    ['核对速率 (KPM)', `${summaryState.kpm.toFixed(1)}`],
                    ['平均反应耗时 (TTK)', `${summaryState.avgTtkMs} ms`],
                    ['误点单元格数', `${summaryState.misses}`],
                  ].map(([label, value], i) => (
                    <tr
                      key={label}
                      style={{
                        backgroundColor: i % 2 === 0 ? '#f8f9fa' : '#ffffff',
                        borderBottom: '1px solid #e1e1e1',
                      }}
                    >
                      <td style={{ padding: '6px 8px', color: '#605e5c' }}>{label}</td>
                      <td
                        style={{
                          padding: '6px 8px',
                          textAlign: 'right',
                          fontWeight: i === 0 ? 700 : 600,
                          color: i === 0 ? activeTheme.primary : '#222222',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  onClick={handleRestart}
                  style={{
                    backgroundColor: activeTheme.primary,
                    color: '#ffffff',
                    border: `1px solid ${activeTheme.primaryDark}`,
                    padding: '6px 14px',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  重新校验 (R)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
