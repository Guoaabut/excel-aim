import { tauriBridge } from '../tauriBridge';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  DecoyTableData,
  RunRecord,
} from '../types';

const SETTINGS_STORAGE_KEY = 'excel_aim_settings_v2';
const LEGACY_SETTINGS_STORAGE_KEY = 'excel_aim_settings_v1';
const HISTORY_STORAGE_KEY = 'excel_aim_history_v1';
const DECOY_STORAGE_KEY = 'excel_aim_decoy_v1';

export const DEFAULT_DECOY_DATA: DecoyTableData = {
  title: '2026年 Q4 各部门经营预算与执行核算表（单位：万元）',
  headers: [
    '科目编号',
    '归属部门',
    '预算大类',
    'Q3实际支出',
    'Q4核定预算',
    'Q4累计执行',
    '预算结余',
    '执行率',
    '核算状态',
    '负责人',
  ],
  rows: [
    ['FIN-401', '核心研发中心', '算力与云资源', '428.50', '460.00', '392.40', '67.60', '85.3%', '正常', '陈明远'],
    ['FIN-402', '核心研发中心', '研发人力成本', '1120.00', '1180.00', '1045.80', '134.20', '88.6%', '正常', '陈明远'],
    ['FIN-403', '云基础设施部', 'IDC机房与带宽', '315.20', '340.00', '326.90', '13.10', '96.1%', '预警', '林志强'],
    ['FIN-404', '数据平台部', '数据存储与治理', '186.40', '210.00', '174.30', '35.70', '83.0%', '正常', '周佳宁'],
    ['FIN-405', '信息安全部', '渗透测试与合规', '92.00', '115.00', '88.60', '26.40', '77.0%', '正常', '赵启航'],
    ['FIN-406', '产品设计部', '用户调研与工具', '64.80', '72.00', '59.40', '12.60', '82.5%', '正常', '苏婉清'],
    ['FIN-407', '市场营销部', '品牌投放与活动', '540.00', '620.00', '638.50', '-18.50', '103.0%', '超支', '陆文博'],
    ['FIN-408', '大客户销售部', '商旅与客户接待', '218.60', '245.00', '209.20', '35.80', '85.4%', '正常', '何俊杰'],
    ['FIN-409', '华东区域运营', '渠道激励与补贴', '312.00', '350.00', '308.40', '41.60', '88.1%', '正常', '吴思琪'],
    ['FIN-410', '华南区域运营', '本地推广与执行', '246.50', '280.00', '241.70', '38.30', '86.3%', '正常', '黄子韬'],
    ['FIN-411', '华北区域运营', '行业峰会与合作', '194.20', '220.00', '182.90', '37.10', '83.1%', '正常', '郑宇轩'],
    ['FIN-412', '客户成功部', '续费支持与培训', '138.00', '150.00', '129.50', '20.50', '86.3%', '正常', '许诺'],
    ['FIN-413', '质量保障部', '自动化测试环境', '84.30', '95.00', '79.20', '15.80', '83.4%', '正常', '孙立峰'],
    ['FIN-414', '商业分析部', '外部行业数据源', '52.60', '60.00', '56.80', '3.20', '94.7%', '预警', '韩雪梅'],
    ['FIN-415', '人力资源部', '校招与猎头费用', '145.00', '165.00', '148.40', '16.60', '89.9%', '正常', '唐静怡'],
    ['FIN-416', '财务核算部', '审计与税务咨询', '78.50', '90.00', '81.00', '9.00', '90.0%', '正常', '沈建国'],
    ['FIN-417', '法务合规部', '知识产权与诉讼', '63.00', '75.00', '54.20', '20.80', '72.3%', '正常', '冯晓敏'],
    ['FIN-418', '行政与采购部', '办公场地与物业', '268.40', '275.00', '264.10', '10.90', '96.0%', '预警', '徐国庆'],
    ['FIN-419', '供应链管理部', '硬件备件与物流', '172.80', '190.00', '161.30', '28.70', '84.9%', '正常', '谢志伟'],
    ['FIN-420', '海外业务拓展', '本地化部署专项', '124.00', '180.00', '136.50', '43.50', '75.8%', '正常', '顾明哲'],
  ],
};

function mergeSettings(raw: Partial<AppSettings> | null): AppSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SETTINGS,
      sensitivity: { ...DEFAULT_SETTINGS.sensitivity },
      crosshair: { ...DEFAULT_SETTINGS.crosshair },
    };
  }
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    sensitivity: {
      ...DEFAULT_SETTINGS.sensitivity,
      ...(raw.sensitivity ?? {}),
    },
    crosshair: {
      ...DEFAULT_SETTINGS.crosshair,
      ...(raw.crosshair ?? {}),
    },
  };
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const stored = await tauriBridge.loadPersistedJson<Partial<AppSettings>>(
      SETTINGS_STORAGE_KEY
    );
    if (stored) {
      return mergeSettings(stored);
    }
    // Migrate v1 settings while switching sensitivity default to native 1:1
    const legacy = await tauriBridge.loadPersistedJson<Partial<AppSettings>>(
      LEGACY_SETTINGS_STORAGE_KEY
    );
    if (legacy) {
      const migrated = mergeSettings({
        ...legacy,
        sensitivity: {
          ...DEFAULT_SETTINGS.sensitivity,
          ...(legacy.sensitivity ?? {}),
          game: 'native',
          nativeScale: 1,
        },
      });
      await saveSettings(migrated);
      return migrated;
    }
    return mergeSettings(null);
  } catch {
    return mergeSettings(null);
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await tauriBridge.savePersistedJson(SETTINGS_STORAGE_KEY, settings);
  } catch {
    // Ignore persistence write errors in restricted contexts
  }
}

