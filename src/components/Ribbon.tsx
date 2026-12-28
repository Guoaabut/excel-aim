import React, { useEffect, useRef, useState } from 'react';
import { THEME_LIST, THEME_META } from '../theme';
import {
  AimInputMode,
  AppSettings,
  CrosshairStyle,
  RoundMode,
  SheetId,
  TargetSizePreset,
  ThemeId,
} from '../types';

type RibbonTabId =
  | 'home'
  | 'insert'
  | 'layout'
  | 'formulas'
  | 'data'
  | 'review'
  | 'view';

export interface RibbonProps {
  settings: AppSettings;
  activeSheet: SheetId;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateCrosshairStyle: (style: CrosshairStyle) => void;
  onChangeTheme: (theme: ThemeId) => void;
  onResetRound: () => void;
  onBossKey: () => void;
  onOpenOptions: () => void;
  onImportCsv: () => void;
  onExportCsv: () => void;
  onSwitchSheet: (sheet: SheetId) => void;
}

const RIBBON_TABS: { id: RibbonTabId; label: string }[] = [
  { id: 'home', label: '开始' },
  { id: 'insert', label: '插入' },
  { id: 'layout', label: '页面布局' },
  { id: 'formulas', label: '公式' },
  { id: 'data', label: '数据' },
  { id: 'review', label: '审阅' },
  { id: 'view', label: '视图' },
];

