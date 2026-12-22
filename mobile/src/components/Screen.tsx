import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLainTheme } from '@/theme/ThemeProvider';

interface ScreenProps {
  readonly eyebrow: string;
  readonly title: string;
  readonly children: ReactNode;
}

export function Screen({ eyebrow, title, children }: ScreenProps) {
  const { palette } = useLainTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.backgroundTop }]}>
      <ScrollView
        style={{ backgroundColor: palette.backgroundTop }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: palette.signal }]}>{eyebrow}</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            {title}
          </Text>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 24, gap: 24 },
  header: { gap: 8 },
  eyebrow: { fontSize: 12, fontFamily: 'monospace', letterSpacing: 1.5 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '600' },
});
