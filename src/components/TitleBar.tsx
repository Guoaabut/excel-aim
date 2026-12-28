import React from 'react';
import { tauriBridge } from '../tauriBridge';
import { THEME_META } from '../theme';
import type { ThemeId } from '../types';

export interface TitleBarProps {
  theme: ThemeId;
  windowTitle: string;
  autoDecoyOnBlur: boolean;
  onToggleAutoDecoy: () => void;
  onOpenOptions: () => void;
  onExportCsv: () => void;
  onResetRound: () => void;
  onBossKey: () => void;
}

const BrandIcon: React.FC<{ theme: ThemeId }> = ({ theme }) => {
  if (theme === 'wps') {
    return (
      <svg width="20" height="20" viewBox="0 0 22 22" fill="none">
        <rect x="1.5" y="1.5" width="19" height="19" rx="4.5" fill="#ffffff" fillOpacity="0.18" stroke="#ffffff" strokeWidth="1.2" />
        <path
          d="M14.8 8.3c0-1.3-1.2-2.2-3.7-2.2-2.3 0-3.6 1-3.6 2.5 0 1.5 1.1 2.2 3.4 2.7 1.8.4 2.4.7 2.4 1.5 0 .8-.8 1.3-2.2 1.3-1.5 0-2.4-.5-2.7-1.4H6.5c.3 1.9 1.8 3 4.5 3 2.8 0 4.3-1.2 4.3-3 0-1.6-1-2.5-3.5-2.9-1.8-.3-2.3-.7-2.3-1.3 0-.7.6-1.1 1.7-1.1 1.2 0 1.9.4 2 1h1.6Z"
          fill="#ffffff"
        />
      </svg>
    );
  }
  if (theme === 'feishu') {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#00b42a" />
        <rect x="6" y="6.5" width="12" height="11" rx="1.5" stroke="#ffffff" strokeWidth="1.5" />
        <path d="M6 10.2h12M6 13.8h12M10.5 6.5v11" stroke="#ffffff" strokeWidth="1.35" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
      <rect x="2" y="2" width="16" height="16" rx="2" fill="#107c41" stroke="#ffffff" strokeWidth="1.2" />
      <path d="M6.2 6.2L13.8 13.8M13.8 6.2L6.2 13.8" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
};

export const TitleBar: React.FC<TitleBarProps> = ({
  theme,
  windowTitle,
  autoDecoyOnBlur,
  onToggleAutoDecoy,
  onOpenOptions,
  onExportCsv,
  onResetRound,
  onBossKey,
}) => {
  const meta = THEME_META[theme];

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

  const shortDocName = windowTitle.replace(/\s*-\s*(Excel|WPS 表格|飞书云文档)$/i, '') || meta.docTabLabel;

  return (
    <header
      className="excel-titlebar"
      onMouseDown={handleDragMouseDown}
      onDoubleClick={handleDoubleClick}
    >
      <div className="titlebar-left">
        <span className="excel-brand-icon" aria-hidden="true">
          <BrandIcon theme={theme} />
        </span>

        {theme === 'feishu' ? (
          <>
            <span className="titlebar-filename" title={windowTitle}>
              {shortDocName}
            </span>
            <button
              type="button"
              className="autosave-toggle"
              onClick={onToggleAutoDecoy}
              title={
                autoDecoyOnBlur
                  ? '云端同步已开启（窗口失焦自动切回预算表）'
                  : '云端同步已关闭（窗口失焦不自动切换）'
              }
            >
              <span className="feishu-cloud-pill">
                <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
                  <path
                    d="M3.2 7.2L5.8 9.8L11 4.4"
                    stroke={autoDecoyOnBlur ? '#00b42a' : '#8f959e'}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{autoDecoyOnBlur ? meta.syncLabel : '本地草稿'}</span>
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="autosave-toggle"
              onClick={onToggleAutoDecoy}
              title={
                autoDecoyOnBlur
                  ? `${meta.syncLabel}已开启（窗口失焦时自动切回预算表）`
                  : `${meta.syncLabel}已关闭（窗口失焦不自动切换）`
              }
            >
              <span>{meta.syncLabel}</span>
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

            {theme === 'wps' && (
              <div className="wps-doc-tab" title={windowTitle}>
                <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                  <rect x="1.5" y="1.5" width="11" height="11" rx="2" fill="#1c9c56" />
                  <path d="M4.5 5h5M4.5 7.2h5M4.5 9.4h3.5" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                <span className="wps-doc-tab-text">{shortDocName}</span>
                <span className="wps-doc-tab-close" aria-hidden="true">×</span>
              </div>
            )}
          </>
        )}
      </div>

      <div className="titlebar-center">
        {theme === 'excel' && (
          <span className="titlebar-filename" title={windowTitle}>
            {windowTitle}
          </span>
        )}

        <button
          type="button"
          className="titlebar-search"
          onClick={onOpenOptions}
          title={`打开${meta.modalTitle}与参数设置`}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.3" />
            <path d="M10.4 10.4L13.6 13.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span className="titlebar-search-text">{meta.searchPlaceholder}</span>
        </button>
      </div>

      <div className="titlebar-right">
        {theme === 'feishu' && (
          <button
            type="button"
            className="feishu-share-btn"
            onClick={onBossKey}
            title="分享 / 快速切换至预算报表 (Esc)"
          >
            <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
              <circle cx="5.2" cy="4.6" r="2.1" stroke="currentColor" strokeWidth="1.3" />
              <path d="M1.8 11.4c.4-1.8 1.8-2.8 3.4-2.8s3 1 3.4 2.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              <path d="M10.8 5.2v4M8.8 7.2h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <span>分享</span>
          </button>
        )}

        <button
          type="button"
          className="titlebar-user-badge"
          onClick={onOpenOptions}
          title="工作簿配置与主题切换"
        >
          <span className="user-avatar">{meta.userAvatar}</span>
          <span>{meta.userLabel}</span>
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
