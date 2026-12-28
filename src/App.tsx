import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DecoySheet } from './components/DecoySheet';
import { FormulaBar } from './components/FormulaBar';
import { GridSheet } from './components/GridSheet';
import { OptionsModal } from './components/OptionsModal';
import { PivotSheet } from './components/PivotSheet';
import { Ribbon } from './components/Ribbon';
import { ScatterSheet } from './components/ScatterSheet';
import { SheetTabs } from './components/SheetTabs';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import {
  DEFAULT_DECOY_DATA,
  cloneDecoyData,
  historyToCsv,
  loadDecoyData,
  loadHistory,
  loadSettings,
  parseCsvToDecoyData,
  saveDecoyData,
  saveHistory,
  saveSettings,
} from './storage/history';
import { tauriBridge } from './tauriBridge';
import {
  THEME_META,
  getThemeFaviconDataUrl,
  isDefaultThemeWindowTitle,
} from './theme';
import {
  AppSettings,
  CrosshairStyle,
  DEFAULT_SETTINGS,
  DecoyTableData,
  INITIAL_LIVE_STATE,
  LiveRoundState,
  RunRecord,
  SheetId,
  ThemeId,
} from './types';

function exitPointerLockSafe(): void {
  try {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  } catch {
    // Ignore browser security exceptions
  }
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<RunRecord[]>([]);
  const [decoyData, setDecoyData] = useState<DecoyTableData>(() =>
    cloneDecoyData(DEFAULT_DECOY_DATA)
  );
  const [hydrated, setHydrated] = useState(false);

  const [activeSheet, setActiveSheet] = useState<SheetId>('scatter');
  const [liveState, setLiveState] = useState<LiveRoundState>(INITIAL_LIVE_STATE);
  const [resetToken, setResetToken] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const [decoyCellInfo, setDecoyCellInfo] = useState<{
    ref: string;
    formula: string;
  }>({
    ref: 'E2',
    formula: '460.00',
  });

  // Refs for fresh state inside global event listeners
  const activeSheetRef = useRef<SheetId>(activeSheet);
  const settingsRef = useRef<AppSettings>(settings);
  const optionsOpenRef = useRef<boolean>(optionsOpen);

  activeSheetRef.current = activeSheet;
  settingsRef.current = settings;
  optionsOpenRef.current = optionsOpen;

  // Hydrate persisted state on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loadedSettings, loadedHistory, loadedDecoy] = await Promise.all([
        loadSettings(),
        loadHistory(),
        loadDecoyData(),
      ]);
      if (cancelled) return;
      setSettings(loadedSettings);
      setHistory(loadedHistory);
      setDecoyData(loadedDecoy);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save persisted state after hydration
  useEffect(() => {
    if (!hydrated) return;
    void saveSettings(settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveHistory(history);
  }, [history, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveDecoyData(decoyData);
  }, [decoyData, hydrated]);

  // Sync window/document title & themed favicon
  useEffect(() => {
    document.title = settings.windowTitle || THEME_META[settings.theme].defaultWindowTitle;
  }, [settings.windowTitle, settings.theme]);

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (link) {
      link.href = getThemeFaviconDataUrl(settings.theme);
    }
  }, [settings.theme]);

  const triggerBossKey = useCallback(() => {
    exitPointerLockSafe();
    setOptionsOpen(false);
    setActiveSheet('decoy');
  }, []);

  const handleSwitchSheet = useCallback((sheet: SheetId) => {
    if (sheet !== activeSheetRef.current) {
      exitPointerLockSafe();
      setActiveSheet(sheet);
    }
  }, []);

  const handleResetRound = useCallback(() => {
    setResetToken((prev) => prev + 1);
  }, []);

  // Global keyboard shortcuts: Esc (Boss Key) & R (Quick Restart)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        // Let cell editing in DecoySheet cancel itself cleanly without disrupting user
        if (
          activeSheetRef.current === 'decoy' &&
          !optionsOpenRef.current &&
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
        ) {
          return;
        }
        e.preventDefault();
        triggerBossKey();
        return;
      }

      if (
        (e.key === 'r' || e.key === 'R') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        if (optionsOpenRef.current) return;
        const sheet = activeSheetRef.current;
        if (sheet !== 'scatter' && sheet !== 'grid') return;

        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setResetToken((prev) => prev + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerBossKey]);

  // Auto-decoy on window blur (Tauri native focus hook + browser fallback)
  useEffect(() => {
    const handleBlur = () => {
      if (!settingsRef.current.autoDecoyOnBlur) return;
      const sheet = activeSheetRef.current;
      if (sheet === 'scatter' || sheet === 'grid') {
        triggerBossKey();
      }
    };

    let unlistenTauri: (() => void) | undefined;
    let active = true;

    void tauriBridge.onWindowBlur(handleBlur).then((unlisten) => {
      if (!active) {
        unlisten();
      } else {
        unlistenTauri = unlisten;
      }
    });

    // Also attach standard window blur listener as belt-and-suspenders protection
    window.addEventListener('blur', handleBlur);

    return () => {
      active = false;
      if (unlistenTauri) unlistenTauri();
      window.removeEventListener('blur', handleBlur);
    };
  }, [triggerBossKey]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
    }));
  }, []);

  const handleUpdateCrosshairStyle = useCallback((style: CrosshairStyle) => {
    setSettings((prev) => ({
      ...prev,
      crosshair: {
        ...prev.crosshair,
        style,
      },
    }));
  }, []);

  const handleChangeTheme = useCallback((nextTheme: ThemeId) => {
    setSettings((prev) => ({
      ...prev,
      theme: nextTheme,
      windowTitle: isDefaultThemeWindowTitle(prev.windowTitle)
        ? THEME_META[nextTheme].defaultWindowTitle
        : prev.windowTitle,
    }));
  }, []);

  const handleRoundComplete = useCallback(
    (payload: Omit<RunRecord, 'id' | 'timestamp'>) => {
      const record: RunRecord = {
        ...payload,
        id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
      };
      setHistory((prev) => [record, ...prev].slice(0, 500));
    },
    []
  );

  const handleImportCsv = useCallback(async () => {
    const result = await tauriBridge.openCsvFile();
    if (!result) return;
    const parsed = parseCsvToDecoyData(result.name, result.content);
    setDecoyData(parsed);
    exitPointerLockSafe();
    setActiveSheet('decoy');
  }, []);

  const handleExportCsv = useCallback(async () => {
    const csv = historyToCsv(history);
    const today = new Date().toISOString().slice(0, 10);
    await tauriBridge.saveTextFile(`Q4_校验数据透视_${today}.csv`, csv);
  }, [history]);

  const handleResetDecoyDefault = useCallback(() => {
    setDecoyData(cloneDecoyData(DEFAULT_DECOY_DATA));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const handleSelectDecoyCellInfo = useCallback(
    (ref: string, formula: string) => {
      setDecoyCellInfo({ ref, formula });
    },
    []
  );

  // Formula bar display adapts seamlessly to the active sheet
  const formulaDisplay = useMemo(() => {
    if (activeSheet === 'decoy') {
      return decoyCellInfo;
    }
    if (activeSheet === 'pivot') {
      return {
        ref: 'B4',
        formula: `=GETPIVOTDATA("综合得分",$A$3,"轮次计数",${history.length})`,
      };
    }
    return {
      ref: liveState.selectedCellRef,
      formula: liveState.formulaText,
    };
  }, [activeSheet, decoyCellInfo, history.length, liveState]);

  // Decoy / Pivot status bar summary
  const decoySummary = useMemo(() => {
    if (activeSheet === 'pivot') {
      const avgAcc =
        history.length > 0
          ? history.reduce((acc, r) => acc + r.accuracy, 0) / history.length
          : 0;
      return {
        count: history.length,
        sumLabel: `平均准确率: ${avgAcc.toFixed(1)}%`,
      };
    }
    let sum = 0;
    for (const row of decoyData.rows) {
      const val = Number((row[4] ?? '').replace(/[,¥￥\s]/g, ''));
      if (Number.isFinite(val)) sum += val;
    }
    return {
      count: decoyData.rows.length,
      sumLabel: `预算合计: ${sum.toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
    };
  }, [activeSheet, decoyData.rows, history]);

  return (
    <div className="excel-app" data-theme={settings.theme}>
      <TitleBar
        theme={settings.theme}
        windowTitle={settings.windowTitle}
        autoDecoyOnBlur={settings.autoDecoyOnBlur}
        onToggleAutoDecoy={() =>
          handleUpdateSettings({ autoDecoyOnBlur: !settings.autoDecoyOnBlur })
        }
        onOpenOptions={() => {
          exitPointerLockSafe();
          setOptionsOpen(true);
        }}
        onExportCsv={() => void handleExportCsv()}
        onResetRound={handleResetRound}
        onBossKey={triggerBossKey}
      />

      <Ribbon
        settings={settings}
        activeSheet={activeSheet}
        onUpdateSettings={handleUpdateSettings}
        onUpdateCrosshairStyle={handleUpdateCrosshairStyle}
        onChangeTheme={handleChangeTheme}
        onResetRound={handleResetRound}
        onBossKey={triggerBossKey}
        onOpenOptions={() => {
          exitPointerLockSafe();
          setOptionsOpen(true);
        }}
        onImportCsv={() => void handleImportCsv()}
        onExportCsv={() => void handleExportCsv()}
        onSwitchSheet={handleSwitchSheet}
      />

      <FormulaBar
        selectedCellRef={formulaDisplay.ref}
        formulaText={formulaDisplay.formula}
      />

      <main className="excel-workspace">
        {activeSheet === 'scatter' && (
          <ScatterSheet
            settings={settings}
            isActive={!optionsOpen}
            resetToken={resetToken}
            onLiveStateChange={setLiveState}
            onRoundComplete={handleRoundComplete}
            onBossKey={triggerBossKey}
          />
        )}

        {activeSheet === 'grid' && (
          <GridSheet
            settings={settings}
            isActive={!optionsOpen}
            resetToken={resetToken}
            onLiveStateChange={setLiveState}
            onRoundComplete={handleRoundComplete}
            onBossKey={triggerBossKey}
          />
        )}

        {activeSheet === 'decoy' && (
          <DecoySheet
            data={decoyData}
            onChangeData={setDecoyData}
            onImportCsv={() => void handleImportCsv()}
            onResetDefault={handleResetDecoyDefault}
            onSelectCellInfo={handleSelectDecoyCellInfo}
          />
        )}

        {activeSheet === 'pivot' && (
          <PivotSheet
            theme={settings.theme}
            records={history}
            onExportCsv={() => void handleExportCsv()}
          />
        )}
      </main>

      <SheetTabs
        activeSheet={activeSheet}
        onSelectSheet={handleSwitchSheet}
        onOpenOptions={() => {
          exitPointerLockSafe();
          setOptionsOpen(true);
        }}
      />

      <StatusBar
        activeSheet={activeSheet}
        settings={settings}
        liveState={liveState}
        decoySummary={decoySummary}
      />

      <OptionsModal
        isOpen={optionsOpen}
        settings={settings}
        historyCount={history.length}
        onSave={(next) => setSettings(next)}
        onClose={() => setOptionsOpen(false)}
        onClearHistory={handleClearHistory}
      />
    </div>
  );
};

export default App;
