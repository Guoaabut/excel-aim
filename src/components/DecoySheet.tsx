import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DecoyTableData } from '../types';

export interface DecoySheetProps {
  data: DecoyTableData;
  onChangeData: (next: DecoyTableData) => void;
  onImportCsv: () => void;
  onResetDefault: () => void;
  onSelectCellInfo: (cellRef: string, formulaText: string) => void;
}

function colIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function parseNumericCell(val: string): number | null {
  const cleaned = val.replace(/[,¥￥\s]/g, '');
  if (!cleaned || cleaned.endsWith('%')) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatNumberDisplay(val: string): string {
  const num = parseNumericCell(val);
  if (num === null) return val;
  return num.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const DecoySheet: React.FC<DecoySheetProps> = ({
  data,
  onChangeData,
  onImportCsv,
  onResetDefault,
  onSelectCellInfo,
}) => {
  const [selected, setSelected] = useState<{ row: number; col: number }>({
    row: 0,
    col: 4,
  });
  const [editing, setEditing] = useState<{ row: number; col: number } | null>(
    null
  );
  const [editValue, setEditValue] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);

  const colCount = data.headers.length;
  const rowCount = data.rows.length;

  // Detect if table matches standard 10-column corporate budget schema
  const isBudgetSchema = useMemo(() => {
    return (
      data.headers.length >= 9 &&
      data.headers[4]?.includes('预算') &&
      data.headers[5]?.includes('执行')
    );
  }, [data.headers]);

  // Identify numeric columns for automatic totals row calculation
  const numericCols = useMemo(() => {
    const set = new Set<number>();
    for (let c = 0; c < colCount; c++) {
      let valid = 0;
      let nonEmpty = 0;
      for (let r = 0; r < rowCount; r++) {
        const cell = data.rows[r]?.[c] ?? '';
        if (cell.trim() === '') continue;
        nonEmpty++;
        if (parseNumericCell(cell) !== null) valid++;
      }
      if (nonEmpty > 0 && valid >= Math.ceil(nonEmpty * 0.6)) {
        set.add(c);
      }
    }
    return set;
  }, [data.rows, colCount, rowCount]);

  // Compute totals row dynamically
  const totalsRow = useMemo(() => {
    const totals: string[] = Array.from({ length: colCount }, () => '');
    if (colCount > 0) totals[0] = '合计';
    if (colCount > 1) totals[1] = `共 ${rowCount} 项`;

    const colSums = new Map<number, number>();
    numericCols.forEach((c) => {
      let sum = 0;
      for (let r = 0; r < rowCount; r++) {
        const num = parseNumericCell(data.rows[r]?.[c] ?? '');
        if (num !== null) sum += num;
      }
      colSums.set(c, sum);
      totals[c] = sum.toFixed(2);
    });

    if (isBudgetSchema) {
      const totalBudget = colSums.get(4) ?? 0;
      const totalSpent = colSums.get(5) ?? 0;
      if (totalBudget > 0 && colCount > 7) {
        totals[7] = `${((totalSpent / totalBudget) * 100).toFixed(1)}%`;
      }
      if (colCount > 8) {
        totals[8] = totalSpent > totalBudget ? '需复核' : '受控';
      }
    }
    return totals;
  }, [data.rows, colCount, rowCount, numericCols, isBudgetSchema]);

  // Clamp selected cell if CSV dimensions shrink
  useEffect(() => {
    setSelected((prev) => ({
      row: Math.min(prev.row, Math.max(0, rowCount)),
      col: Math.min(prev.col, Math.max(0, colCount - 1)),
    }));
  }, [rowCount, colCount]);

  // Update FormulaBar whenever selection or cell data changes
  useEffect(() => {
    const colLetter = colIndexToLetter(selected.col);
    // Row 1 is headers, data rows start at Excel Row 2, totals row is Row (rowCount + 2)
    const excelRowNum = selected.row + 2;
    const cellRef = `${colLetter}${excelRowNum}`;

    if (selected.row === rowCount) {
      // Totals row
      if (numericCols.has(selected.col)) {
        onSelectCellInfo(
          cellRef,
          `=SUM(${colLetter}2:${colLetter}${rowCount + 1})`
        );
      } else if (isBudgetSchema && selected.col === 7) {
        onSelectCellInfo(
          cellRef,
          `=IF(E${excelRowNum}>0,F${excelRowNum}/E${excelRowNum},0)`
        );
      } else {
        onSelectCellInfo(cellRef, totalsRow[selected.col] ?? '');
      }
      return;
    }

    const rawVal = data.rows[selected.row]?.[selected.col] ?? '';
    if (isBudgetSchema && selected.col === 6) {
      onSelectCellInfo(cellRef, `=E${excelRowNum}-F${excelRowNum}`);
    } else if (isBudgetSchema && selected.col === 7) {
      onSelectCellInfo(
        cellRef,
        `=ROUND(F${excelRowNum}/E${excelRowNum}*100,1)&"%"`
      );
    } else {
      onSelectCellInfo(cellRef, rawVal);
    }
  }, [
    selected,
    data.rows,
    rowCount,
    numericCols,
    isBudgetSchema,
    totalsRow,
    onSelectCellInfo,
  ]);

  useEffect(() => {
    if (editing && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editing]);

  const startEdit = (row: number, col: number, initialChar?: string) => {
    if (row >= rowCount) return; // Totals row is formula-calculated
    const current = data.rows[row]?.[col] ?? '';
    setEditing({ row, col });
    setEditValue(initialChar !== undefined ? initialChar : current);
  };

  const commitEdit = (moveDeltaRow = 0, moveDeltaCol = 0) => {
    if (!editing) return;
    const { row, col } = editing;
    const nextRows = data.rows.map((r) => [...r]);
    if (nextRows[row]) {
      nextRows[row][col] = editValue.trim();

      // Auto-recalculate budget variance, execution rate, and status for standard template
      if (isBudgetSchema && (col === 4 || col === 5)) {
        const budget = parseNumericCell(nextRows[row][4] ?? '');
        const spent = parseNumericCell(nextRows[row][5] ?? '');
        if (budget !== null && spent !== null) {
          const variance = budget - spent;
          nextRows[row][6] = variance.toFixed(2);
          const rate = budget > 0 ? (spent / budget) * 100 : 0;
          nextRows[row][7] = `${rate.toFixed(1)}%`;
          if (nextRows[row].length > 8) {
            nextRows[row][8] =
              rate > 100 ? '超支' : rate >= 94 ? '预警' : '正常';
          }
        }
      }
      onChangeData({ ...data, rows: nextRows });
    }
    setEditing(null);

    if (moveDeltaRow !== 0 || moveDeltaCol !== 0) {
      setSelected({
        row: Math.max(0, Math.min(rowCount, row + moveDeltaRow)),
        col: Math.max(0, Math.min(colCount - 1, col + moveDeltaCol)),
      });
    }
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editing) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((prev) => ({
        ...prev,
        row: Math.min(rowCount, prev.row + 1),
      }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((prev) => ({
        ...prev,
        row: Math.max(0, prev.row - 1),
      }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelected((prev) => ({
        ...prev,
        col: Math.min(colCount - 1, prev.col + 1),
      }));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelected((prev) => ({
        ...prev,
        col: Math.max(0, prev.col - 1),
      }));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setSelected((prev) => ({
        ...prev,
        col: Math.max(
          0,
          Math.min(colCount - 1, prev.col + (e.shiftKey ? -1 : 1))
        ),
      }));
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      startEdit(selected.row, selected.col);
    } else if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      selected.row < rowCount
    ) {
      e.preventDefault();
      startEdit(selected.row, selected.col, e.key);
    }
  };

  const renderCellContent = (val: string, colIdx: number, isTotals = false) => {
    if (isBudgetSchema && colIdx === 8 && !isTotals) {
      const badgeClass =
        val === '超支' ? 'over' : val === '预警' ? 'warn' : 'ok';
      return <span className={`status-badge ${badgeClass}`}>{val}</span>;
    }
    if (numericCols.has(colIdx)) {
      return formatNumberDisplay(val);
    }
    return val;
  };

  const getCellClass = (
    val: string,
    rowIdx: number,
    colIdx: number,
    isTotals = false
  ) => {
    const classes: string[] = [];
    if (numericCols.has(colIdx)) classes.push('num-cell');
    if (isBudgetSchema && (colIdx === 0 || colIdx === 7 || colIdx === 8 || colIdx === 9)) {
      classes.push('center-cell');
    }
    if (isBudgetSchema && colIdx === 6 && !isTotals) {
      const n = parseNumericCell(val);
      if (n !== null && n < 0) classes.push('variance-neg');
      else if (n !== null && n > 0) classes.push('variance-pos');
    }
    if (selected.row === rowIdx && selected.col === colIdx) {
      classes.push('selected-cell');
    }
    return classes.join(' ');
  };

  return (
    <div
      className="decoy-sheet"
      tabIndex={0}
      onKeyDown={handleContainerKeyDown}
    >
      <div className="decoy-banner-bar">
        <div className="decoy-sheet-title">
          <span>{data.title}</span>
          <span className="ribbon-meta-badge">自动重算: 已启用</span>
        </div>
        <div className="decoy-sheet-actions">
          <button
            type="button"
            className="excel-mini-btn accent"
            onClick={onImportCsv}
          >
            导入本地 CSV
          </button>
          <button
            type="button"
            className="excel-mini-btn"
            onClick={onResetDefault}
          >
            恢复默认财务模板
          </button>
        </div>
      </div>

      <div className="decoy-grid-scroll">
        <table className="excel-table">
          <thead>
            <tr className="col-letter-row">
              <th className="corner-header" aria-label="全选" />
              {data.headers.map((_, cIdx) => (
                <th
                  key={cIdx}
                  className={selected.col === cIdx ? 'selected-col' : ''}
                  style={{
                    width:
                      isBudgetSchema && cIdx === 0
                        ? 86
                        : isBudgetSchema && (cIdx === 1 || cIdx === 2)
                        ? 135
                        : isBudgetSchema && (cIdx === 7 || cIdx === 8 || cIdx === 9)
                        ? 84
                        : undefined,
                  }}
                >
                  {colIndexToLetter(cIdx)}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {/* Row 1: Column Headers */}
            <tr className="table-header-row">
              <td className="row-num-cell">1</td>
              {data.headers.map((header, cIdx) => (
                <td key={cIdx} title={header}>
                  {header}
                </td>
              ))}
            </tr>

            {/* Data Rows */}
            {data.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                <td
                  className={`row-num-cell ${
                    selected.row === rIdx ? 'selected-row' : ''
                  }`}
                >
                  {rIdx + 2}
                </td>
                {data.headers.map((_, cIdx) => {
                  const val = row[cIdx] ?? '';
                  const isEditingThis =
                    editing?.row === rIdx && editing?.col === cIdx;

                  return (
                    <td
                      key={cIdx}
                      className={getCellClass(val, rIdx, cIdx)}
                      onClick={() => {
                        if (editing && (editing.row !== rIdx || editing.col !== cIdx)) {
                          commitEdit();
                        }
                        setSelected({ row: rIdx, col: cIdx });
                      }}
                      onDoubleClick={() => startEdit(rIdx, cIdx)}
                      title={val}
                    >
                      {isEditingThis ? (
                        <input
                          ref={editInputRef}
                          type="text"
                          className="cell-edit-input"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => commitEdit()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitEdit(1, 0);
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              commitEdit(0, e.shiftKey ? -1 : 1);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditing(null);
                            }
                          }}
                        />
                      ) : (
                        renderCellContent(val, cIdx)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Automatic Totals Row */}
            <tr className="totals-row">
              <td
                className={`row-num-cell ${
                  selected.row === rowCount ? 'selected-row' : ''
                }`}
              >
                {rowCount + 2}
              </td>
              {totalsRow.map((val, cIdx) => (
                <td
                  key={cIdx}
                  className={getCellClass(val, rowCount, cIdx, true)}
                  onClick={() => {
                    if (editing) commitEdit();
                    setSelected({ row: rowCount, col: cIdx });
                  }}
                >
                  {renderCellContent(val, cIdx, true)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