export const Ribbon: React.FC<RibbonProps> = ({
  settings,
  activeSheet,
  onUpdateSettings,
  onUpdateCrosshairStyle,
  onChangeTheme,
  onResetRound,
  onBossKey,
  onOpenOptions,
  onImportCsv,
  onExportCsv,
  onSwitchSheet,
}) => {
  const themeMeta = THEME_META[settings.theme];
  const accentColor = themeMeta.primary;
  const [activeTab, setActiveTab] = useState<RibbonTabId>('home');
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        fileMenuRef.current &&
        !fileMenuRef.current.contains(e.target as Node)
      ) {
        setFileMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [fileMenuOpen]);

  const setInputMode = (inputMode: AimInputMode) =>
    onUpdateSettings({ inputMode });

  const setTargetSize = (targetSize: TargetSizePreset) =>
    onUpdateSettings({ targetSize });

  const setRoundMode = (roundMode: RoundMode) =>
    onUpdateSettings({ roundMode });

  const renderPrimaryControls = () => (
    <>
      {/* 剪贴板 / 快速操作 */}
      <div className="ribbon-group">
        <div className="ribbon-group-body">
          <button
            type="button"
            className="ribbon-big-btn"
            onClick={onResetRound}
            title="重新开始当前校验轮次 (快捷键 R)"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <path
                d="M15.8 10a5.8 5.8 0 1 1-1.6-4"
                stroke={accentColor}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M14.5 2.8v3.6h-3.6"
                stroke={accentColor}
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>刷新数据 (R)</span>
          </button>

          <button
            type="button"
            className="ribbon-big-btn"
            onClick={onBossKey}
            title="立即切换至 Q4 预算汇总表 (快捷键 Esc)"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <rect x="3" y="3.5" width="14" height="13" rx="1.5" stroke="#2b579a" strokeWidth="1.5" />
              <path d="M3 8h14M8 8v8.5" stroke="#2b579a" strokeWidth="1.3" />
            </svg>
            <span>切换报表 (Esc)</span>
          </button>
        </div>
        <div className="ribbon-group-label">数据操作</div>
      </div>

      {/* 字体 / 字号 (目标大小) */}
      <div className="ribbon-group">
        <div className="ribbon-group-body">
          <div className="ribbon-col-stack">
            <div className="ribbon-row">
              <select
                className="ribbon-select"
                value={settings.targetSize}
                onChange={(e) =>
                  setTargetSize(e.target.value as TargetSizePreset)
                }
                title="调整数据点 / 单元格显示字号（目标尺寸）"
                aria-label="字号"
              >
                <option value="tiny">等线 · 9pt 极小</option>
                <option value="standard">等线 · 11pt 标准</option>
                <option value="large">等线 · 14pt 偏大</option>
              </select>
              <button
                type="button"
                className="ribbon-meta-badge"
                onClick={onOpenOptions}
                title={
                  settings.sensitivity.game === 'native'
                    ? '当前为原生系统灵敏度（点击调整）'
                    : '当前等效灵敏度 cm/360°（点击调整）'
                }
                style={{ cursor: 'pointer' }}
              >
                {settings.sensitivity.game === 'native'
                  ? `原生 ${(settings.sensitivity.nativeScale ?? 1).toFixed(1)}x`
                  : `${settings.sensitivity.cmPer360.toFixed(1)}cm`}
              </button>
            </div>
            <div className="ribbon-row">
              <div className="ribbon-seg" role="group" aria-label="目标字号">
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.targetSize === 'tiny' ? 'active' : ''
                  }`}
                  onClick={() => setTargetSize('tiny')}
                >
                  9pt 极小
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.targetSize === 'standard' ? 'active' : ''
                  }`}
                  onClick={() => setTargetSize('standard')}
                >
                  11pt 标准
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.targetSize === 'large' ? 'active' : ''
                  }`}
                  onClick={() => setTargetSize('large')}
                >
                  14pt 偏大
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="ribbon-group-label">字号</div>
      </div>

      {/* 对齐方式 (输入模式) */}
      <div className="ribbon-group">
        <div className="ribbon-group-body">
          <div className="ribbon-col-stack">
            <div className="ribbon-row">
              <div className="ribbon-seg" role="group" aria-label="输入模式">
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.inputMode === 'fps' ? 'active' : ''
                  }`}
                  onClick={() => setInputMode('fps')}
                  title="3D视角锁鼠模式 (Pointer Lock + Raw Input)"
                >
                  FPS锁鼠
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.inputMode === 'direct2d' ? 'active' : ''
                  }`}
                  onClick={() => setInputMode('direct2d')}
                  title="普通 2D 鼠标直点模式"
                >
                  2D直点
                </button>
              </div>
            </div>
            <div className="ribbon-row">
              <div className="ribbon-seg" role="group" aria-label="校验周期">
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.roundMode === 'timed60' ? 'active' : ''
                  }`}
                  onClick={() => setRoundMode('timed60')}
                >
                  60秒校验
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.roundMode === 'endless' ? 'active' : ''
                  }`}
                  onClick={() => setRoundMode('endless')}
                >
                  无限热身
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="ribbon-group-label">视图对齐 · 周期</div>
      </div>

      {/* 样式 (辅助线 + 提示音) */}
      <div className="ribbon-group">
        <div className="ribbon-group-body">
          <div className="ribbon-col-stack">
            <div className="ribbon-row">
              <div className="ribbon-seg" role="group" aria-label="辅助线样式">
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.crosshair.style === 'stealth' ? 'active' : ''
                  }`}
                  onClick={() => onUpdateCrosshairStyle('stealth')}
                >
                  隐蔽细线
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.crosshair.style === 'fps' ? 'active' : ''
                  }`}
                  onClick={() => onUpdateCrosshairStyle('fps')}
                >
                  FPS准星
                </button>
              </div>
            </div>
            <div className="ribbon-row">
              <div className="ribbon-seg" role="group" aria-label="提示音">
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    !settings.soundEnabled ? 'active' : ''
                  }`}
                  onClick={() => onUpdateSettings({ soundEnabled: false })}
                >
                  静音
                </button>
                <button
                  type="button"
                  className={`ribbon-seg-btn ${
                    settings.soundEnabled ? 'active' : ''
                  }`}
                  onClick={() => onUpdateSettings({ soundEnabled: true })}
                >
                  轻声
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="ribbon-group-label">辅助线 · 提示音</div>
      </div>

      {/* 导入/设置 */}
      <div className="ribbon-group">
        <div className="ribbon-group-body">
          {activeSheet === 'decoy' && (
            <button
              type="button"
              className="ribbon-big-btn"
              onClick={onImportCsv}
              title="从本地导入 CSV 财务表格覆盖当前伪装报表"
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                <path
                  d="M4 13.5v2a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-2M10 3.5v8.5M6.8 8.8L10 12l3.2-3.2"
                  stroke={accentColor}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>导入CSV</span>
            </button>
          )}

          <button
            type="button"
            className="ribbon-big-btn"
            onClick={onOpenOptions}
            title="打开 Excel 选项（灵敏度换算 / 准星 / 防穿帮）"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <circle cx="10" cy="10" r="3" stroke="#484644" strokeWidth="1.5" />
              <path
                d="M10 3v2M10 15v2M3 10h2M15 10h2M5 5l1.5 1.5M13.5 13.5L15 15M15 5l-1.5 1.5M6.5 13.5L5 15"
                stroke="#484644"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span>格式选项</span>
          </button>
        </div>
        <div className="ribbon-group-label">工作簿设置</div>
      </div>
    </>
  );

  const renderTabContent = () => {
    if (activeTab === 'home' || activeTab === 'data') {
      return (
        <>
          {renderPrimaryControls()}
          {activeTab === 'data' && (
            <div className="ribbon-group">
              <div className="ribbon-group-body">
                <button
                  type="button"
                  className="ribbon-big-btn"
                  onClick={onImportCsv}
                >
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                    <rect x="3" y="4" width="14" height="12" rx="1.5" stroke={accentColor} strokeWidth="1.5" />
                    <path d="M7 9.5h6M10 6.5v6" stroke={accentColor} strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span>导入CSV</span>
                </button>
                <button
                  type="button"
                  className="ribbon-big-btn"
                  onClick={onExportCsv}
                >
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                    <path
                      d="M4 13.5v2a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-2M10 12V3.5M6.8 6.7L10 3.5l3.2 3.2"
                      stroke="#2b579a"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>导出透视</span>
                </button>
              </div>
              <div className="ribbon-group-label">外部数据</div>
            </div>
          )}
        </>
      );
    }

    if (activeTab === 'insert') {
      return (
        <>
          <div className="ribbon-group">
            <div className="ribbon-group-body">
              <button
                type="button"
                className={`ribbon-big-btn ${
                  activeSheet === 'scatter' ? 'active' : ''
                }`}
                onClick={() => onSwitchSheet('scatter')}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                  <path d="M3 16.5h14M3.5 3.5v13" stroke="#605e5c" strokeWidth="1.4" />
                  <circle cx="7" cy="12" r="1.7" fill={accentColor} />
                  <circle cx="11" cy="7.5" r="1.7" fill={themeMeta.chartSecondary} />
                  <circle cx="14.5" cy="10.5" r="1.7" fill={accentColor} />
                </svg>
                <span>散点分布图</span>
              </button>
              <button
                type="button"
                className={`ribbon-big-btn ${
                  activeSheet === 'grid' ? 'active' : ''
                }`}
                onClick={() => onSwitchSheet('grid')}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                  <rect x="3" y="4" width="14" height="12" stroke={accentColor} strokeWidth="1.4" />
                  <path d="M3 8h14M3 12h14M8 4v12M13 4v12" stroke={accentColor} strokeWidth="1.1" />
                </svg>
                <span>单元格核对</span>
              </button>
              <button
                type="button"
                className={`ribbon-big-btn ${
                  activeSheet === 'pivot' ? 'active' : ''
                }`}
                onClick={() => onSwitchSheet('pivot')}
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                  <path d="M3 15.5l4-5 3.5 2.5 5.5-7" stroke={accentColor} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>数据透视表</span>
              </button>
            </div>
            <div className="ribbon-group-label">图表与透视</div>
          </div>
          {renderPrimaryControls()}
        </>
      );
    }

    // 页面布局 / 公式 / 审阅 / 视图: plausible Excel chrome + quick access to key controls
    return (
      <>
        <div className="ribbon-group">
          <div className="ribbon-group-body">
            <div className="ribbon-col-stack">
              <div className="ribbon-row">
                <button
                  type="button"
                  className="ribbon-sm-btn"
                  onClick={() => onSwitchSheet('decoy')}
                >
                  Q4预算汇总表
                </button>
                <button
                  type="button"
                  className="ribbon-sm-btn"
                  onClick={() => onSwitchSheet('pivot')}
                >
                  透视趋势分析
                </button>
              </div>
              <div className="ribbon-row">
                <button
                  type="button"
                  className={`ribbon-sm-btn ${
                    settings.autoDecoyOnBlur ? 'active' : ''
                  }`}
                  onClick={() =>
                    onUpdateSettings({
                      autoDecoyOnBlur: !settings.autoDecoyOnBlur,
                    })
                  }
                >
                  失焦保护: {settings.autoDecoyOnBlur ? '开启' : '关闭'}
                </button>
                <button
                  type="button"
                  className="ribbon-sm-btn"
                  onClick={onOpenOptions}
                >
                  灵敏度换算...
                </button>
              </div>
            </div>
          </div>
          <div className="ribbon-group-label">工作表视图</div>
        </div>
        {renderPrimaryControls()}
      </>
    );
  };

  return (
    <section className="excel-ribbon" aria-label="功能区">
      <div className="ribbon-tabbar">
        <div className="ribbon-tabs-list" role="tablist">
          <button
            type="button"
            className="ribbon-tab file-tab"
            onClick={() => setFileMenuOpen((prev) => !prev)}
          >
            文件
          </button>

          {RIBBON_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`ribbon-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(tab.id);
                setFileMenuOpen(false);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ribbon-right-actions">
          <div className="ribbon-theme-switch" role="group" aria-label="表格主题风格">
            {THEME_LIST.map((id) => (
              <button
                key={id}
                type="button"
                className={`ribbon-theme-btn ${
                  settings.theme === id ? 'active' : ''
                }`}
                onClick={() => onChangeTheme(id)}
                title={`切换为 ${THEME_META[id].name} 外观`}
              >
                {THEME_META[id].shortName}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="ribbon-pill-btn"
            onClick={onOpenOptions}
            title={`打开${themeMeta.modalTitle}`}
          >
            设置
          </button>
          <button
            type="button"
            className="ribbon-pill-btn primary"
            onClick={onBossKey}
            title="紧急切换到 Q4 预算汇总表 (Esc)"
          >
            预算视图
          </button>
        </div>
      </div>

      <div className="ribbon-toolbar-wrap">
        <div className="ribbon-toolbar">{renderTabContent()}</div>
      </div>

      {fileMenuOpen && (
        <div className="file-menu-popover" ref={fileMenuRef} role="menu">
          <button
            type="button"
            className="file-menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              onImportCsv();
            }}
          >
            <span>导入本地 CSV 报表...</span>
            <span className="file-menu-shortcut">CSV</span>
          </button>
          <button
            type="button"
            className="file-menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              onExportCsv();
            }}
          >
            <span>导出历史校验记录 (CSV)</span>
            <span className="file-menu-shortcut">UTF-8</span>
          </button>
          <div className="file-menu-sep" />
          <button
            type="button"
            className="file-menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              onSwitchSheet('decoy');
            }}
          >
            <span>切换至 Q4 预算汇总</span>
            <span className="file-menu-shortcut">Esc</span>
          </button>
          <button
            type="button"
            className="file-menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              onResetRound();
            }}
          >
            <span>刷新当前校验数据</span>
            <span className="file-menu-shortcut">R</span>
          </button>
          <div className="file-menu-sep" />
          <button
            type="button"
            className="file-menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              onOpenOptions();
            }}
          >
            <span>{themeMeta.modalTitle}...</span>
            <span className="file-menu-shortcut">设置</span>
          </button>
        </div>
      )}
    </section>
  );
};
