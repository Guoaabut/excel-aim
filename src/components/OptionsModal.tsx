import React, { useEffect, useRef, useState } from 'react';
import {
  calculateCmPer360,
  calculateSensFromCm360,
} from '../engine/sensitivity';
import {
  THEME_LIST,
  THEME_META,
  isDefaultThemeWindowTitle,
} from '../theme';
import {
  AimInputMode,
  AppSettings,
  CrosshairStyle,
  GamePreset,
  RoundMode,
  TargetSizePreset,
  ThemeId,
} from '../types';

type OptionsTab = 'general' | 'sensitivity' | 'crosshair' | 'stealth';

export interface OptionsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  historyCount: number;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
  onClearHistory: () => void;
}

const GAME_OPTIONS: { id: GamePreset; label: string; defaultFov: number }[] = [
  { id: 'native', label: '原生系统灵敏度（默认 1:1 鼠标速度）', defaultFov: 103 },
  { id: 'valorant', label: 'Valorant (无畏契约)', defaultFov: 103 },
  { id: 'cs2', label: 'CS2 / CS:GO', defaultFov: 106.26 },
  { id: 'apex', label: 'Apex Legends', defaultFov: 110 },
  { id: 'ow2', label: 'Overwatch 2 (守望先锋)', defaultFov: 103 },
  { id: 'cm360', label: '直接指定 cm/360°', defaultFov: 103 },
];

const CROSSHAIR_PRESET_COLORS = [
  '#00d26a',
  '#217346',
  '#00e5ff',
  '#ff3b30',
  '#ffd60a',
  '#111111',
];

function cloneSettings(s: AppSettings): AppSettings {
  return {
    ...s,
    sensitivity: { ...s.sensitivity },
    crosshair: { ...s.crosshair },
  };
}

