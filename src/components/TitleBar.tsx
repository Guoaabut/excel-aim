import React from 'react';
import { tauriBridge } from '../tauriBridge';

export interface TitleBarProps {
  windowTitle: string;
  autoDecoyOnBlur: boolean;
  onToggleAutoDecoy: () => void;
  onOpenOptions: () => void;
  onExportCsv: () => void;
  onResetRound: () => void;
  onBossKey: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  windowTitle,
  autoDecoyOnBlur,
  onToggleAutoDecoy,
  onOpenOptions,
  onExportCsv,
  onResetRound,
  onBossKey,
}) => {
  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a')) return;
    void tauriBridge.startDragWindow();
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a')) return;
    void tauriBridge.toggleMaximizeWindow();
  };

  return (
    <header
      className="excel-titlebar"
      onMouseDown={handleDragMouseDown}
      onDoubleClick={handleDoubleClick}
    >
      <div className="titlebar-left">
        <span className="excel-brand-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
            <rect x="2" y="2" width="16" height="16" rx="2" fill="#107c41" stroke="#ffffff" strokeWidth="1.2" />
            <path d="M6.2 6.2L13.8 13.8M13.8 6.2L6.2 13.8" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </span>

        <button
          type="button"
          className="autosave-toggle"
          onClick={onToggleAutoDecoy}
          title={
            autoDecoyOnBlur
              ? '自动保存已开启（窗口失焦时自动切回预算表）'
              : '自动保存已关闭（窗口失焦不自动切换）'
          }
        >
          <span>自动保存</span>
          <span className={`autosave-pill ${autoDecoyOnBlur ? 'on' : ''}`}>
            <span className="autosave-knob" />
          </span>
        </button>

        <span className="qat-divider" />

        <button
          type="button"
          className="qat-btn"
          onClick={onExportCsv}
          title="保存 / 导出数据记录 (CSV)"
          aria-label="保存"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <path
              d="M3 2.5h8.2L13.5 4.8V13a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V3a.5.5 0 0 1 .5-.5Z"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <path d="M5 2.5v3.5h5.5V2.5M5 13.5V9h6v4.5" stroke="currentColor" strokeWidth="1.1" />
          </svg>
        </button>

        <button
          type="button"
          className="qat-btn"
          onClick={onResetRound}
          title="撤销 / 刷新当前数据 (R)"
          aria-label="撤销"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <path
              d="M5.5 4.5L2.5 7.5L5.5 10.5M3 7.5h6.5a3.5 3.5 0 1 1 0 7H7"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <button
          type="button"
          className="qat-btn"
          onClick={onBossKey}
          title="快速切回预算汇总报表 (Esc)"
          aria-label="切回报表"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <path
              d="M10.5 4.5L13.5 7.5L10.5 10.5M13 7.5H6.5a3.5 3.5 0 1 0 0 7H9"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div className="titlebar-center">
        <span className="titlebar-filename" title={windowTitle}>
          {windowTitle}
        </span>

        <button
          type="button"
          className="titlebar-search"
          onClick={onOpenOptions}
          title="打开 Excel 选项与参数设置"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.3" />
            <path d="M10.4 10.4L13.6 13.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span className="titlebar-search-text">搜索 (Alt+Q)</span>
        </button>
      </div>

      <div className="titlebar-right">
        <button
          type="button"
          className="titlebar-user-badge"
          onClick={onOpenOptions}
          title="工作簿配置"
        >
          <span className="user-avatar">财</span>
          <span>财务分析</span>
        </button>

        <button
          type="button"
          className="win-ctrl-btn"
          onClick={() => void tauriBridge.minimizeWindow()}
          title="最小化"
          aria-label="最小化"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <line x1="0" y1="5" x2="10" y2="5" stroke="currentColor" strokeWidth="1.1" />
          </svg>
        </button>

        <button
          type="button"
          className="win-ctrl-btn"
          onClick={() => void tauriBridge.toggleMaximizeWindow()}
          title="最大化 / 还原"
          aria-label="最大化"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <rect x="0.8" y="0.8" width="8.4" height="8.4" stroke="currentColor" strokeWidth="1.1" />
          </svg>
        </button>

        <button
          type="button"
          className="win-ctrl-btn close"
          onClick={() => void tauriBridge.closeWindow()}
          title="关闭"
          aria-label="关闭"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="1.15" />
          </svg>
        </button>
      </div>
    </header>
  );
};
