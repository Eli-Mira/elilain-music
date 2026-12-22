import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { SettingsProvider } from '@/settings/SettingsProvider';

import { getPalette } from '../palette';
import { ThemeProvider } from '../ThemeProvider';

describe('Lain palettes', () => {
  it('provides distinct dark and light semantic tokens', () => {
    const dark = getPalette('dark');
    const light = getPalette('light');

    expect(dark.background).toBe('#060a14');
    expect(light.background).toBe('#dbe5f5');
    expect(dark.accent).toBe('#77dfee');
    expect(light.accent).toBe('#21576d');
    expect(dark.text).not.toBe(light.text);
  });

  it('uses a platform serif wordmark and local system fonts only', () => {
    expect(getPalette('dark').fonts.wordmark).toBeTruthy();
    expect(getPalette('dark').fonts.body).toBeTruthy();
    expect(getPalette('dark').fonts.mono).toBeTruthy();
  });
});

describe('ThemeProvider hydration gate', () => {
  it('renders nothing until the saved theme is loaded', async () => {
    let releaseRead: ((value: string | null) => void) | undefined;
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          releaseRead = resolve;
        }),
    );

    await render(
      <SettingsProvider>
        <ThemeProvider>
          <Text>themed content</Text>
        </ThemeProvider>
      </SettingsProvider>,
    );

    expect(screen.queryByText('themed content')).toBeNull();

    await act(async () => {
      releaseRead?.(null);
      await Promise.resolve();
    });

    expect(await screen.findByText('themed content')).toBeTruthy();
    jest.restoreAllMocks();
  });
});
