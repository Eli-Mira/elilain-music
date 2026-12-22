import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayerButton } from '@/components/PlayerButton';
import { useLainTheme } from '@/theme/ThemeProvider';

import { usePlayer } from './PlayerProvider';
import { formatDuration } from './track';

interface NowPlayingBarProps {
  readonly onOpen: () => void;
}

/** Compact transport bar shown above the library list. */
export function NowPlayingBar({ onOpen }: NowPlayingBarProps) {
  const { palette } = useLainTheme();
  const { currentTrack, isPlaying, positionMs, durationMs, togglePlayPause, next } = usePlayer();

  if (currentTrack === null) {
    return null;
  }

  return (
    <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Now playing ${currentTrack.title} by ${currentTrack.artist}. Open player.`}
        onPress={onOpen}
        style={styles.info}
      >
        <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
          {currentTrack.title}
        </Text>
        <Text numberOfLines={1} style={[styles.meta, { color: palette.textDim }]}>
          {currentTrack.artist} · {formatDuration(positionMs)} / {formatDuration(durationMs)}
        </Text>
      </Pressable>
      <PlayerButton
        label={isPlaying ? 'Pause' : 'Play'}
        icon={isPlaying ? 'pause' : 'play'}
        onPress={togglePlayPause}
      />
      <PlayerButton label="Next track" icon="play-skip-forward" onPress={next} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 64,
  },
  info: { flex: 1, gap: 2, minHeight: 48, justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 12 },
});
