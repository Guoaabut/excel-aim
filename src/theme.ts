import type { ThemeId } from './types';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  defaultWindowTitle: string;
  docTabLabel: string;
  modalTitle: string;
  searchPlaceholder: string;
  syncLabel: string;
  userAvatar: string;
  userLabel: string;
  /** Primary accent colors used by Canvas 2D & inline components */
  primary: string;
  primaryDark: string;
  primaryTint: string;
  primarySoft: string;
  headerRowBg: string;
  headerRowText: string;
  activeHeaderBg: string;
  /** Scatter chart series markers */
  seriesA: string;
  seriesAStroke: string;
  seriesB: string;
  seriesBStroke: string;
  /** Stealth crosshair & focus frame */
  stealthGuideRgba: string;
  stealthPipRgba: string;
  /** GridSheet conditional highlight targets */
  cellFillA: string;
  cellFillAHover: string;
  cellBorderA: string;
  cellTextA: string;
  cellFillB: string;
  cellFillBHover: string;
  cellBorderB: string;
  cellTextB: string;
  /** Pivot chart secondary accent */
  chartSecondary: string;
}

export const THEME_LIST: ThemeId[] = ['excel', 'wps', 'feishu'];

export const THEME_META: Record<ThemeId, ThemeMeta> = {
  excel: {
    id: 'excel',
    name: 'Microsoft Excel',
    shortName: 'Excel',
    description: '经典 Office 365 深绿标题栏与浅灰 Ribbon 工作簿风格',
    defaultWindowTitle: '2026_Q4_部门预算核算.xlsx - Excel',
    docTabLabel: '2026_Q4_部门预算核算.xlsx',
    modalTitle: 'Excel 选项',
    searchPlaceholder: '搜索 (Alt+Q)',
    syncLabel: '自动保存',
    userAvatar: '财',
    userLabel: '财务分析',
    primary: '#217346',
    primaryDark: '#107c41',
    primaryTint: '#e6f2ec',
    primarySoft: '#d3e9dc',
    headerRowBg: '#eef5f0',
    headerRowText: '#1b4d30',
    activeHeaderBg: '#e1dfdd',
    seriesA: '#4472c4',
    seriesAStroke: '#2f5597',
    seriesB: '#217346',
    seriesBStroke: '#145531',
    stealthGuideRgba: 'rgba(33, 115, 70, 0.30)',
    stealthPipRgba: 'rgba(33, 115, 70, 0.58)',
    cellFillA: '#d9eaf7',
    cellFillAHover: '#c6e1f7',
    cellBorderA: '#5b9bd5',
    cellTextA: '#1f4e79',
    cellFillB: '#fce4d6',
    cellFillBHover: '#f9d5be',
    cellBorderB: '#ed7d31',
    cellTextB: '#9c4308',
    chartSecondary: '#2b579a',
  },
  wps: {
    id: 'wps',
    name: 'WPS 表格',
    shortName: 'WPS',
    description: 'WPS Office 翠绿多标签顶栏与扁平清爽办公工具栏风格',
    defaultWindowTitle: '2026_Q4_部门预算核算.et - WPS 表格',
    docTabLabel: '2026_Q4_部门预算核算.et',
    modalTitle: 'WPS 表格设置',
    searchPlaceholder: '搜索功能、公式或云文档',
    syncLabel: '云同步',
    userAvatar: 'W',
    userLabel: 'WPS 办公',
    primary: '#1c9c56',
    primaryDark: '#148246',
    primaryTint: '#e8f7ef',
    primarySoft: '#ccefd9',
    headerRowBg: '#ecf8f1',
    headerRowText: '#136b3a',
    activeHeaderBg: '#dff3e8',
    seriesA: '#1c9c56',
    seriesAStroke: '#12733d',
    seriesB: '#3a86ff',
    seriesBStroke: '#2260c4',
    stealthGuideRgba: 'rgba(28, 156, 86, 0.32)',
    stealthPipRgba: 'rgba(28, 156, 86, 0.62)',
    cellFillA: '#e3f6eb',
    cellFillAHover: '#cdefdc',
    cellBorderA: '#36b36e',
    cellTextA: '#126336',
    cellFillB: '#fff1db',
    cellFillBHover: '#ffe4bd',
    cellBorderB: '#f59e0b',
    cellTextB: '#92400e',
    chartSecondary: '#3a86ff',
  },
  feishu: {
    id: 'feishu',
    name: '飞书表格',
    shortName: '飞书',
    description: '飞书云文档极简纯白顶栏与飞书蓝 (#3370ff) 现代协作表格风格',
    defaultWindowTitle: '2026 Q4 部门预算核算表 - 飞书云文档',
    docTabLabel: '2026 Q4 部门预算核算表',
    modalTitle: '飞书表格设置',
    searchPlaceholder: '搜索表格内容或快捷指令',
    syncLabel: '已保存到云端',
    userAvatar: '飞',
    userLabel: '协作空间',
    primary: '#3370ff',
    primaryDark: '#245bdb',
    primaryTint: '#eef4ff',
    primarySoft: '#d6e4ff',
    headerRowBg: '#f2f5fc',
    headerRowText: '#1f2329',
    activeHeaderBg: '#e8f0ff',
    seriesA: '#3370ff',
    seriesAStroke: '#1f54d4',
    seriesB: '#00b42a',
    seriesBStroke: '#008a20',
    stealthGuideRgba: 'rgba(51, 112, 255, 0.32)',
    stealthPipRgba: 'rgba(51, 112, 255, 0.62)',
    cellFillA: '#e8f0ff',
    cellFillAHover: '#d6e4ff',
    cellBorderA: '#3370ff',
    cellTextA: '#1c44b5',
    cellFillB: '#e8ffea',
    cellFillBHover: '#d1fadf',
    cellBorderB: '#00b42a',
    cellTextB: '#007a1c',
    chartSecondary: '#00b42a',
  },
};

export function isDefaultThemeWindowTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return true;
  return THEME_LIST.some((id) => THEME_META[id].defaultWindowTitle === trimmed);
}

export function getThemeFaviconDataUrl(theme: ThemeId): string {
  if (theme === 'wps') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#1c9c56"/><path d="M21.5 11.2c0-2-1.8-3.4-5.5-3.4-3.4 0-5.4 1.5-5.4 3.7 0 2.3 1.7 3.4 5.1 4.1 2.7.6 3.5 1.1 3.5 2.2 0 1.2-1.2 2-3.3 2-2.2 0-3.5-.8-3.9-2.2h-2.9c.4 2.8 2.7 4.6 6.7 4.6 4.1 0 6.4-1.8 6.4-4.5 0-2.4-1.5-3.7-5.2-4.4-2.6-.5-3.4-1-3.4-2 0-1 .9-1.7 2.5-1.7 1.8 0 2.8.7 3 1.6h2.4z" fill="#fff"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  if (theme === 'feishu') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#00b42a"/><rect x="7" y="8" width="18" height="16" rx="2" fill="none" stroke="#fff" stroke-width="2"/><path d="M7 13.5h18M7 18.5h18M13.5 8v16" stroke="#fff" stroke-width="1.8"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="#107c41"/><path d="M10 10L22 22M22 10L10 22" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
