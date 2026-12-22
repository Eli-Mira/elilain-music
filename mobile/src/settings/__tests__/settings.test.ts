import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_SETTINGS,
  loadSettings,
  normalizeServerUrl,
  saveSettings,
} from '../store';

describe('mobile settings', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('defaults to the local FastAPI server and dark theme', async () => {
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it('normalizes a valid server URL and removes a trailing slash', () => {
    expect(normalizeServerUrl(' http://127.0.0.1:8081/ ')).toBe(
      'http://127.0.0.1:8081',
    );
  });

  it('lowercases the scheme and host', () => {
    expect(normalizeServerUrl('HTTP://127.0.0.1:8081')).toBe('http://127.0.0.1:8081');
    expect(normalizeServerUrl('https://Example.COM')).toBe('https://example.com');
  });

  it('drops the default port for the scheme', () => {
    expect(normalizeServerUrl('http://example.com:80')).toBe('http://example.com');
    expect(normalizeServerUrl('https://example.com:443/')).toBe('https://example.com');
  });

  it('keeps a non-default port and supports bracketed IPv6 hosts', () => {
    expect(normalizeServerUrl('http://10.0.2.2:8081')).toBe('http://10.0.2.2:8081');
    expect(normalizeServerUrl('http://[::1]:8081')).toBe('http://[::1]:8081');
    expect(normalizeServerUrl('http://[::1]')).toBe('http://[::1]');
  });

  it.each([
    ['empty', ''],
    ['whitespace only', '   '],
    ['missing scheme', '127.0.0.1:8081'],
    ['non-http scheme', 'ftp://127.0.0.1:8081'],
    ['path', 'http://127.0.0.1:8081/api'],
    ['query', 'http://127.0.0.1:8081?x=1'],
    ['hash', 'http://127.0.0.1:8081#frag'],
    ['credentials', 'http://user:password@127.0.0.1:8081'],
    ['bare username', 'http://user@127.0.0.1:8081'],
    ['missing host', 'http://'],
    ['missing host with port', 'http://:8081'],
    ['space inside authority', 'http://127.0.0.1 :8081'],
    ['non-numeric port', 'http://127.0.0.1:abc'],
    ['zero port', 'http://127.0.0.1:0'],
    ['port above range', 'http://127.0.0.1:70000'],
    ['unterminated IPv6', 'http://[::1'],
    ['unbracketed IPv6', 'http://::1'],
  ])('rejects invalid server URL: %s', (_label, value) => {
    expect(() => normalizeServerUrl(value)).toThrow('server URL');
  });

  it('persists and reloads server URL and appearance', async () => {
    const settings = {
      serverUrl: 'http://10.0.2.2:8081',
      themeMode: 'light' as const,
    };

    await saveSettings(settings);

    await expect(loadSettings()).resolves.toEqual(settings);
  });

  it('falls back to defaults for corrupt stored settings', async () => {
    await AsyncStorage.setItem('@elilain/settings', '{"serverUrl":"http://","themeMode":"neon"}');

    await expect(loadSettings()).resolves.toEqual({
      serverUrl: DEFAULT_SETTINGS.serverUrl,
      themeMode: 'dark',
    });
  });
});
