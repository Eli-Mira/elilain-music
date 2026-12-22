import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ThemeMode } from '@/theme/palette';

export const SETTINGS_STORAGE_KEY = '@elilain/settings';
export const DEFAULT_SERVER_URL = 'http://127.0.0.1:8081';

export interface AppSettings {
  readonly serverUrl: string;
  readonly themeMode: ThemeMode;
}

export const DEFAULT_SETTINGS: AppSettings = {
  serverUrl: DEFAULT_SERVER_URL,
  themeMode: 'dark',
};

const INVALID_URL_MESSAGE =
  'Enter a valid http:// or https:// server URL without a path or credentials.';

// `http://` or `https://`, then an authority and at most one trailing slash.
// Deliberately not `new URL()`: Hermes (React Native) does not provide the
// WHATWG URL implementation, so `url.origin` may be undefined on device even
// though it works under Node/Jest.
const SERVER_URL_PATTERN = /^(https?):\/\/([^/?#\s]+)\/?$/i;
const HOST_PATTERN = /^[a-z0-9._-]+$/i;
const PORT_PATTERN = /^\d{1,5}$/;

function parseAuthority(authority: string): { host: string; port: string | undefined } {
  // Credentials are never allowed in a server URL.
  if (authority.includes('@')) {
    throw new Error(INVALID_URL_MESSAGE);
  }

  let host: string;
  let port: string | undefined;

  if (authority.startsWith('[')) {
    // Bracketed IPv6 literal, optionally followed by a port.
    const closing = authority.indexOf(']');
    if (closing === -1) {
      throw new Error(INVALID_URL_MESSAGE);
    }
    host = authority.slice(0, closing + 1);
    const rest = authority.slice(closing + 1);
    if (rest !== '') {
      if (!rest.startsWith(':')) {
        throw new Error(INVALID_URL_MESSAGE);
      }
      port = rest.slice(1);
    }
  } else {
    const parts = authority.split(':');
    if (parts.length > 2) {
      // More than one colon means an unbracketed IPv6 address.
      throw new Error(INVALID_URL_MESSAGE);
    }
    host = parts[0] ?? '';
    port = parts.length === 2 ? parts[1] : undefined;
  }

  if (host === '' || host === '[]' || (authority.startsWith('[') === false && HOST_PATTERN.test(host) === false)) {
    throw new Error(INVALID_URL_MESSAGE);
  }

  if (port !== undefined) {
    if (!PORT_PATTERN.test(port)) {
      throw new Error(INVALID_URL_MESSAGE);
    }
    const portNumber = Number(port);
    if (portNumber < 1 || portNumber > 65535) {
      throw new Error(INVALID_URL_MESSAGE);
    }
    port = String(portNumber);
  }

  return { host: host.toLowerCase(), port };
}

export function normalizeServerUrl(value: string): string {
  const input = value.trim();
  const match = SERVER_URL_PATTERN.exec(input);
  if (match === null) {
    throw new Error(INVALID_URL_MESSAGE);
  }

  const scheme = (match[1] ?? '').toLowerCase();
  const authority = match[2] ?? '';
  const { host, port } = parseAuthority(authority);
  // Match WHATWG origin behavior: drop the scheme's default port.
  const defaultPort = scheme === 'https' ? '443' : '80';
  const effectivePort = port === undefined || port === defaultPort ? '' : `:${port}`;

  return `${scheme}://${host}${effectivePort}`;
}

export async function loadSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
  if (raw === null) {
    return DEFAULT_SETTINGS;
  }

  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) {
      return DEFAULT_SETTINGS;
    }

    const candidate = value as Record<string, unknown>;
    let serverUrl = DEFAULT_SERVER_URL;
    if (typeof candidate.serverUrl === 'string') {
      try {
        serverUrl = normalizeServerUrl(candidate.serverUrl);
      } catch {
        serverUrl = DEFAULT_SERVER_URL;
      }
    }
    const themeMode = candidate.themeMode === 'light' ? 'light' : 'dark';

    return { serverUrl, themeMode };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const normalized: AppSettings = {
    serverUrl: normalizeServerUrl(settings.serverUrl),
    themeMode: settings.themeMode,
  };
  await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
}
