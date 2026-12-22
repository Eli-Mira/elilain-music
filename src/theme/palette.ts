import { Platform } from 'react-native';

export type ThemeMode = 'dark' | 'light';

export interface LainPalette {
  readonly mode: ThemeMode;
  readonly background: string;
  readonly backgroundTop: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly textDim: string;
  readonly textFaint: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentPress: string;
  readonly accentText: string;
  readonly signal: string;
  readonly ok: string;
  readonly warn: string;
  readonly err: string;
  readonly track: string;
  readonly glow: string;
  readonly fonts: {
    readonly wordmark: string;
    readonly body: string;
    readonly mono: string;
  };
}

const fonts = {
  wordmark: Platform.select({ ios: 'ui-serif', android: 'serif', default: 'serif' }),
  body: Platform.select({ ios: 'system-ui', android: 'sans-serif', default: 'sans-serif' }),
  mono: Platform.select({ ios: 'ui-monospace', android: 'monospace', default: 'monospace' }),
} as const;

const dark = {
  mode: 'dark',
  background: '#060a14',
  backgroundTop: '#080d1b',
  surface: '#0f192c',
  surfaceAlt: '#142139',
  border: '#263b59',
  borderStrong: '#49688c',
  text: '#e5efff',
  textDim: '#adbed8',
  textFaint: '#8fa4c2',
  accent: '#77dfee',
  accentHover: '#a1f0f6',
  accentPress: '#4abacc',
  accentText: '#081420',
  signal: '#b5a3ff',
  ok: '#83d9b6',
  warn: '#f4ce89',
  err: '#ff9fae',
  track: '#223552',
  glow: 'rgba(119,223,238,0.12)',
  fonts,
} as const satisfies LainPalette;

const light = {
  mode: 'light',
  background: '#dbe5f5',
  backgroundTop: '#eaf0fa',
  surface: '#f8fbff',
  surfaceAlt: '#e1eaf6',
  border: '#b8c7de',
  borderStrong: '#7188aa',
  text: '#172842',
  textDim: '#435a77',
  textFaint: '#526784',
  accent: '#21576d',
  accentHover: '#286d87',
  accentPress: '#173c50',
  accentText: '#ffffff',
  signal: '#6444a6',
  ok: '#276448',
  warn: '#795510',
  err: '#a52248',
  track: '#c4d3e9',
  glow: 'rgba(33,87,109,0.12)',
  fonts,
} as const satisfies LainPalette;

const palettes: Readonly<Record<ThemeMode, LainPalette>> = { dark, light };

export function getPalette(mode: ThemeMode): LainPalette {
  return palettes[mode];
}
