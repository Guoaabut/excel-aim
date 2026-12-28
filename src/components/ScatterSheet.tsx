import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ArenaSheetProps, CrosshairConfig, LiveRoundState } from '../types';
import { playHitSound, playMissSound } from '../engine/audio';
import { SIXSHOT_MODE } from '../engine/modes';
import {
  degPerCount,
  projectAngleToPlane,
  projectAngularRadiusPx,
  stepNativeCameraAngles,
} from '../engine/sensitivity';
import { SixshotSimulation } from '../engine/sixshot';
import { THEME_META, type ThemeMeta } from '../theme';

interface SalesRow {
  region: string;
  mean: string;
  variance: string;
  variancePositive: boolean;
  dispersion: string;
}

const Q4_SALES_ROWS: SalesRow[] = [
  { region: '华东-01', mean: '124.80', variance: '+2.4%', variancePositive: true, dispersion: '0.842' },
  { region: '华东-02', mean: '118.35', variance: '-1.2%', variancePositive: false, dispersion: '0.915' },
  { region: '华北-01', mean: '98.50', variance: '+3.1%', variancePositive: true, dispersion: '1.124' },
  { region: '华北-02', mean: '104.20', variance: '-0.8%', variancePositive: false, dispersion: '0.768' },
  { region: '华南-01', mean: '142.60', variance: '+4.5%', variancePositive: true, dispersion: '1.286' },
  { region: '华南-02', mean: '131.15', variance: '+1.7%', variancePositive: true, dispersion: '0.954' },
  { region: '华中-01', mean: '89.40', variance: '-2.6%', variancePositive: false, dispersion: '1.190' },
  { region: '华中-02', mean: '93.75', variance: '+0.9%', variancePositive: true, dispersion: '0.812' },
  { region: '西南-01', mean: '78.20', variance: '-1.9%', variancePositive: false, dispersion: '1.045' },
  { region: '西南-02', mean: '84.90', variance: '+2.2%', variancePositive: true, dispersion: '0.889' },
  { region: '西北-01', mean: '64.30', variance: '-3.1%', variancePositive: false, dispersion: '1.312' },
  { region: '西北-02', mean: '71.05', variance: '+0.5%', variancePositive: true, dispersion: '0.794' },
  { region: '东北-01', mean: '76.80', variance: '-1.4%', variancePositive: false, dispersion: '0.963' },
  { region: '东北-02', mean: '81.10', variance: '+1.1%', variancePositive: true, dispersion: '0.847' },
  { region: '华东-03', mean: '136.45', variance: '+3.8%', variancePositive: true, dispersion: '1.088' },
  { region: '华南-03', mean: '128.90', variance: '-0.5%', variancePositive: false, dispersion: '0.731' },
  { region: '华北-03', mean: '112.40', variance: '+1.9%', variancePositive: true, dispersion: '0.922' },
  { region: '西南-03', mean: '87.65', variance: '+2.7%', variancePositive: true, dispersion: '1.016' },
  { region: '华中-03', mean: '95.20', variance: '-1.1%', variancePositive: false, dispersion: '0.865' },
  { region: '华东-04', mean: '149.10', variance: '+5.2%', variancePositive: true, dispersion: '1.340' },
  { region: '华南-04', mean: '119.85', variance: '-2.0%', variancePositive: false, dispersion: '1.072' },
  { region: '华北-04', mean: '101.60', variance: '+0.4%', variancePositive: true, dispersion: '0.785' },
  { region: '重点大客', mean: '168.40', variance: '+6.1%', variancePositive: true, dispersion: '1.415' },
  { region: '渠道直供', mean: '109.75', variance: '-0.9%', variancePositive: false, dispersion: '0.833' },
];

const EXTRA_COL_HEADERS = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];

const FORMULAS = [
  '=CORREL(B2:B25,C2:C25)',
  '=STDEV.S(D2:D25)',
  '=SLOPE(D2:D25,B2:B25)',
  '=FORECAST.LINEAR(B8,D2:D25,B2:B25)',
  '=AVERAGEIFS(B2:B25,D2:D25,">0.85")',
];

