import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { SettingsProvider, useSettings } from '../SettingsProvider';
import { SETTINGS_STORAGE_KEY } from '../store';

function Consumer() {
  const { settings, isHydrated, setServerUrl, setThemeMode } = useSettings();

  if (!isHydrated) {
    return <Text>loading</Text>;
  }

  return (
    <>
      <Text>{`${settings.serverUrl}|${settings.themeMode}`}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="change both"
        onPress={() => {
          void setThemeMode('light');
          void setServerUrl('http://10.0.2.2:8081');
        }}
      >
        <Text>change both</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="bad url"
        onPress={() => {
          void setServerUrl('not-a-url').catch(() => undefined);
        }}
      >
        <Text>bad url</Text>
      </Pressable>
    </>
  );
}

async function renderProvider() {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  await AsyncStorage.clear();
  return render(
    <SettingsProvider>
      <Consumer />
    </SettingsProvider>,
  );
}

describe('SettingsProvider', () => {
  it('hydrates from storage before exposing settings', async () => {
    await AsyncStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ serverUrl: 'http://10.0.2.2:9000', themeMode: 'light' }),
    );

    await render(
      <SettingsProvider>
        <Consumer />
      </SettingsProvider>,
    );

    expect(await screen.findByText('http://10.0.2.2:9000|light')).toBeTruthy();
  });

  it('merges concurrent theme and server URL updates without losing either', async () => {
    const rendered = await renderProvider();
    await screen.findByText('http://127.0.0.1:8081|dark');

    // Hold the first write open; the second update must queue behind it
    // instead of racing it with a stale snapshot.
    let releaseFirstWrite: (() => void) | undefined;
    const firstWriteGate = new Promise<void>((resolve) => {
      releaseFirstWrite = resolve;
    });
    let writeCount = 0;
    const written: string[] = [];
    jest
      .spyOn(AsyncStorage, 'setItem')
      .mockImplementation(async (_key, value) => {
        writeCount += 1;
        if (writeCount === 1) {
          await firstWriteGate;
        }
        written.push(value);
      });

    await fireEvent.press(screen.getByRole('button', { name: 'change both' }));
    expect(screen.getByText('http://10.0.2.2:8081|light')).toBeTruthy();

    await act(async () => {
      releaseFirstWrite?.();
      await Promise.resolve();
    });

    expect(written).toHaveLength(2);
    expect(JSON.parse(written[1] ?? '{}')).toEqual({
      serverUrl: 'http://10.0.2.2:8081',
      themeMode: 'light',
    });
    await rendered.unmount();
  });

  it('rejects an invalid URL without persisting it', async () => {
    const rendered = await renderProvider();
    await screen.findByText('http://127.0.0.1:8081|dark');

    await fireEvent.press(screen.getByRole('button', { name: 'bad url' }));

    expect(screen.getByText('http://127.0.0.1:8081|dark')).toBeTruthy();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    await rendered.unmount();
  });
});
