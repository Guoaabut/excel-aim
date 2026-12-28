import React from 'react';
import { SheetId } from '../types';

export interface SheetTabsProps {
  activeSheet: SheetId;
  onSelectSheet: (sheet: SheetId) => void;
  onOpenOptions: () => void;
}

const SHEETS: { id: SheetId; label: string }[] = [
  { id: 'scatter', label: '散点分布图' },
  { id: 'grid', label: '异常单元格核对' },
  { id: 'decoy', label: 'Q4预算汇总' },
  { id: 'pivot', label: '数据透视分析' },
];

export const SheetTabs: React.FC<SheetTabsProps> = ({
  activeSheet,
  onSelectSheet,
  onOpenOptions,
}) => {
  const currentIdx = SHEETS.findIndex((s) => s.id === activeSheet);

  const stepSheet = (delta: number) => {
    const nextIdx = (currentIdx + delta + SHEETS.length) % SHEETS.length;
    onSelectSheet(SHEETS[nextIdx].id);
  };

  return (
    <div className="excel-sheetbar" aria-label="工作表标签">
      <div className="sheetbar-left">
        <div className="sheet-nav-arrows">
          <button
            type="button"
            className="sheet-nav-btn"
            onClick={() => stepSheet(-1)}
            title="上一个工作表"
            aria-label="上一个工作表"
          >
            ◀
          </button>
          <button
            type="button"
            className="sheet-nav-btn"
            onClick={() => stepSheet(1)}
            title="下一个工作表"
            aria-label="下一个工作表"
          >
            ▶
          </button>
        </div>

        <div className="sheet-tabs-list" role="tablist">
          {SHEETS.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              role="tab"
              aria-selected={activeSheet === sheet.id}
              className={`sheet-tab ${activeSheet === sheet.id ? 'active' : ''}`}
              onClick={() => onSelectSheet(sheet.id)}
            >
              {sheet.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="sheet-add-btn"
          onClick={onOpenOptions}
          title="工作簿选项"
          aria-label="工作簿选项"
        >
          +
        </button>
      </div>

      <div className="sheetbar-scrollbar-fake" aria-hidden="true">
        <div className="fake-scroll-track">
          <div className="fake-scroll-thumb" />
        </div>
      </div>
    </div>
  );
};