interface VisualEffect {
  kind: 'hit' | 'miss';
  yawDeg: number;
  pitchDeg: number;
  screenX?: number;
  screenY?: number;
  createdAtMs: number;
  color: string;
}

const PLOT_PAD = {
  top: 56,
  right: 26,
  bottom: 46,
  left: 52,
};

const MAX_CAM_YAW = 62;
const MAX_CAM_PITCH = 42;
const EFFECT_DURATION_MS = 180;

function acquirePointerLock(canvas: HTMLCanvasElement, useRawInput: boolean): void {
  const req = canvas.requestPointerLock as (
    options?: { unadjustedMovement?: boolean }
  ) => Promise<void> | void;
  if (!useRawInput) {
    try {
      const result = req.call(canvas);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Pointer lock rejected or unsupported
        });
      }
    } catch {
      // Pointer lock unsupported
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
          // Pointer lock unsupported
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
      // Pointer lock unsupported
    }
  }
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  config: CrosshairConfig,
  plotLeft: number,
  plotTop: number,
  plotW: number,
  plotH: number,
  themeMeta: ThemeMeta
): void {
  const cx = Math.round(x) + 0.5;
  const cy = Math.round(y) + 0.5;

  ctx.save();
  if (config.style === 'stealth') {
    // Ultra-subtle spreadsheet dashed coordinate guide lines
    ctx.strokeStyle = themeMeta.stealthGuideRgba;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    ctx.beginPath();
    ctx.moveTo(plotLeft, cy);
    ctx.lineTo(plotLeft + plotW, cy);
    ctx.moveTo(cx, plotTop);
    ctx.lineTo(cx, plotTop + plotH);
    ctx.stroke();

    ctx.setLineDash([]);
    // Crisp subtle center reticle pip
    ctx.fillStyle = themeMeta.primary;
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 2.7, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const size = Math.max(2, config.size);
    const thickness = Math.max(1, config.thickness);
    const gap = Math.max(0, config.gap);
    const halfT = thickness / 2;

    const drawRectWithOutline = (rx: number, ry: number, rw: number, rh: number) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(rx - 0.75, ry - 0.75, rw + 1.5, rh + 1.5);
      ctx.fillStyle = config.color;
      ctx.fillRect(rx, ry, rw, rh);
    };

    // Left, Right, Top, Bottom arms
    drawRectWithOutline(x - gap - size, y - halfT, size, thickness);
    drawRectWithOutline(x + gap, y - halfT, size, thickness);
    drawRectWithOutline(x - halfT, y - gap - size, thickness, size);
    drawRectWithOutline(x - halfT, y + gap, thickness, size);

    if (config.dot) {
      const dotSize = Math.max(2, thickness);
      drawRectWithOutline(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
    }
  }
  ctx.restore();
}