export async function loadHistory(): Promise<RunRecord[]> {
  try {
    const stored = await tauriBridge.loadPersistedJson<RunRecord[]>(
      HISTORY_STORAGE_KEY
    );
    if (!Array.isArray(stored)) return [];
    return stored.filter(
      (item): item is RunRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.timestamp === 'number' &&
        typeof item.score === 'number'
    );
  } catch {
    return [];
  }
}

export async function saveHistory(records: RunRecord[]): Promise<void> {
  try {
    await tauriBridge.savePersistedJson(HISTORY_STORAGE_KEY, records);
  } catch {
    // Ignore persistence write errors
  }
}

export function cloneDecoyData(data: DecoyTableData): DecoyTableData {
  return {
    title: data.title,
    headers: [...data.headers],
    rows: data.rows.map((row) => [...row]),
  };
}

export async function loadDecoyData(): Promise<DecoyTableData> {
  try {
    const stored = await tauriBridge.loadPersistedJson<DecoyTableData>(
      DECOY_STORAGE_KEY
    );
    if (
      stored &&
      typeof stored.title === 'string' &&
      Array.isArray(stored.headers) &&
      stored.headers.length > 0 &&
      Array.isArray(stored.rows)
    ) {
      return cloneDecoyData(stored);
    }
    return cloneDecoyData(DEFAULT_DECOY_DATA);
  } catch {
    return cloneDecoyData(DEFAULT_DECOY_DATA);
  }
}

export async function saveDecoyData(data: DecoyTableData): Promise<void> {
  try {
    await tauriBridge.savePersistedJson(DECOY_STORAGE_KEY, data);
  } catch {
    // Ignore persistence write errors
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatTimestampForCsv(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function historyToCsv(records: RunRecord[]): string {
  const headers = [
    '记录时间',
    '校验模块',
    '输入模式',
    '目标字号',
    '时长(秒)',
    '综合得分',
    '命中数',
    '失误数',
    '准确率(%)',
    '速率(KPM)',
    '平均响应TTK(ms)',
    'cm/360',
  ];

  const sheetLabel = (mode: RunRecord['sheetMode']) =>
    mode === 'scatter' ? '散点分布图' : '异常单元格核对';

  const inputLabel = (mode: RunRecord['inputMode']) =>
    mode === 'fps' ? 'FPS锁鼠' : '2D直点';

  const sizeLabel = (size: RunRecord['targetSize']) =>
    size === 'tiny' ? '9pt 极小' : size === 'large' ? '14pt 偏大' : '11pt 标准';

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...records.map((r) =>
      [
        formatTimestampForCsv(r.timestamp),
        sheetLabel(r.sheetMode),
        inputLabel(r.inputMode),
        sizeLabel(r.targetSize),
        r.durationSec.toFixed(1),
        Math.round(r.score),
        r.hits,
        r.misses,
        r.accuracy.toFixed(1),
        r.kpm.toFixed(1),
        Math.round(r.avgTtkMs),
        r.cmPer360 > 0 ? r.cmPer360.toFixed(2) : '原生',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  // UTF-8 BOM for seamless Microsoft Excel opening on Windows
  return '\uFEFF' + lines.join('\r\n');
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseCsvToDecoyData(
  name: string,
  csvText: string
): DecoyTableData {
  const parsed = parseCsvRows(csvText);
  if (parsed.length === 0) {
    return cloneDecoyData(DEFAULT_DECOY_DATA);
  }

  const maxCols = Math.max(
    1,
    ...parsed.map((r) => r.length)
  );

  const rawHeaders = parsed[0];
  const headers = Array.from({ length: maxCols }, (_, idx) => {
    const h = rawHeaders[idx];
    return h && h.length > 0 ? h : `列${idx + 1}`;
  });

  const dataRows = parsed.slice(1).map((row) =>
    Array.from({ length: maxCols }, (_, idx) => row[idx] ?? '')
  );

  const cleanTitle = name.replace(/\.[^.]+$/, '') || '导入数据报表';

  return {
    title: `${cleanTitle}（本地CSV导入）`,
    headers,
    rows:
      dataRows.length > 0
        ? dataRows
        : [Array.from({ length: maxCols }, () => '')],
  };
}
