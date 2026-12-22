import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { useSettings } from '@/settings/SettingsProvider';

import { getPalette, type LainPalette, type ThemeMode } from './palette';

interface ThemeContextValue {
  readonly palette: LainPalette;
  readonly setThemeMode: (mode: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * Derives the palette from the one settings store. Renders nothing until the
 * persisted settings are hydrated so a saved light theme never flashes dark
 * first.
 */
export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const { settings, isHydrated, setThemeMode } = useSettings();
  const palette = useMemo(() => getPalette(settings.themeMode), [settings.themeMode]);
  const value = useMemo(() => ({ palette, setThemeMode }), [palette, setThemeMode]);

  if (!isHydrated) {
    return null;
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useLainTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useLainTheme must be used inside ThemeProvider');
  }
  return context;
}