export const ScatterSheet: React.FC<ArenaSheetProps> = ({
  settings,
  isActive,
  resetToken,
  onLiveStateChange,
  onRoundComplete,
  onBossKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const simRef = useRef<SixshotSimulation>(
    new SixshotSimulation('scatter', SIXSHOT_MODE, settings.targetSize, settings.roundMode)
  );

  const cameraRef = useRef({ yawDeg: 0, pitchDeg: 0 });
  const pointerLockedRef = useRef(false);
  const lockAcquiredAtRef = useRef(0);
  const suppressBossKeyOnUnlockRef = useRef(false);
  const hoverPosRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  const canvasSizeRef = useRef({ width: 800, height: 520 });
  const effectsRef = useRef<VisualEffect[]>([]);
  const lastLiveEmitRef = useRef(0);

  const [activeRowIdx, setActiveRowIdx] = useState(6);
  const [summaryState, setSummaryState] = useState<LiveRoundState | null>(null);
  const [pointerLockedUi, setPointerLockedUi] = useState(false);

  const selectedCellRefStr = useMemo(() => `D${activeRowIdx + 2}`, [activeRowIdx]);
  const selectedCellRefLive = useRef(selectedCellRefStr);
  selectedCellRefLive.current = selectedCellRefStr;

  const formulaTextRef = useRef(FORMULAS[0]);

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

    const live = simRef.current.getLiveState({
      pointerLocked: pointerLockedRef.current,
      selectedCellRef: selectedCellRefLive.current,
      formulaText: formulaTextRef.current,
    });
    onLiveStateChangeRef.current(live);
  }, []);

  const handleRestart = useCallback(() => {
    const currentSettings = settingsRef.current;
    simRef.current.reset(currentSettings.targetSize, currentSettings.roundMode);
    cameraRef.current = { yawDeg: 0, pitchDeg: 0 };
    effectsRef.current = [];
    setSummaryState(null);
    emitLiveState(true);
  }, [emitLiveState]);

  // Sync targetSize and roundMode changes live
  useEffect(() => {
    simRef.current.updateTargetSize(settings.targetSize);
    simRef.current.syncRoundMode(settings.roundMode);
    emitLiveState(true);
  }, [settings.targetSize, settings.roundMode, emitLiveState]);

  // Exit pointer lock cleanly if switching away from FPS mode
  useEffect(() => {
    if (settings.inputMode !== 'fps') {
      releasePointerLockProgrammatically();
      cameraRef.current = { yawDeg: 0, pitchDeg: 0 };
      emitLiveState(true);
    }
  }, [settings.inputMode, releasePointerLockProgrammatically, emitLiveState]);

  // Handle resetToken increments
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
      emitLiveState(true);
    }
  }, [isActive, releasePointerLockProgrammatically, emitLiveState]);

  // Cleanup pointer lock on unmount
  useEffect(() => {
    const activeTheme = THEME_META[settings.theme];

  return () => {
      releasePointerLockProgrammatically();
    };
  }, [releasePointerLockProgrammatically]);

  // Pointer lock state tracking & Esc boss-key listener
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

      // Guard against rare browser pointer-lock first-frame jump spikes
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
        const plotW = Math.max(120, canvasSizeRef.current.width - PLOT_PAD.left - PLOT_PAD.right);
        const next = stepNativeCameraAngles(
          cameraRef.current.yawDeg,
          cameraRef.current.pitchDeg,
          dxCss,
          dyCss,
          sens.fov,
          plotW,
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

  // ResizeObserver for crisp high-DPI canvas sizing
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);

      canvasSizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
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

      const curSettings = settingsRef.current;
      const sim = simRef.current;

      // Tick simulation clock
      const tickRes = sim.tick(nowMs, curSettings);
      if (tickRes.finished && tickRes.record) {
        releasePointerLockProgrammatically();
        const finalLive = sim.getLiveState({
          pointerLocked: false,
          selectedCellRef: selectedCellRefLive.current,
          formulaText: formulaTextRef.current,
        });
        setSummaryState(finalLive);
        onLiveStateChangeRef.current(finalLive);
        onRoundCompleteRef.current(tickRes.record);
      } else if (sim.getStatus() === 'running') {
        emitLiveState(false);
      }

      // Prune expired effects
      if (effectsRef.current.length > 0) {
        effectsRef.current = effectsRef.current.filter(
          (fx) => nowMs - fx.createdAtMs < EFFECT_DURATION_MS
        );
      }

      const { width, height } = canvasSizeRef.current;
      const dpr = canvas.width / Math.max(1, width);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clear chart card surface
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      const plotLeft = PLOT_PAD.left;
      const plotTop = PLOT_PAD.top;
      const plotW = Math.max(120, width - PLOT_PAD.left - PLOT_PAD.right);
      const plotH = Math.max(100, height - PLOT_PAD.top - PLOT_PAD.bottom);
      const plotCenterX = plotLeft + plotW / 2;
      const plotCenterY = plotTop + plotH / 2;

      const fov = curSettings.sensitivity.fov;
      const camYaw = curSettings.inputMode === 'fps' ? cameraRef.current.yawDeg : 0;
      const camPitch = curSettings.inputMode === 'fps' ? cameraRef.current.pitchDeg : 0;

      // Chart title & subtle Excel subtitle
      ctx.fillStyle = '#404040';
      ctx.font = '600 14px "Segoe UI", "Microsoft YaHei", Calibri, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('2026 Q4 区域销售离散分布图', width / 2, 12);

      const liveSnap = sim.getLiveState({
        pointerLocked: pointerLockedRef.current,
        selectedCellRef: selectedCellRefLive.current,
        formulaText: formulaTextRef.current,
      });

      let subtitle = '数据校验就绪 · 点击任意异常样本点开始';
      if (liveSnap.status === 'idle') {
        if (curSettings.inputMode === 'fps') {
          subtitle = pointerLockedRef.current
            ? '数据校验就绪 · 移动准星点击任意异常样本点开始 (Esc 返回报表)'
            : '数据校验就绪 · 点击图表锁定视角，点击任意异常样本点开始';
        }
      } else if (liveSnap.status === 'running') {
        if (curSettings.roundMode === 'timed60') {
          subtitle = `样本校验中 · 剩余 ${liveSnap.timeLeft.toFixed(1)}s · 命中 ${liveSnap.hits} · 准确率 ${liveSnap.accuracy.toFixed(1)}% · 综合分 ${liveSnap.score.toLocaleString()}`;
        } else {
          subtitle = `持续校验热身 · 已耗时 ${liveSnap.timeLeft.toFixed(1)}s · 命中 ${liveSnap.hits} · 准确率 ${liveSnap.accuracy.toFixed(1)}% · KPM ${liveSnap.kpm.toFixed(0)}`;
        }
      } else {
        subtitle = `本轮样本校验已完成 · 综合评分 ${liveSnap.score.toLocaleString()} · 准确率 ${liveSnap.accuracy.toFixed(1)}%`;
      }

      ctx.fillStyle = '#767676';
      ctx.font = '400 11px "Segoe UI", "Microsoft YaHei", Calibri, sans-serif';
      ctx.fillText(subtitle, width / 2, 33);

      // Plot border background
      ctx.fillStyle = '#fcfcfd';
      ctx.fillRect(plotLeft, plotTop, plotW, plotH);

      // Draw projected Excel gridlines inside plot area
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotLeft, plotTop, plotW, plotH);
      ctx.clip();

      const xTicks: { deg: number; x: number }[] = [];
      for (let deg = -60; deg <= 60; deg += 5) {
        const relYaw = deg - camYaw;
        if (Math.abs(relYaw) > 78) continue;
        const { dx } = projectAngleToPlane(relYaw, 0, fov, plotW);
        const x = plotCenterX + dx;
        if (x < plotLeft - 4 || x > plotLeft + plotW + 4) continue;
        xTicks.push({ deg, x });

        const crispX = Math.round(x) + 0.5;
        ctx.strokeStyle = deg === 0 ? '#bfbfbf' : '#eaeaea';
        ctx.lineWidth = deg === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(crispX, plotTop);
        ctx.lineTo(crispX, plotTop + plotH);
        ctx.stroke();
      }

      const yTicks: { deg: number; y: number }[] = [];
      for (let deg = -40; deg <= 40; deg += 5) {
        const relPitch = deg - camPitch;
        if (Math.abs(relPitch) > 78) continue;
        const { dy } = projectAngleToPlane(0, relPitch, fov, plotW);
        const y = plotCenterY + dy;
        if (y < plotTop - 4 || y > plotTop + plotH + 4) continue;
        yTicks.push({ deg, y });

        const crispY = Math.round(y) + 0.5;
        ctx.strokeStyle = deg === 0 ? '#bfbfbf' : '#eaeaea';
        ctx.lineWidth = deg === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(plotLeft, crispY);
        ctx.lineTo(plotLeft + plotW, crispY);
        ctx.stroke();
      }

      // Draw subtle hit/miss feedback rings
      for (const fx of effectsRef.current) {
        const progress = Math.min(1, (nowMs - fx.createdAtMs) / EFFECT_DURATION_MS);
        const alpha = 1 - progress;
        let fxX = fx.screenX ?? plotCenterX;
        let fxY = fx.screenY ?? plotCenterY;

        if (fx.screenX === undefined || fx.screenY === undefined) {
          const proj = projectAngleToPlane(fx.yawDeg - camYaw, fx.pitchDeg - camPitch, fov, plotW);
          fxX = plotCenterX + proj.dx;
          fxY = plotCenterY + proj.dy;
        }

        ctx.save();
        if (fx.kind === 'hit') {
          ctx.strokeStyle = `rgba(33, 115, 70, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(fxX, fxY, 6 + progress * 14, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(196, 62, 28, ${(alpha * 0.35).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(fxX, fxY, 3 + progress * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw the 6 active Sixshot scatter targets
      const themeMeta = THEME_META[curSettings.theme];
      const targets = sim.getTargets();
      for (const target of targets) {
        const relYaw = target.yawDeg - camYaw;
        const relPitch = target.pitchDeg - camPitch;
        if (Math.abs(relYaw) > 78 || Math.abs(relPitch) > 78) continue;

        const { dx, dy } = projectAngleToPlane(relYaw, relPitch, fov, plotW);
        const tx = plotCenterX + dx;
        const ty = plotCenterY + dy;
        const radiusPx = projectAngularRadiusPx(target.radiusDeg, relYaw, fov, plotW);

        if (
          tx + radiusPx < plotLeft ||
          tx - radiusPx > plotLeft + plotW ||
          ty + radiusPx < plotTop ||
          ty - radiusPx > plotTop + plotH
        ) {
          continue;
        }

        const fill = target.variant === 0 ? themeMeta.seriesA : themeMeta.seriesB;
        const stroke = target.variant === 0 ? themeMeta.seriesAStroke : themeMeta.seriesBStroke;

        ctx.beginPath();
        ctx.arc(tx, ty, radiusPx, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        // Crisp subtle specular dot matching Excel chart markers
        if (radiusPx >= 4.5) {
          ctx.beginPath();
          ctx.arc(tx - radiusPx * 0.25, ty - radiusPx * 0.25, radiusPx * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
          ctx.fill();
        }
      }

      // Draw crosshair inside clipped plot area
      if (curSettings.inputMode === 'fps') {
        drawCrosshair(
          ctx,
          plotCenterX,
          plotCenterY,
          curSettings.crosshair,
          plotLeft,
          plotTop,
          plotW,
          plotH,
          themeMeta
        );
      } else if (hoverPosRef.current.inside) {
        const hx = Math.max(plotLeft, Math.min(plotLeft + plotW, hoverPosRef.current.x));
        const hy = Math.max(plotTop, Math.min(plotTop + plotH, hoverPosRef.current.y));
        drawCrosshair(ctx, hx, hy, curSettings.crosshair, plotLeft, plotTop, plotW, plotH, themeMeta);
      }

      ctx.restore();

      // Plot outer border
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.round(plotLeft) + 0.5,
        Math.round(plotTop) + 0.5,
        Math.round(plotW),
        Math.round(plotH)
      );

      // Axis tick labels (outside clipped plot)
      ctx.fillStyle = '#605e5c';
      ctx.font = '400 10px "Segoe UI", Calibri, sans-serif';

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let lastXLabel = -Infinity;
      for (const tick of xTicks) {
        if (tick.x - lastXLabel < 34) continue;
        lastXLabel = tick.x;
        const label = tick.deg > 0 ? `+${tick.deg}` : `${tick.deg}`;
        ctx.fillText(label, tick.x, plotTop + plotH + 6);
      }

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let lastYLabel = -Infinity;
      for (const tick of yTicks) {
        if (tick.y - lastYLabel < 22) continue;
        lastYLabel = tick.y;
        const val = -tick.deg;
        const label = `${val > 0 ? '+' : ''}${val}%`;
        ctx.fillText(label, plotLeft - 7, tick.y);
      }

      // Subtle Excel chart legend at bottom
      const legendY = height - 14;
      ctx.font = '400 11px "Segoe UI", "Microsoft YaHei", Calibri, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const leg1X = width / 2 - 120;
      ctx.fillStyle = themeMeta.seriesA;
      ctx.beginPath();
      ctx.arc(leg1X, legendY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#595959';
      ctx.fillText('华东离散样本', leg1X + 8, legendY);

      const leg2X = width / 2 + 12;
      ctx.fillStyle = themeMeta.seriesB;
      ctx.beginPath();
      ctx.arc(leg2X, legendY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#595959';
      ctx.fillText('华南异常样本', leg2X + 8, legendY);
    };

    rafId = requestAnimationFrame(render);
    const activeTheme = THEME_META[settings.theme];

  return () => cancelAnimationFrame(rafId);
  }, [emitLiveState, releasePointerLockProgrammatically]);

  // Firing & pointer-lock acquisition on mousedown (zero-latency FPS response)
  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      if (!isActiveRef.current) return;

      const curSettings = settingsRef.current;
      const sim = simRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;

      if (sim.getStatus() === 'finished') {
        return;
      }

      const nowMs = performance.now();

      if (curSettings.inputMode === 'fps') {
        if (!pointerLockedRef.current) {
          acquirePointerLock(canvas, curSettings.sensitivity.game !== 'native');
          return;
        }

        const hitTarget = sim.findCircularHit(
          cameraRef.current.yawDeg,
          cameraRef.current.pitchDeg
        );
        const outcome = sim.registerShot(hitTarget ? hitTarget.id : null, nowMs, curSettings);

        if (!outcome.ignored) {
          if (outcome.hit && outcome.hitTarget) {
            playHitSound(curSettings.soundEnabled, curSettings.soundVolume);
            effectsRef.current.push({
              kind: 'hit',
              yawDeg: outcome.hitTarget.yawDeg,
              pitchDeg: outcome.hitTarget.pitchDeg,
              createdAtMs: nowMs,
              color: '#217346',
            });
            const nextRow = (outcome.hitTarget.id * 5) % Q4_SALES_ROWS.length;
            setActiveRowIdx(nextRow);
            formulaTextRef.current = FORMULAS[outcome.hitTarget.id % FORMULAS.length];
          } else {
            playMissSound(curSettings.soundEnabled, curSettings.soundVolume);
            effectsRef.current.push({
              kind: 'miss',
              yawDeg: cameraRef.current.yawDeg,
              pitchDeg: cameraRef.current.pitchDeg,
              createdAtMs: nowMs,
              color: '#c43e1c',
            });
          }
          emitLiveState(true);
        }
      } else {
        // Direct 2D mode: test mouse position against projected targets
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const { width, height } = canvasSizeRef.current;
        const plotLeft = PLOT_PAD.left;
        const plotTop = PLOT_PAD.top;
        const plotW = Math.max(120, width - PLOT_PAD.left - PLOT_PAD.right);
        const plotH = Math.max(100, height - PLOT_PAD.top - PLOT_PAD.bottom);
        const plotCenterX = plotLeft + plotW / 2;
        const plotCenterY = plotTop + plotH / 2;

        // Ignore clicks outside the chart plot area
        if (mx < plotLeft || mx > plotLeft + plotW || my < plotTop || my > plotTop + plotH) {
          return;
        }

        const fov = curSettings.sensitivity.fov;
        let matchedId: number | null = null;
        let bestDist = Infinity;

        for (const target of sim.getTargets()) {
          const { dx, dy } = projectAngleToPlane(target.yawDeg, target.pitchDeg, fov, plotW);
          const tx = plotCenterX + dx;
          const ty = plotCenterY + dy;
          const radiusPx = Math.max(
            4,
            projectAngularRadiusPx(target.radiusDeg, target.yawDeg, fov, plotW)
          );
          const d = Math.hypot(mx - tx, my - ty);
          if (d <= radiusPx && d < bestDist) {
            bestDist = d;
            matchedId = target.id;
          }
        }

        const outcome = sim.registerShot(matchedId, nowMs, curSettings);
        if (!outcome.ignored) {
          if (outcome.hit && outcome.hitTarget) {
            playHitSound(curSettings.soundEnabled, curSettings.soundVolume);
            effectsRef.current.push({
              kind: 'hit',
              yawDeg: outcome.hitTarget.yawDeg,
              pitchDeg: outcome.hitTarget.pitchDeg,
              createdAtMs: nowMs,
              color: '#217346',
            });
            const nextRow = (outcome.hitTarget.id * 5) % Q4_SALES_ROWS.length;
            setActiveRowIdx(nextRow);
            formulaTextRef.current = FORMULAS[outcome.hitTarget.id % FORMULAS.length];
          } else {
            playMissSound(curSettings.soundEnabled, curSettings.soundVolume);
            effectsRef.current.push({
              kind: 'miss',
              yawDeg: 0,
              pitchDeg: 0,
              screenX: mx,
              screenY: my,
              createdAtMs: nowMs,
              color: '#c43e1c',
            });
          }
          emitLiveState(true);
        }
      }
    },
    [emitLiveState]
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
        : 'crosshair'
      : settings.crosshair.style === 'fps'
        ? 'none'
        : 'crosshair';

  const activeTheme = THEME_META[settings.theme];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: '#ffffff',
        overflow: 'hidden',
        userSelect: 'none',
        fontFamily: '"Segoe UI", "Microsoft YaHei", Calibri, sans-serif',
        fontSize: 12,
        color: '#222222',
      }}
    >
      {/* Unified Excel Column Header Row */}
      <div
        style={{
          display: 'flex',
          height: 23,
          minHeight: 23,
          backgroundColor: '#f3f2f1',
          borderBottom: '1px solid #c8c6c4',
          flexShrink: 0,
        }}
      >
        {/* Select-all corner */}
        <div
          style={{
            width: 38,
            minWidth: 38,
            borderRight: '1px solid #c8c6c4',
            position: 'relative',
            backgroundColor: '#f3f2f1',
          }}
        >
          <div
            style={{
              position: 'absolute',
              right: 3,
              bottom: 3,
              width: 0,
              height: 0,
              borderLeft: '8px solid transparent',
              borderBottom: '8px solid #b3b0ad',
            }}
          />
        </div>

        {/* Columns A - D headers */}
        {[
          { letter: 'A', width: 78 },
          { letter: 'B', width: 76 },
          { letter: 'C', width: 76 },
          { letter: 'D', width: 76 },
        ].map((col) => {
          const isHighlighted = col.letter === 'D';
          const activeTheme = THEME_META[settings.theme];

  return (
            <div
              key={col.letter}
              style={{
                width: col.width,
                minWidth: col.width,
                borderRight: '1px solid #c8c6c4',
                borderBottom: isHighlighted ? `2px solid ${activeTheme.primary}` : undefined,
                backgroundColor: isHighlighted ? activeTheme.activeHeaderBg : '#f3f2f1',
                color: isHighlighted ? activeTheme.primary : '#323130',
                fontWeight: isHighlighted ? 600 : 400,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
              }}
            >
              {col.letter}
            </div>
          );
        })}

        {/* Columns E - P headers spanning above embedded chart */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {EXTRA_COL_HEADERS.map((letter) => (
            <div
              key={letter}
              style={{
                flex: '1 0 74px',
                borderRight: '1px solid #c8c6c4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                color: '#323130',
              }}
            >
              {letter}
            </div>
          ))}
        </div>
      </div>

      {/* Main Split Worksheet Body */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Left Data Table: Row Numbers + Columns A-D */}
        <div
          style={{
            width: 38 + 78 + 76 + 76 + 76,
            minWidth: 38 + 78 + 76 + 76 + 76,
            display: 'flex',
            flexDirection: 'column',
            borderRight: '1px solid #d4d4d4',
            overflow: 'hidden',
            backgroundColor: '#ffffff',
          }}
        >
          {/* Row 1: Column Labels */}
          <div
            style={{
              display: 'flex',
              height: 24,
              minHeight: 24,
              borderBottom: '1px solid #d4d4d4',
              backgroundColor: activeTheme.headerRowBg,
              fontWeight: 600,
              fontSize: 11,
              color: activeTheme.headerRowText,
            }}
          >
            <div
              style={{
                width: 38,
                minWidth: 38,
                backgroundColor: '#f3f2f1',
                borderRight: '1px solid #c8c6c4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 400,
                color: '#323130',
              }}
            >
              1
            </div>
            <div
              style={{
                width: 78,
                padding: '0 6px',
                borderRight: '1px solid #d4d4d4',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              区域编号
            </div>
            <div
              style={{
                width: 76,
                padding: '0 6px',
                borderRight: '1px solid #d4d4d4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              季度均值
            </div>
            <div
              style={{
                width: 76,
                padding: '0 6px',
                borderRight: '1px solid #d4d4d4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              偏差幅度
            </div>
            <div
              style={{
                width: 76,
                padding: '0 6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              离散系数
            </div>
          </div>

          {/* Data Rows 2..25 */}
          <div style={{ flex: 1, overflow: 'hidden' }}>
            {Q4_SALES_ROWS.map((row, idx) => {
              const rowNumber = idx + 2;
              const isSelectedRow = idx === activeRowIdx;
              const activeTheme = THEME_META[settings.theme];

  return (
                <div
                  key={row.region}
                  onClick={() => {
                    setActiveRowIdx(idx);
                    selectedCellRefLive.current = `D${rowNumber}`;
                    emitLiveState(true);
                  }}
                  style={{
                    display: 'flex',
                    height: 23,
                    borderBottom: '1px solid #e1e1e1',
                    backgroundColor: idx % 2 === 1 ? '#fafafa' : '#ffffff',
                    fontSize: 11,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      minWidth: 38,
                      backgroundColor: isSelectedRow ? activeTheme.activeHeaderBg : '#f3f2f1',
                      borderRight: isSelectedRow
                        ? `2px solid ${activeTheme.primary}`
                        : '1px solid #c8c6c4',
                      color: isSelectedRow ? activeTheme.primary : '#323130',
                      fontWeight: isSelectedRow ? 600 : 400,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {rowNumber}
                  </div>
                  <div
                    style={{
                      width: 78,
                      padding: '0 6px',
                      borderRight: '1px solid #e1e1e1',
                      display: 'flex',
                      alignItems: 'center',
                      color: '#323130',
                    }}
                  >
                    {row.region}
                  </div>
                  <div
                    style={{
                      width: 76,
                      padding: '0 6px',
                      borderRight: '1px solid #e1e1e1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {row.mean}
                  </div>
                  <div
                    style={{
                      width: 76,
                      padding: '0 6px',
                      borderRight: '1px solid #e1e1e1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      fontVariantNumeric: 'tabular-nums',
                      color: row.variancePositive ? '#217346' : '#b42318',
                    }}
                  >
                    {row.variance}
                  </div>
                  <div
                    style={{
                      width: 76,
                      padding: '0 6px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      fontVariantNumeric: 'tabular-nums',
                      boxShadow: isSelectedRow
                        ? `inset 0 0 0 2px ${activeTheme.primary}`
                        : undefined,
                      backgroundColor: isSelectedRow ? activeTheme.primaryTint : undefined,
                    }}
                  >
                    {row.dispersion}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Worksheet Grid Area with Embedded Excel Scatter Chart */}
        <div
          style={{
            flex: 1,
            position: 'relative',
            minWidth: 0,
            padding: 10,
            backgroundImage:
              'linear-gradient(to right, #e6e6e6 1px, transparent 1px), linear-gradient(to bottom, #e6e6e6 1px, transparent 1px)',
            backgroundSize: '74px 23px',
            backgroundColor: '#ffffff',
            display: 'flex',
          }}
        >
          {/* Embedded Excel Chart Container */}
          <div
            ref={containerRef}
            style={{
              flex: 1,
              position: 'relative',
              backgroundColor: '#ffffff',
              border: '1px solid #c8c6c4',
              boxShadow: '0 1px 3px rgba(0, 0, 0, 0.06)',
              overflow: 'hidden',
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

            {/* Clean Excel-styled Round Completion Summary Overlay */}
            {summaryState && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(255, 255, 255, 0.78)',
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
                    <span>数据校验报告 · 散点分布图</span>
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
                          ['有效命中 / 总点击', `${summaryState.hits} / ${summaryState.clicks}`],
                          ['样本准确率', `${summaryState.accuracy.toFixed(1)}%`],
                          ['核对速率 (KPM)', `${summaryState.kpm.toFixed(1)}`],
                          ['平均反应耗时 (TTK)', `${summaryState.avgTtkMs} ms`],
                          ['偏差未命中项', `${summaryState.misses}`],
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
        </div>
      </div>
    </div>
  );
};
