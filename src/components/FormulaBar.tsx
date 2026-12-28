import React from 'react';

export interface FormulaBarProps {
  selectedCellRef: string;
  formulaText: string;
}

export const FormulaBar: React.FC<FormulaBarProps> = ({
  selectedCellRef,
  formulaText,
}) => {
  return (
    <div className="excel-formulabar" aria-label="编辑栏">
      <div className="formula-namebox" title="名称框">
        <span className="formula-namebox-ref">{selectedCellRef || 'A1'}</span>
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
          <path d="M1.5 2.8L4 5.3L6.5 2.8" stroke="#605e5c" strokeWidth="1.1" />
        </svg>
      </div>

      <div className="formula-splitter" aria-hidden="true">
        ⋮
      </div>

      <div className="formula-icons" aria-hidden="true">
        <span className="formula-icon-btn">×</span>
        <span className="formula-icon-btn">✓</span>
        <span className="formula-fx">fx</span>
      </div>

      <div className="formula-input-wrap">
        <input
          type="text"
          className="formula-input"
          value={formulaText}
          readOnly
          aria-label="公式编辑栏"
          tabIndex={-1}
        />
      </div>
    </div>
  );
};
