import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { PlayerProvider } from '@/player/PlayerProvider';
import { CollectionsProvider } from '@/player/CollectionsProvider';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { ThemeProvider, useLainTheme } from '@/theme/ThemeProvider';

function RootLayoutContent() {
  const { palette } = useLainTheme();

  return (
    <>
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.backgroundTop },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="now-playing" options={{ presentation: 'modal' }} />
        <Stack.Screen name="playlists" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SettingsProvider>
      <ThemeProvider>
        <CollectionsProvider>
          <PlayerProvider>
            <RootLayoutContent />
          </PlayerProvider>
        </CollectionsProvider>
      </ThemeProvider>
    </SettingsProvider>
  );
}
