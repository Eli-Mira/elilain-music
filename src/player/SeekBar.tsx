import { useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { useLainTheme } from '@/theme/ThemeProvider';

import { formatDuration } from './track';

interface SeekBarProps {
  readonly positionMs: number;
  readonly durationMs: number;
  readonly onSeek: (positionMs: number) => void;
  readonly stepMs?: number;
}

const DEFAULT_STEP_MS = 10_000;

/** Tap-to-seek progress track, adjustable with screen-reader actions. */
export function SeekBar({ positionMs, durationMs, onSeek, stepMs = DEFAULT_STEP_MS }: SeekBarProps) {
  const { palette } = useLainTheme();
  const [width, setWidth] = useState(0);

  const max = Math.max(1, durationMs);
  const clamped = Math.min(Math.max(0, positionMs), max);
  const fraction = clamped / max;

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  };

  const handlePress = (event: GestureResponderEvent) => {
    if (width <= 0 || durationMs <= 0) {
      return;
    }
    const x = Math.min(Math.max(0, event.nativeEvent.locationX), width);
    onSeek(Math.round((x / width) * durationMs));
  };

  const adjust = (deltaMs: number) => {
    onSeek(Math.min(Math.max(0, clamped + deltaMs), max));
  };

  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel="Playback position"
      accessibilityValue={{
        min: 0,
        max: Math.round(max),
        now: Math.round(clamped),
        text: `${formatDuration(clamped)} of ${formatDuration(durationMs)}`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') {
          adjust(stepMs);
        } else if (event.nativeEvent.actionName === 'decrement') {
          adjust(-stepMs);
        }
      }}
      onLayout={handleLayout}
      onPress={handlePress}
      style={styles.hitArea}
    >
      <View style={[styles.track, { backgroundColor: palette.track }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: palette.accent, width: `${Math.round(fraction * 100)}%` },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hitArea: { minHeight: 48, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
