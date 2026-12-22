import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useLainTheme } from '@/theme/ThemeProvider';

export default function TabLayout() {
  const { palette } = useLainTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.textDim,
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border },
        tabBarLabelStyle: { fontSize: 12 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Player',
          tabBarIcon: ({ color, size }) => <Ionicons name="musical-notes" color={typeof color === 'string' ? color : palette.accent} size={size} />,
        }}
      />
      <Tabs.Screen
        name="downloader"
        options={{
          title: 'Downloader',
          tabBarIcon: ({ color, size }) => <Ionicons name="cloud-download" color={typeof color === 'string' ? color : palette.accent} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Ionicons name="settings" color={typeof color === 'string' ? color : palette.accent} size={size} />,
        }}
      />
    </Tabs>
  );
}
