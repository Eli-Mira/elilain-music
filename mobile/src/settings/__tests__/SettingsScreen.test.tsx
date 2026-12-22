import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SettingsProvider } from '@/settings/SettingsProvider';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { SettingsScreen } from '../SettingsScreen';
import { CLEARTEXT_ALLOWED_WARNING } from '../networkPolicy';

const mockUpdates = {
  info: {
    isEnabled: false,
    updateId: null as string | null,
    channel: null as string | null,
    runtimeVersion: null as string | null,
    isEmbeddedLaunch: true,
  },
  status: 'unavailable' as string,
  error: '',
  check: jest.fn(),
  download: jest.fn(),
  reload: jest.fn(),
};

jest.mock('../useAppUpdates', () => ({
  useAppUpdates: () => mockUpdates,
}));

const healthResponse = {
  ok: true,
  json: async () => ({
    ok: true,
    yt_dlp: 'test',
    ffmpeg: true,
    active: 0,
    jobs: 0,
    theme: 'dark',
  }),
} as Response;

async function renderSettings(overrides: Partial<typeof mockUpdates> = {}) {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockUpdates.status = 'unavailable';
  mockUpdates.error = '';
  Object.assign(mockUpdates, overrides);
  await AsyncStorage.clear();
  const rendered = await render(
    <SettingsProvider>
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>
    </SettingsProvider>,
  );
  await screen.findByLabelText('Downloader server URL');
  return rendered;
}

describe('SettingsScreen', () => {
  it('loads and persists a valid server URL', async () => {
    const rendered = await renderSettings();
    const input = screen.getByLabelText('Downloader server URL');
    await fireEvent.changeText(input, 'http://10.0.2.2:8081/');
    await fireEvent.press(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() =>
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        '@elilain/settings',
        JSON.stringify({
          serverUrl: 'http://10.0.2.2:8081',
          themeMode: 'dark',
        }),
      ),
    );
    expect(screen.getByText('Settings saved.')).toBeTruthy();
    await rendered.unmount();
  });

  it('warns that an http server is unencrypted and stops warning for https', async () => {
    const rendered = await renderSettings();
    expect(await screen.findByText(CLEARTEXT_ALLOWED_WARNING)).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText('Downloader server URL'),
      'https://music.example.com',
    );
    expect(screen.queryByText(CLEARTEXT_ALLOWED_WARNING)).toBeNull();
    await rendered.unmount();
  });

  it('keeps an invalid URL inline and does not save it', async () => {
    const rendered = await renderSettings();
    const input = screen.getByLabelText('Downloader server URL');
    await fireEvent.changeText(input, 'not-a-url');
    await fireEvent.press(screen.getByRole('button', { name: 'Save settings' }));
    expect(screen.getByText('Enter a valid http:// or https:// server URL without a path or credentials.')).toBeTruthy();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('shows health results from the entered server URL', async () => {
    const rendered = await renderSettings();
    jest.spyOn(global, 'fetch').mockResolvedValue(healthResponse);
    const input = screen.getByLabelText('Downloader server URL');
    await fireEvent.changeText(input, 'http://127.0.0.1:8081');
    await fireEvent.press(screen.getByRole('button', { name: 'Check server health' }));
    expect(screen.getByText(/Server online/)).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8081/api/health',
      expect.anything(),
    );
    await rendered.unmount();
  });

  it('toggles the theme through the shared settings store', async () => {
    const rendered = await renderSettings();
    await fireEvent.press(screen.getByRole('button', { name: 'Use light theme' }));
    await waitFor(() =>
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        '@elilain/settings',
        JSON.stringify({ serverUrl: 'http://127.0.0.1:8081', themeMode: 'light' }),
      ),
    );
    expect(screen.getByText('Current theme: light. Saved on this device.')).toBeTruthy();
    await rendered.unmount();
  });

  it('shows an honest disabled state when expo-updates is unavailable', async () => {
    const rendered = await renderSettings();

    expect(
      screen.getByText(/Over-the-air updates are unavailable in this build/),
    ).toBeTruthy();
    await rendered.unmount();
  });

  it('downloads an available update and reloads into it', async () => {
    const rendered = await renderSettings({ status: 'available' });

    await fireEvent.press(screen.getByRole('button', { name: 'Download update' }));
    expect(mockUpdates.download).toHaveBeenCalledTimes(1);

    mockUpdates.status = 'ready';
    await rendered.rerender(
      <SettingsProvider>
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>
      </SettingsProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Reload to apply update' }));
    expect(mockUpdates.reload).toHaveBeenCalledTimes(1);
    await rendered.unmount();
  });

  it('shows an update error as an alert', async () => {
    const rendered = await renderSettings({
      status: 'error',
      error: 'Cannot reach the update server.',
    });

    expect(screen.getByText('Cannot reach the update server.')).toBeTruthy();
    await rendered.unmount();
  });
});
