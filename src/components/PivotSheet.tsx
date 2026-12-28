import React, { useMemo, useState } from 'react';
import { THEME_META } from '../theme';
import { RunRecord, ThemeId } from '../types';

export interface PivotSheetProps {
  theme?: ThemeId;
  records: RunRecord[];
  onExportCsv: () => void;
}

type ModeFilter = 'all' | 'scatter' | 'grid';
type SortKey = 'timestamp' | 'score' | 'accuracy' | 'kpm' | 'avgTtkMs' | 'hits';

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const PivotSheet: React.FC<PivotSheetProps> = ({
  theme = 'excel',
  records,
  onExportCsv,
}) => {
  const themeMeta = THEME_META[theme];
  const [filter, setFilter] = useState<ModeFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('timestamp');
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'all') return records;
    return records.filter((r) => r.sheetMode === filter);
  }, [records, filter]);

  const summary = useMemo(() => {
    if (filtered.length === 0) {
      return {
        pb: 0,
        avgAcc: 0,
        avgKpm: 0,
        avgTtk: 0,
        totalRuns: 0,
      };
    }
    let pb = 0;
    let sumAcc = 0;
    let sumKpm = 0;
    let sumTtk = 0;
    for (const r of filtered) {
      if (r.score > pb) pb = r.score;
      sumAcc += r.accuracy;
      sumKpm += r.kpm;
      sumTtk += r.avgTtkMs;
    }
    const n = filtered.length;
    return {
      pb,
      avgAcc: sumAcc / n,
      avgKpm: sumKpm / n,
      avgTtk: sumTtk / n,
      totalRuns: n,
    };
  }, [filtered]);

  const sortedRows = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
    return copy;
  }, [filtered, sortKey, sortAsc]);

  // Chronological recent 24 runs for SVG trend chart
  const chartData = useMemo(() => {
    return [...filtered]
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-24);
  }, [filtered]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return '';
    return sortAsc ? ' ▲' : ' ▼';
  };

  // SVG Chart geometry
  const svgW = 860;
  const svgH = 190;
  const padL = 54;
  const padR = 46;
  const padT = 18;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxScore = useMemo(() => {
    const maxVal = Math.max(10000, ...chartData.map((d) => d.score));
    return Math.ceil(maxVal / 5000) * 5000;
  }, [chartData]);

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padL + plotW / 2;
    return padL + (idx / (total - 1)) * plotW;
  };

  const getScoreY = (score: number) => {
    const ratio = Math.max(0, Math.min(1, score / maxScore));
    return padT + plotH * (1 - ratio);
  };

  const getAccY = (acc: number) => {
    const ratio = Math.max(0, Math.min(1, acc / 100));
    return padT + plotH * (1 - ratio);
  };

  const scorePoints = chartData
    .map((d, i) => `${getX(i, chartData.length).toFixed(1)},${getScoreY(d.score).toFixed(1)}`)
    .join(' ');

  const accPoints = chartData
    .map((d, i) => `${getX(i, chartData.length).toFixed(1)},${getAccY(d.accuracy).toFixed(1)}`)
    .join(' ');

  return (
    <div className="pivot-sheet">
      <div className="pivot-header-bar">
        <div className="pivot-title-block">
          <h2>数据透视分析 · 校验绩效汇总报表</h2>
          <p>按工作表模块自动聚合历史校验得分、准确率、响应耗时与灵敏度基准</p>
        </div>

        <div className="pivot-controls">
          <div className="pivot-filter-pills" role="group" aria-label="模块筛选">
            <button
              type="button"
              className={`pivot-pill ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              全部
            </button>
            <button
              type="button"
              className={`pivot-pill ${filter === 'scatter' ? 'active' : ''}`}
              onClick={() => setFilter('scatter')}
            >
              散点分布图
            </button>
            <button
              type="button"
              className={`pivot-pill ${filter === 'grid' ? 'active' : ''}`}
              onClick={() => setFilter('grid')}
            >
              异常单元格核对
            </button>
          </div>

          <button
            type="button"
            className="excel-mini-btn accent"
            onClick={onExportCsv}
            disabled={records.length === 0}
          >
            导出 CSV
          </button>
        </div>
      </div>

      {/* KPI Pivot Summary Block */}
      <div className="pivot-kpi-grid">
        <div className="pivot-kpi-card">
          <div className="pivot-kpi-label">历史最高分 (PB)</div>
          <div className="pivot-kpi-value">
            {Math.round(summary.pb).toLocaleString()}
          </div>
          <div className="pivot-kpi-sub">当前筛选范围峰值</div>
        </div>

        <div className="pivot-kpi-card">
          <div className="pivot-kpi-label">平均准确率</div>
          <div className="pivot-kpi-value">{summary.avgAcc.toFixed(1)}%</div>
          <div className="pivot-kpi-sub">目标命中率均值</div>
        </div>

        <div className="pivot-kpi-card">
          <div className="pivot-kpi-label">平均速率 (KPM)</div>
          <div className="pivot-kpi-value">{summary.avgKpm.toFixed(1)}</div>
          <div className="pivot-kpi-sub">每分钟有效校验次数</div>
        </div>

        <div className="pivot-kpi-card">
          <div className="pivot-kpi-label">平均耗时 (TTK)</div>
          <div className="pivot-kpi-value">{Math.round(summary.avgTtk)} ms</div>
          <div className="pivot-kpi-sub">相邻命中平均间隔</div>
        </div>

        <div className="pivot-kpi-card">
          <div className="pivot-kpi-label">总校验次数</div>
          <div className="pivot-kpi-value">{summary.totalRuns}</div>
          <div className="pivot-kpi-sub">已完成轮次统计</div>
        </div>
      </div>

      {/* Excel-styled Dual Metric SVG Trend Chart */}
      <div className="pivot-chart-card">
        <div className="pivot-card-head">
          <span className="pivot-card-title">
            近期趋势折线图（综合得分 vs 准确率 · 最近 {chartData.length} 次）
          </span>
          <div className="pivot-chart-legend">
            <span>
              <span
                className="legend-swatch"
                style={{ background: themeMeta.primary }}
              />
              综合得分 (左轴)
            </span>
            <span>
              <span
                className="legend-swatch"
                style={{ background: themeMeta.chartSecondary }}
              />
              准确率 % (右轴)
            </span>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="pivot-empty">
            暂无已完成校验记录。前往「散点分布图」或「异常单元格核对」完成一轮 60 秒校验后，趋势图将自动生成。
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            style={{ width: '100%', height: 190, display: 'block' }}
            role="img"
            aria-label="历史得分与准确率趋势图"
          >
            {/* Horizontal gridlines + Y labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + plotH * (1 - t);
              const scoreLabel = Math.round(maxScore * t).toLocaleString();
              const accLabel = `${Math.round(t * 100)}%`;
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="#e5e5e5"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#605e5c"
                  >
                    {scoreLabel}
                  </text>
                  <text
                    x={svgW - padR + 8}
                    y={y + 3.5}
                    textAnchor="start"
                    fontSize="10"
                    fill={themeMeta.chartSecondary}
                  >
                    {accLabel}
                  </text>
                </g>
              );
            })}

            {/* Axes border */}
            <line
              x1={padL}
              y1={padT + plotH}
              x2={svgW - padR}
              y2={padT + plotH}
              stroke="#c8c6c4"
              strokeWidth="1"
            />

            {/* Accuracy Line */}
            {chartData.length > 1 && (
              <polyline
                fill="none"
                stroke={themeMeta.chartSecondary}
                strokeWidth="1.8"
                strokeDasharray="4 2"
                points={accPoints}
              />
            )}

            {/* Score Line */}
            {chartData.length > 1 && (
              <polyline
                fill="none"
                stroke={themeMeta.primary}
                strokeWidth="2.2"
                points={scorePoints}
              />
            )}

            {/* Data Points + X-axis labels */}
            {chartData.map((d, i) => {
              const x = getX(i, chartData.length);
              const sy = getScoreY(d.score);
              const ay = getAccY(d.accuracy);
              const showXLabel =
                chartData.length <= 12 ||
                i === 0 ||
                i === chartData.length - 1 ||
                i % 3 === 0;
              return (
                <g key={d.id}>
                  <circle cx={x} cy={ay} r="3" fill={themeMeta.chartSecondary} stroke="#ffffff" strokeWidth="1">
                    <title>{`#${i + 1} 准确率: ${d.accuracy.toFixed(1)}%`}</title>
                  </circle>
                  <circle cx={x} cy={sy} r="3.6" fill={themeMeta.primary} stroke="#ffffff" strokeWidth="1.2">
                    <title>{`#${i + 1} 得分: ${Math.round(d.score).toLocaleString()} | KPM: ${d.kpm.toFixed(1)}`}</title>
                  </circle>
                  {showXLabel && (
                    <text
                      x={x}
                      y={svgH - 7}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#605e5c"
                    >
                      #{i + 1}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Sortable Excel History Table */}
      <div className="pivot-table-card">
        <div className="pivot-table-scroll">
          <table className="pivot-table">
            <thead>
              <tr>
                <th onClick={() => handleSort('timestamp')}>
                  记录时间{sortIndicator('timestamp')}
                </th>
                <th>校验模块</th>
                <th>输入模式</th>
                <th>字号</th>
                <th onClick={() => handleSort('score')}>
                  综合得分{sortIndicator('score')}
                </th>
                <th onClick={() => handleSort('hits')}>
                  命中 / 失误{sortIndicator('hits')}
                </th>
                <th onClick={() => handleSort('accuracy')}>
                  准确率{sortIndicator('accuracy')}
                </th>
                <th onClick={() => handleSort('kpm')}>
                  KPM{sortIndicator('kpm')}
                </th>
                <th onClick={() => handleSort('avgTtkMs')}>
                  平均 TTK{sortIndicator('avgTtkMs')}
                </th>
                <th>cm/360°</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="pivot-empty">
                    当前筛选条件下没有记录
                  </td>
                </tr>
              ) : (
                sortedRows.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDateTime(r.timestamp)}</td>
                    <td>
                      {r.sheetMode === 'scatter' ? '散点分布图' : '异常单元格核对'}
                    </td>
                    <td>{r.inputMode === 'fps' ? 'FPS锁鼠' : '2D直点'}</td>
                    <td>
                      {r.targetSize === 'tiny'
                        ? '9pt 极小'
                        : r.targetSize === 'large'
                        ? '14pt 偏大'
                        : '11pt 标准'}
                    </td>
                    <td style={{ fontWeight: 600, color: themeMeta.primaryDark }}>
                      {Math.round(r.score).toLocaleString()}
                    </td>
                    <td>
                      {r.hits} / {r.misses}
                    </td>
                    <td>{r.accuracy.toFixed(1)}%</td>
                    <td>{r.kpm.toFixed(1)}</td>
                    <td>{Math.round(r.avgTtkMs)} ms</td>
                    <td>{r.cmPer360 > 0 ? `${r.cmPer360.toFixed(2)} cm` : '原生'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
