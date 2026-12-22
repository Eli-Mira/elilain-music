import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlayerButton } from '@/components/PlayerButton';
import { useLainTheme } from '@/theme/ThemeProvider';

import { artworkSize } from './layout';
import { usePlayer } from './PlayerProvider';
import { SeekBar } from './SeekBar';
import { formatDuration } from './track';

export function NowPlayingScreen() {
  const { palette } = useLainTheme();
  const { width, height } = useWindowDimensions();
  const artSize = artworkSize(width, height);
  const {
    currentTrack,
    isPlaying,
    positionMs,
    durationMs,
    playbackError,
    togglePlayPause,
    next,
    previous,
    seekTo,
  } = usePlayer();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.backgroundTop }]}>
      {/* Scrollable so dynamic type and landscape never clip the controls. */}
      <ScrollView
        testID="now-playing-scroll"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.eyebrow, { color: palette.signal }]}>NOW PLAYING</Text>

        <View
          accessible
          accessibilityLabel={
            currentTrack === null ? 'No track selected' : `Now playing ${currentTrack.title}`
          }
          style={[
            styles.artwork,
            {
              width: artSize,
              height: artSize,
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Ionicons name="musical-notes" size={Math.round(artSize / 3.5)} color={palette.textFaint} />
          <Text style={[styles.artworkNote, { color: palette.textFaint }]}>
            {currentTrack === null ? 'No track selected' : 'No album artwork available'}
          </Text>
        </View>

        {currentTrack === null ? (
          <Text style={[styles.title, { color: palette.text }]}>
            Pick a track from your library.
          </Text>
        ) : (
          <View style={styles.meta}>
            <Text
              numberOfLines={2}
              accessibilityRole="header"
              style={[styles.title, { color: palette.text }]}
            >
              {currentTrack.title}
            </Text>
            <Text numberOfLines={1} style={[styles.subtitle, { color: palette.textDim }]}>
              {currentTrack.artist}
            </Text>
            <Text numberOfLines={1} style={[styles.subtitle, { color: palette.textFaint }]}>
              {currentTrack.album}
            </Text>
          </View>
        )}

        <View style={styles.seek}>
          <SeekBar positionMs={positionMs} durationMs={durationMs} onSeek={seekTo} />
          <View style={styles.times}>
            <Text style={[styles.time, { color: palette.textDim }]}>
              {formatDuration(positionMs)}
            </Text>
            <Text style={[styles.time, { color: palette.textDim }]}>
              {formatDuration(durationMs)}
            </Text>
          </View>
        </View>

        {playbackError !== null && (
          <Text accessibilityRole="alert" style={[styles.error, { color: palette.err }]}>
            {playbackError}
          </Text>
        )}

        <View style={styles.controls}>
          <PlayerButton label="Previous track" icon="play-skip-back" onPress={previous} />
          <PlayerButton
            label={isPlaying ? 'Pause' : 'Play'}
            icon={isPlaying ? 'pause' : 'play'}
            onPress={togglePlayPause}
            large
          />
          <PlayerButton label="Next track" icon="play-skip-forward" onPress={next} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1, padding: 24, gap: 20, justifyContent: 'center' },
  eyebrow: { fontSize: 12, fontFamily: 'monospace', letterSpacing: 1.5 },
  artwork: {
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
  artworkNote: { fontSize: 12, textAlign: 'center' },
  meta: { gap: 6 },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '600' },
  subtitle: { fontSize: 16 },
  seek: { gap: 4 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontSize: 12, fontFamily: 'monospace' },
  error: { fontSize: 14 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
});
