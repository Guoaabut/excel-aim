import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { TauriBridge } from './types';

const STORAGE_PREFIX = 'excel_aim_persist_';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export const tauriBridge: TauriBridge = {
  isTauri: () => isTauriRuntime(),

  async minimizeWindow(): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await getCurrentWindow().minimize();
    } catch {
      // Ignore if window unavailable
    }
  },

  async toggleMaximizeWindow(): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await getCurrentWindow().toggleMaximize();
    } catch {
      // Ignore if window unavailable
    }
  },

  async closeWindow(): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await getCurrentWindow().close();
    } catch {
      // Ignore if window unavailable
    }
  },

  async startDragWindow(): Promise<void> {
    if (!isTauriRuntime()) return;
    try {
      await getCurrentWindow().startDragging();
    } catch {
      // Ignore if window unavailable
    }
  },

  async onWindowBlur(cb: () => void): Promise<() => void> {
    if (isTauriRuntime()) {
      try {
        const unlisten = await getCurrentWindow().onFocusChanged(({ payload: focused }) => {
          if (!focused) {
            cb();
          }
        });
        return () => {
          unlisten();
        };
      } catch {
        // Fall back to DOM blur event below
      }
    }

    const handleBlur = () => cb();
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
    };
  },

  async saveTextFile(defaultName: string, content: string): Promise<boolean> {
    try {
      const mime = defaultName.toLowerCase().endsWith('.csv')
        ? 'text/csv;charset=utf-8'
        : 'text/plain;charset=utf-8';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = defaultName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch {
      return false;
    }
  },

  async openCsvFile(): Promise<{ name: string; content: string } | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,.txt';
      input.style.display = 'none';

      let settled = false;
      const finish = (result: { name: string; content: string } | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('focus', onWindowFocus);
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
        resolve(result);
      };

      const onWindowFocus = () => {
        // Fallback for browsers that do not emit 'cancel' on file picker dismissal
        setTimeout(() => {
          if (!settled && (!input.files || input.files.length === 0)) {
            finish(null);
          }
        }, 300);
      };

      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        try {
          const content = await file.text();
          finish({ name: file.name, content });
        } catch {
          finish(null);
        }
      });

      input.addEventListener('cancel', () => finish(null));
      window.addEventListener('focus', onWindowFocus);

      document.body.appendChild(input);
      input.click();
    });
  },

  async loadPersistedJson<T>(key: string): Promise<T | null> {
    if (isTauriRuntime()) {
      try {
        const raw = await invoke<string | null>('load_persisted_json', { key });
        if (raw == null) return null;
        return JSON.parse(raw) as T;
      } catch {
        // Fall through to localStorage backup if needed
      }
    }

    try {
      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
      if (raw == null) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async savePersistedJson<T>(key: string, data: T): Promise<void> {
    const serialized = JSON.stringify(data);
    if (isTauriRuntime()) {
      try {
        await invoke<void>('save_persisted_json', { key, value: serialized });
        return;
      } catch {
        // Fall through to localStorage backup if Tauri IPC fails
      }
    }

    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
    } catch {
      // Ignore storage quota errors
    }
  },
};
