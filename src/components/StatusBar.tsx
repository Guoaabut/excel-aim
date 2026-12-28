import React, { useState } from 'react';
import { AppSettings, LiveRoundState, SheetId } from '../types';

export interface StatusBarProps {
  activeSheet: SheetId;
  settings: AppSettings;
  liveState: LiveRoundState;
  decoySummary?: {
    count: number;
    sumLabel: string;
  };
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeSheet,
  settings,
  liveState,
  decoySummary,
}) => {
  const [zoom, setZoom] = useState(100);

  const isArena = activeSheet === 'scatter' || activeSheet === 'grid';

  const getStatusLabel = () => {
    if (activeSheet === 'decoy') return '就绪 · 财务预算核对模式';
    if (activeSheet === 'pivot') return '就绪 · 数据透视汇总';

    const modeName = settings.inputMode === 'fps' ? 'FPS锁鼠' : '2D直点';
    if (liveState.status === 'running') {
      return `正在校验 · ${modeName}`;
    }
    if (liveState.status === 'finished') {
      return `校验完成 · 按 R 重开`;
    }
    return `就绪 · ${modeName}`;
  };

  const timeLabel =
    settings.roundMode === 'timed60'
      ? `倒计时: ${liveState.timeLeft.toFixed(1)}s`
      : `已用时: ${liveState.timeLeft.toFixed(1)}s`;

  return (
    <footer className="excel-statusbar" aria-label="状态栏">
      <div className="statusbar-left">
        <span className="status-indicator">
          <span
            className={`status-dot ${
              isArena && liveState.status === 'running' ? 'running' : ''
            }`}
          />
          <span>{getStatusLabel()}</span>
        </span>
        {isArena && (
          <span className="status-hint">按 R 重开 · Esc 切报表</span>
        )}
      </div>

      <div className="statusbar-right">
        {isArena ? (
          <div className="status-aggregates">
            <span>准确率: {liveState.accuracy.toFixed(1)}%</span>
            <span className="status-agg-sep">|</span>
            <span>计数: {liveState.hits}</span>
            <span className="status-agg-sep">|</span>
            <span>平均值(TTK): {Math.round(liveState.avgTtkMs)}ms</span>
            <span className="status-agg-sep">|</span>
            <span>求和: {Math.round(liveState.score).toLocaleString()}</span>
            <span className="status-agg-sep">|</span>
            <span>{timeLabel}</span>
          </div>
        ) : (
          <div className="status-aggregates">
            <span>
              计数: {decoySummary ? decoySummary.count : 20}
            </span>
            <span className="status-agg-sep">|</span>
            <span>
              {decoySummary ? decoySummary.sumLabel : '求和: 5,457.00'}
            </span>
          </div>
        )}

        <div className="status-view-icons" aria-hidden="true">
          <button type="button" className="status-view-btn active" title="普通视图">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <rect x="1" y="1" width="10" height="10" stroke="currentColor" strokeWidth="1" />
              <path d="M1 4.5h10M4.5 1v10" stroke="currentColor" strokeWidth="0.9" />
            </svg>
          </button>
          <button type="button" className="status-view-btn" title="页面布局">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <rect x="1.5" y="1" width="9" height="10" stroke="currentColor" strokeWidth="1" />
              <line x1="1.5" y1="3.5" x2="10.5" y2="3.5" stroke="currentColor" strokeWidth="0.9" />
            </svg>
          </button>
        </div>

        <div className="status-zoom">
          <span>-</span>
          <input
            type="range"
            className="zoom-slider"
            min={70}
            max={140}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="缩放比例"
          />
          <span>+</span>
          <span style={{ minWidth: 32, textAlign: 'right' }}>{zoom}%</span>
        </div>
      </div>
    </footer>
  );
};
