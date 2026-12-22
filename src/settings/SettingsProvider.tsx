import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { ThemeMode } from '@/theme/palette';

import {
  DEFAULT_SETTINGS,
  loadSettings,
  normalizeServerUrl,
  saveSettings,
  type AppSettings,
} from './store';

interface SettingsContextValue {
  /** Hydrated settings. Only meaningful once `isHydrated` is true. */
  readonly settings: AppSettings;
  readonly isHydrated: boolean;
  /** Validates, stores and persists a new server URL. */
  readonly setServerUrl: (url: string) => Promise<void>;
  readonly setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

interface SettingsProviderProps {
  readonly children: ReactNode;
}

/**
 * Single owner of app settings. AsyncStorage is only a mirror of this state:
 * every update reads the latest in-memory value and persists the whole object
 * through one serialized write queue, so a theme change can never overwrite a
 * server URL saved at the same time.
 */
export function SettingsProvider({ children }: SettingsProviderProps) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isHydrated, setIsHydrated] = useState(false);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    void loadSettings().then((loaded) => {
      if (!active) {
        return;
      }
      settingsRef.current = loaded;
      setSettings(loaded);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const applySettings = useCallback((next: AppSettings): Promise<void> => {
    settingsRef.current = next;
    setSettings(next);

    const write = writeQueue.current
      .catch(() => undefined)
      .then(() => saveSettings(next));
    writeQueue.current = write;
    return write;
  }, []);

  const setServerUrl = useCallback(
    async (url: string) =>
      applySettings({ ...settingsRef.current, serverUrl: normalizeServerUrl(url) }),
    [applySettings],
  );

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => applySettings({ ...settingsRef.current, themeMode: mode }),
    [applySettings],
  );

  const value = useMemo(
    () => ({ settings, isHydrated, setServerUrl, setThemeMode }),
    [settings, isHydrated, setServerUrl, setThemeMode],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return context;
}