export const OptionsModal: React.FC<OptionsModalProps> = ({
  isOpen,
  settings,
  historyCount,
  onSave,
  onClose,
  onClearHistory,
}) => {
  const [tab, setTab] = useState<OptionsTab>('general');
  const [draft, setDraft] = useState<AppSettings>(() => cloneSettings(settings));
  const [confirmReset, setConfirmReset] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(cloneSettings(settings));
      setConfirmReset(false);
    }
  }, [isOpen, settings]);

  // Draw live crosshair preview
  useEffect(() => {
    if (!isOpen || tab !== 'crosshair') return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = 136;
    const h = 92;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle Excel grid background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ececec';
    ctx.lineWidth = 1;
    for (let x = 22; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = 18; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }

    const cx = w / 2;
    const cy = h / 2;
    const ch = draft.crosshair;

    const draftMeta = THEME_META[draft.theme];
    if (ch.style === 'stealth') {
      ctx.save();
      ctx.strokeStyle = draftMeta.stealthGuideRgba;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, 6);
      ctx.lineTo(cx, h - 6);
      ctx.moveTo(6, cy);
      ctx.lineTo(w - 6, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = draftMeta.primary;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = ch.color;
      const halfThick = ch.thickness / 2;
      // Top
      ctx.fillRect(cx - halfThick, cy - ch.gap - ch.size, ch.thickness, ch.size);
      // Bottom
      ctx.fillRect(cx - halfThick, cy + ch.gap, ch.thickness, ch.size);
      // Left
      ctx.fillRect(cx - ch.gap - ch.size, cy - halfThick, ch.size, ch.thickness);
      // Right
      ctx.fillRect(cx + ch.gap, cy - halfThick, ch.size, ch.thickness);
      if (ch.dot) {
        ctx.fillRect(cx - halfThick, cy - halfThick, ch.thickness, ch.thickness);
      }
      ctx.restore();
    }
  }, [isOpen, tab, draft.crosshair, draft.theme]);

  if (!isOpen) return null;

  const handleGameChange = (game: GamePreset) => {
    setDraft((prev) => {
      if (game === 'native') {
        return {
          ...prev,
          sensitivity: {
            ...prev.sensitivity,
            game: 'native',
            nativeScale:
              Number.isFinite(prev.sensitivity.nativeScale) && prev.sensitivity.nativeScale > 0
                ? prev.sensitivity.nativeScale
                : 1,
          },
        };
      }
      const { dpi, cmPer360 } = prev.sensitivity;
      const safeCm = cmPer360 > 1 ? cmPer360 : 46.66;
      const nextSens =
        game === 'cm360'
          ? prev.sensitivity.inGameSens
          : Number(calculateSensFromCm360(game, dpi, safeCm).toFixed(4));
      return {
        ...prev,
        sensitivity: {
          ...prev.sensitivity,
          game,
          cmPer360: safeCm,
          inGameSens: nextSens,
        },
      };
    });
  };

  const handleNativeScaleChange = (raw: string) => {
    const val = Number(raw);
    const nativeScale = Number.isFinite(val) ? Math.max(0.1, Math.min(4, val)) : 1;
    setDraft((prev) => ({
      ...prev,
      sensitivity: { ...prev.sensitivity, nativeScale },
    }));
  };

  const handleDpiChange = (raw: string) => {
    const dpi = Math.max(100, Math.min(25600, Number(raw) || 800));
    setDraft((prev) => {
      const { game, inGameSens, cmPer360 } = prev.sensitivity;
      if (game === 'cm360') {
        return {
          ...prev,
          sensitivity: { ...prev.sensitivity, dpi },
        };
      }
      const nextCm = Number(
        calculateCmPer360(game, dpi, inGameSens, cmPer360).toFixed(2)
      );
      return {
        ...prev,
        sensitivity: { ...prev.sensitivity, dpi, cmPer360: nextCm },
      };
    });
  };

  const handleSensChange = (raw: string) => {
    const val = Number(raw);
    const inGameSens = Number.isFinite(val) && val > 0 ? val : 0.01;
    setDraft((prev) => {
      const { game, dpi, cmPer360 } = prev.sensitivity;
      const nextCm = Number(
        calculateCmPer360(game, dpi, inGameSens, cmPer360).toFixed(2)
      );
      return {
        ...prev,
        sensitivity: {
          ...prev.sensitivity,
          inGameSens,
          cmPer360: nextCm,
        },
      };
    });
  };

  const handleCm360Change = (raw: string) => {
    const val = Number(raw);
    const cmPer360 = Number.isFinite(val) && val > 1 ? val : 10;
    setDraft((prev) => {
      const { game, dpi } = prev.sensitivity;
      const nextSens =
        game === 'cm360'
          ? prev.sensitivity.inGameSens
          : Number(calculateSensFromCm360(game, dpi, cmPer360).toFixed(4));
      return {
        ...prev,
        sensitivity: {
          ...prev.sensitivity,
          cmPer360,
          inGameSens: nextSens,
        },
      };
    });
  };

  const handleFovChange = (raw: string) => {
    const val = Number(raw);
    const fov = Number.isFinite(val) ? Math.max(60, Math.min(130, val)) : 103;
    setDraft((prev) => ({
      ...prev,
      sensitivity: { ...prev.sensitivity, fov },
    }));
  };

  const handleThemeChange = (nextTheme: ThemeId) => {
    setDraft((prev) => ({
      ...prev,
      theme: nextTheme,
      windowTitle: isDefaultThemeWindowTitle(prev.windowTitle)
        ? THEME_META[nextTheme].defaultWindowTitle
        : prev.windowTitle,
    }));
  };

  const handleApply = () => {
    onSave(draft);
    onClose();
  };

  const modalTitle = THEME_META[draft.theme].modalTitle;

  return (
    <div
      className="excel-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="excel-modal"
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
      >
        <div className="excel-modal-header">
          <span>{modalTitle}</span>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        <div className="excel-modal-body">
          <nav className="excel-modal-sidebar" aria-label="选项分类">
            <button
              type="button"
              className={`modal-nav-item ${tab === 'general' ? 'active' : ''}`}
              onClick={() => setTab('general')}
            >
              常规
            </button>
            <button
              type="button"
              className={`modal-nav-item ${
                tab === 'sensitivity' ? 'active' : ''
              }`}
              onClick={() => setTab('sensitivity')}
            >
              灵敏度换算
            </button>
            <button
              type="button"
              className={`modal-nav-item ${
                tab === 'crosshair' ? 'active' : ''
              }`}
              onClick={() => setTab('crosshair')}
            >
              准星与音效
            </button>
            <button
              type="button"
              className={`modal-nav-item ${tab === 'stealth' ? 'active' : ''}`}
              onClick={() => setTab('stealth')}
            >
              防穿帮与主题
            </button>
          </nav>

          <div className="excel-modal-content">
            {tab === 'general' && (
              <div>
                <h3 className="modal-section-title">常规工作表与校验参数</h3>
                <div className="modal-field-grid">
                  <label className="modal-label" htmlFor="opt-input-mode">
                    输入模式 (视图对齐)
                  </label>
                  <select
                    id="opt-input-mode"
                    className="modal-select"
                    value={draft.inputMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        inputMode: e.target.value as AimInputMode,
                      }))
                    }
                  >
                    <option value="fps">FPS 锁鼠模式（Raw Input 视角旋转）</option>
                    <option value="direct2d">2D 直点模式（普通桌面光标）</option>
                  </select>

                  <label className="modal-label" htmlFor="opt-round-mode">
                    校验周期
                  </label>
                  <select
                    id="opt-round-mode"
                    className="modal-select"
                    value={draft.roundMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        roundMode: e.target.value as RoundMode,
                      }))
                    }
                  >
                    <option value="timed60">60 秒标准计时校验</option>
                    <option value="endless">无限热身模式</option>
                  </select>

                  <label className="modal-label" htmlFor="opt-target-size">
                    目标字号 (目标尺寸)
                  </label>
                  <select
                    id="opt-target-size"
                    className="modal-select"
                    value={draft.targetSize}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        targetSize: e.target.value as TargetSizePreset,
                      }))
                    }
                  >
                    <option value="tiny">9pt 极小（高精度微调 Sixshot）</option>
                    <option value="standard">11pt 标准（均衡定位）</option>
                    <option value="large">14pt 偏大（高速拉枪节奏）</option>
                  </select>

                  <label className="modal-label" htmlFor="opt-miss-penalty">
                    空枪扣分惩罚
                  </label>
                  <div className="modal-inline-row">
                    <input
                      id="opt-miss-penalty"
                      type="number"
                      className="modal-input"
                      style={{ width: 110 }}
                      min={0}
                      max={2000}
                      step={50}
                      value={draft.missPenalty}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          missPenalty: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                    <span className="modal-hint">每次未命中扣除的分数（默认 250）</span>
                  </div>
                </div>
              </div>
            )}

            {tab === 'sensitivity' && (
              <div>
                <h3 className="modal-section-title">FPS 灵敏度与 3D 视角换算</h3>
                <div className="modal-field-grid">
                  <label className="modal-label" htmlFor="opt-game-preset">
                    灵敏度模式
                  </label>
                  <select
                    id="opt-game-preset"
                    className="modal-select"
                    value={draft.sensitivity.game}
                    onChange={(e) =>
                      handleGameChange(e.target.value as GamePreset)
                    }
                  >
                    {GAME_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>

                  {draft.sensitivity.game === 'native' ? (
                    <>
                      <label className="modal-label" htmlFor="opt-native-scale">
                        原生倍率
                      </label>
                      <div className="modal-inline-row">
                        <input
                          id="opt-native-scale"
                          type="number"
                          className="modal-input"
                          style={{ width: 110 }}
                          min={0.1}
                          max={4}
                          step={0.05}
                          value={draft.sensitivity.nativeScale}
                          onChange={(e) => handleNativeScaleChange(e.target.value)}
                        />
                        <div className="ribbon-row">
                          {[0.5, 0.8, 1.0, 1.25, 1.5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="excel-mini-btn"
                              onClick={() => handleNativeScaleChange(String(s))}
                            >
                              {s}x
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="modal-label" htmlFor="opt-dpi">
                        鼠标 DPI
                      </label>
                      <div className="modal-inline-row">
                        <input
                          id="opt-dpi"
                          type="number"
                          className="modal-input"
                          style={{ width: 110 }}
                          min={100}
                          max={25600}
                          step={50}
                          value={draft.sensitivity.dpi}
                          onChange={(e) => handleDpiChange(e.target.value)}
                        />
                        <div className="ribbon-row">
                          {[400, 800, 1600].map((d) => (
                            <button
                              key={d}
                              type="button"
                              className="excel-mini-btn"
                              onClick={() => handleDpiChange(String(d))}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="modal-label" htmlFor="opt-sens">
                        游戏内灵敏度
                      </label>
                      <input
                        id="opt-sens"
                        type="number"
                        className="modal-input"
                        style={{ width: 140 }}
                        step={0.01}
                        min={0.001}
                        disabled={draft.sensitivity.game === 'cm360'}
                        value={draft.sensitivity.inGameSens}
                        onChange={(e) => handleSensChange(e.target.value)}
                      />

                      <label className="modal-label" htmlFor="opt-cm360">
                        物理距离 cm/360°
                      </label>
                      <div className="modal-inline-row">
                        <input
                          id="opt-cm360"
                          type="number"
                          className="modal-input"
                          style={{ width: 140 }}
                          step={0.1}
                          min={5}
                          max={200}
                          value={draft.sensitivity.cmPer360}
                          onChange={(e) => handleCm360Change(e.target.value)}
                        />
                        <span className="modal-hint">与游戏内灵敏度双向实时换算</span>
                      </div>

                      <label className="modal-label" htmlFor="opt-fov">
                        水平视场角 (FOV°)
                      </label>
                      <div className="modal-inline-row">
                        <input
                          id="opt-fov"
                          type="number"
                          className="modal-input"
                          style={{ width: 110 }}
                          min={60}
                          max={130}
                          step={0.5}
                          value={draft.sensitivity.fov}
                          onChange={(e) => handleFovChange(e.target.value)}
                        />
                        <div className="ribbon-row">
                          <button
                            type="button"
                            className="excel-mini-btn"
                            onClick={() => handleFovChange('103')}
                          >
                            Val/OW 103°
                          </button>
                          <button
                            type="button"
                            className="excel-mini-btn"
                            onClick={() => handleFovChange('106.26')}
                          >
                            CS2 106.3°
                          </button>
                          <button
                            type="button"
                            className="excel-mini-btn"
                            onClick={() => handleFovChange('110')}
                          >
                            Apex 110°
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                <p className="modal-hint" style={{ marginTop: 12 }}>
                  {draft.sensitivity.game === 'native'
                    ? '提示：原生系统灵敏度模式直接采用 Windows 鼠标原生速度，1:1 等比移动画布与表格，无任何额外缩放减速。'
                    : '提示：游戏换算模式通过 Pointer Lock Raw Input 采集原始鼠标计数，并按透视切线投影映射到平面坐标。'}
                </p>
              </div>
            )}

            {tab === 'crosshair' && (
              <div>
                <h3 className="modal-section-title">辅助线 / 准星与提示音效</h3>

                <div className="crosshair-preview-box" style={{ marginBottom: 12 }}>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>实时预览</div>
                    <p className="modal-hint">
                      隐蔽细线呈现为 Excel 虚线参考坐标；FPS 准星支持自定义尺寸与配色。
                    </p>
                  </div>
                  <canvas
                    ref={previewCanvasRef}
                    className="crosshair-preview-canvas"
                  />
                </div>

                <div className="modal-field-grid">
                  <label className="modal-label" htmlFor="opt-ch-style">
                    准星风格
                  </label>
                  <select
                    id="opt-ch-style"
                    className="modal-select"
                    value={draft.crosshair.style}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        crosshair: {
                          ...prev.crosshair,
                          style: e.target.value as CrosshairStyle,
                        },
                      }))
                    }
                  >
                    <option value="stealth">隐蔽细线（Excel 坐标虚线）</option>
                    <option value="fps">FPS 准星（自定义十字）</option>
                  </select>

                  <label className="modal-label" htmlFor="opt-ch-color">
                    准星颜色
                  </label>
                  <div className="modal-inline-row">
                    <input
                      id="opt-ch-color"
                      type="color"
                      value={draft.crosshair.color}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          crosshair: { ...prev.crosshair, color: e.target.value },
                        }))
                      }
                      style={{ width: 36, height: 26, padding: 1, border: '1px solid #c8c6c4' }}
                    />
                    {CROSSHAIR_PRESET_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            crosshair: { ...prev.crosshair, color: hex },
                          }))
                        }
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 2,
                          border:
                            draft.crosshair.color === hex
                              ? '2px solid #217346'
                              : '1px solid #c8c6c4',
                          background: hex,
                          cursor: 'pointer',
                        }}
                        aria-label={`选择颜色 ${hex}`}
                      />
                    ))}
                  </div>

                  <label className="modal-label">长度 / 粗细 / 中心间隙</label>
                  <div className="modal-inline-row">
                    <span className="modal-hint">长</span>
                    <input
                      type="number"
                      className="modal-input"
                      style={{ width: 58 }}
                      min={2}
                      max={20}
                      value={draft.crosshair.size}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          crosshair: {
                            ...prev.crosshair,
                            size: Math.max(1, Number(e.target.value) || 4),
                          },
                        }))
                      }
                    />
                    <span className="modal-hint">粗</span>
                    <input
                      type="number"
                      className="modal-input"
                      style={{ width: 58 }}
                      min={1}
                      max={6}
                      value={draft.crosshair.thickness}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          crosshair: {
                            ...prev.crosshair,
                            thickness: Math.max(1, Number(e.target.value) || 2),
                          },
                        }))
                      }
                    />
                    <span className="modal-hint">隙</span>
                    <input
                      type="number"
                      className="modal-input"
                      style={{ width: 58 }}
                      min={0}
                      max={12}
                      value={draft.crosshair.gap}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          crosshair: {
                            ...prev.crosshair,
                            gap: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                    />
                  </div>

                  <span className="modal-label">中心点</span>
                  <label className="modal-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draft.crosshair.dot}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          crosshair: {
                            ...prev.crosshair,
                            dot: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>显示准星中心点</span>
                  </label>

                  <span className="modal-label">命中提示音</span>
                  <div className="modal-inline-row">
                    <label className="modal-checkbox-row">
                      <input
                        type="checkbox"
                        checked={draft.soundEnabled}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            soundEnabled: e.target.checked,
                          }))
                        }
                      />
                      <span>开启轻声机械反馈音</span>
                    </label>
                  </div>

                  <label className="modal-label" htmlFor="opt-volume">
                    提示音量 ({Math.round(draft.soundVolume * 100)}%)
                  </label>
                  <input
                    id="opt-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={!draft.soundEnabled}
                    value={draft.soundVolume}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        soundVolume: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
            )}

            {tab === 'stealth' && (
              <div>
                <h3 className="modal-section-title">界面伪装主题（Excel / WPS / 飞书）</h3>
                <div className="theme-cards-grid" role="radiogroup" aria-label="伪装主题">
                  {THEME_LIST.map((id) => {
                    const meta = THEME_META[id];
                    const isSelected = draft.theme === id;
                    const topBg =
                      id === 'excel'
                        ? '#217346'
                        : id === 'wps'
                        ? '#1c9c56'
                        : '#ffffff';
                    const barColor =
                      id === 'feishu' ? '#dee0e3' : 'rgba(255,255,255,0.42)';
                    const dotColor = id === 'feishu' ? '#00b42a' : '#ffffff';
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`theme-card ${isSelected ? 'active' : ''}`}
                        onClick={() => handleThemeChange(id)}
                      >
                        <div className="theme-card-preview">
                          <div
                            className="theme-preview-top"
                            style={{
                              background: topBg,
                              borderBottom:
                                id === 'feishu' ? '1px solid #e5e6eb' : undefined,
                            }}
                          >
                            <span
                              className="theme-preview-dot"
                              style={{ background: dotColor }}
                            />
                            <span
                              className="theme-preview-bar"
                              style={{ background: barColor }}
                            />
                          </div>
                          <div className="theme-preview-body">
                            <span
                              className="theme-preview-pill"
                              style={{ background: meta.primary }}
                            />
                            <span
                              className="theme-preview-cell"
                              style={{ background: meta.primaryTint }}
                            />
                            <span className="theme-preview-cell" />
                          </div>
                        </div>
                        <div className="theme-card-meta">
                          <div className="theme-card-title">
                            <span>{meta.name}</span>
                            {isSelected && (
                              <span style={{ color: meta.primary, fontSize: 11 }}>✓</span>
                            )}
                          </div>
                          <div className="theme-card-desc">{meta.description}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <h3 className="modal-section-title">防穿帮与工作簿伪装设置</h3>
                <div className="modal-field-grid">
                  <label className="modal-label" htmlFor="opt-win-title">
                    窗口标题文字
                  </label>
                  <input
                    id="opt-win-title"
                    type="text"
                    className="modal-input"
                    value={draft.windowTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        windowTitle: e.target.value,
                      }))
                    }
                    placeholder="2026_Q4_部门预算核算.xlsx - Excel"
                  />

                  <span className="modal-label">窗口失焦自动伪装</span>
                  <label className="modal-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draft.autoDecoyOnBlur}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          autoDecoyOnBlur: e.target.checked,
                        }))
                      }
                    />
                    <span>
                      Alt+Tab 或切换窗口时自动解除锁鼠并切回「Q4预算汇总」表
                    </span>
                  </label>

                  <span className="modal-label">快捷老板键</span>
                  <p className="modal-hint">
                    任意时刻按下 <strong>Esc</strong> 立即退出锁鼠并切换至财务预算报表；按{' '}
                    <strong>R</strong> 键快速重开当前轮次。
                  </p>
                </div>

                <div className="modal-danger-zone">
                  <div>
                    <div style={{ fontWeight: 600, color: '#9c1c1c' }}>
                      清空数据透视历史记录
                    </div>
                    <div className="modal-hint">
                      当前本地已保存 {historyCount} 条校验记录，清空后无法恢复。
                    </div>
                  </div>
                  {confirmReset ? (
                    <div className="ribbon-row">
                      <button
                        type="button"
                        className="excel-btn-danger"
                        onClick={() => {
                          onClearHistory();
                          setConfirmReset(false);
                        }}
                      >
                        确认清空
                      </button>
                      <button
                        type="button"
                        className="excel-mini-btn"
                        onClick={() => setConfirmReset(false)}
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="excel-btn-danger"
                      disabled={historyCount === 0}
                      onClick={() => setConfirmReset(true)}
                    >
                      重置历史记录
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="excel-modal-footer">
          <button
            type="button"
            className="excel-btn-secondary"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="excel-btn-primary"
            onClick={handleApply}
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
};
