import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLainTheme } from '@/theme/ThemeProvider';

import { useCollections } from './CollectionsProvider';
import {
  getLibraryPermission,
  isMediaLibrarySupported,
  loadLibrary,
  requestLibraryPermission,
  saveLibrary,
  scanAudioLibrary,
  type LibraryPermission,
} from './library';
import { NowPlayingBar } from './NowPlayingBar';
import { usePlayer } from './PlayerProvider';
import {
  formatDuration,
  groupByAlbum,
  groupByArtist,
  searchTracks,
  type Track,
  type TrackGroup,
} from './track';

type GroupMode = 'none' | 'favorites' | 'album' | 'artist';

interface Section {
  readonly title: string;
  readonly data: readonly Track[];
}

function toSections(groups: readonly TrackGroup[], hideTitles: boolean): Section[] {
  return groups.map((group) => ({ title: hideTitles ? '' : group.title, data: group.tracks }));
}

export function LibraryScreen() {
  const { palette } = useLainTheme();
  const router = useRouter();
  const { playTrack } = usePlayer();
  const { favorites, toggleFavorite } = useCollections();
  const [permission, setPermission] = useState<LibraryPermission>('undetermined');
  const mediaSupported = isMediaLibrarySupported();
  const [tracks, setTracks] = useState<readonly Track[]>([]);
  const [query, setQuery] = useState('');
  const [groupMode, setGroupMode] = useState<GroupMode>('none');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadLibrary(),
      mediaSupported ? getLibraryPermission() : Promise.resolve<LibraryPermission>('unsupported'),
    ])
      .then(([stored, current]) => {
        if (!active) {
          return;
        }
        setTracks(stored);
        setPermission(current);
      })
      .catch(() => {
        if (active) {
          setError('Could not load the local library.');
        }
      });
    return () => {
      active = false;
    };
  }, [mediaSupported]);

  const handleScan = useCallback(async () => {
    if (!mediaSupported) {
      setError('Scanning device audio is not available in the web app.');
      return;
    }
    setScanning(true);
    setError('');
    try {
      const current =
        permission === 'granted' ? permission : await requestLibraryPermission();
      setPermission(current);
      if (current !== 'granted') {
        setError('Media library permission is needed to find audio on this device.');
        return;
      }
      const scanned = await scanAudioLibrary();
      await saveLibrary(scanned);
      setTracks(scanned);
    } catch {
      setError('Scanning failed. Try again.');
    } finally {
      setScanning(false);
    }
  }, [mediaSupported, permission]);

  const sorted = useMemo(
    () => [...tracks].sort((a, b) => a.title.localeCompare(b.title)),
    [tracks],
  );
  const searched = useMemo(() => searchTracks(sorted, query), [sorted, query]);
  const visible = useMemo(
    () =>
      groupMode === 'favorites'
        ? searched.filter((track) => favorites.includes(track.id))
        : searched,
    [searched, groupMode, favorites],
  );

  const sections = useMemo<Section[]>(() => {
    if (groupMode === 'album') {
      return toSections(groupByAlbum(visible), false);
    }
    if (groupMode === 'artist') {
      return toSections(groupByArtist(visible), false);
    }
    return toSections([{ title: '', tracks: visible }], true);
  }, [visible, groupMode]);

  const playVisible = useCallback(
    (track: Track) => {
      const index = visible.findIndex((candidate) => candidate.id === track.id);
      if (index >= 0) {
        void playTrack(visible, index);
      }
    },
    [playTrack, visible],
  );

  const renderTrack = useCallback(
    ({ item }: { item: Track }) => {
      const favorite = favorites.includes(item.id);
      return (
        <View style={[styles.row, { borderBottomColor: palette.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Play ${item.title} by ${item.artist}`}
            accessibilityHint={`${formatDuration(item.durationMs)} long`}
            onPress={() => playVisible(item)}
            style={({ pressed }) => [
              styles.rowMain,
              { backgroundColor: pressed ? palette.surfaceAlt : 'transparent' },
            ]}
          >
            <View style={styles.rowText}>
              <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.text }]}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={[styles.rowMeta, { color: palette.textDim }]}>
                {item.artist} · {item.album}
              </Text>
            </View>
            <Text style={[styles.rowDuration, { color: palette.textFaint }]}>
              {formatDuration(item.durationMs)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              favorite ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`
            }
            accessibilityState={{ selected: favorite }}
            hitSlop={4}
            onPress={() => toggleFavorite(item.id)}
            style={styles.favoriteButton}
          >
            <Ionicons
              name={favorite ? 'star' : 'star-outline'}
              size={22}
              color={favorite ? palette.accent : palette.textFaint}
            />
          </Pressable>
        </View>
      );
    },
    [favorites, palette, playVisible, toggleFavorite],
  );

  const hasTracks = tracks.length > 0;
  const hasQuery = query.trim() !== '';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.backgroundTop }]}
      edges={['top', 'left', 'right']}
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.eyebrow, { color: palette.signal }]}>LOCAL / LIBRARY</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
            Player
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open playlists"
            onPress={() => router.push('/playlists')}
            style={({ pressed }) => [
              styles.scanButton,
              {
                backgroundColor: palette.surfaceAlt,
                borderColor: palette.borderStrong,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name="list" size={20} color={palette.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mediaSupported
                ? hasTracks
                  ? 'Rescan device audio'
                  : 'Scan device audio'
                : 'Device audio scanning is not available on web'
            }
            accessibilityState={{ disabled: scanning || !mediaSupported }}
            disabled={scanning || !mediaSupported}
            onPress={() => void handleScan()}
            style={({ pressed }) => [
              styles.scanButton,
              {
                backgroundColor: palette.surfaceAlt,
                borderColor: palette.borderStrong,
                opacity: !mediaSupported ? 0.5 : scanning ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
          >
            {scanning ? (
              <ActivityIndicator color={palette.accent} />
            ) : (
              <Ionicons name="refresh" size={20} color={palette.text} />
            )}
            <Text style={[styles.scanLabel, { color: palette.text }]}>
              {!mediaSupported ? 'Scan unavailable' : hasTracks ? 'Rescan' : 'Scan device'}
            </Text>
          </Pressable>
        </View>
      </View>

      <TextInput
        accessibilityLabel="Search tracks"
        value={query}
        onChangeText={setQuery}
        placeholder="Search title, artist, album…"
        placeholderTextColor={palette.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.search,
          {
            color: palette.text,
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      />

      <View style={styles.groupRow} accessibilityRole="tablist">
        {(['none', 'favorites', 'album', 'artist'] as const).map((mode) => {
          const selected = groupMode === mode;
          const label =
            mode === 'none'
              ? 'All tracks'
              : mode === 'favorites'
                ? 'Favorites'
                : mode === 'album'
                  ? 'By album'
                  : 'By artist';
          return (
            <Pressable
              key={mode}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => setGroupMode(mode)}
              style={[
                styles.groupChip,
                {
                  backgroundColor: selected ? palette.accent : palette.surface,
                  borderColor: selected ? palette.accent : palette.border,
                },
              ]}
            >
              <Text style={{ color: selected ? palette.accentText : palette.textDim, fontSize: 13 }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error !== '' && (
        <Text accessibilityRole="alert" style={[styles.message, { color: palette.err }]}>
          {error}
        </Text>
      )}

      {permission === 'denied' && !hasTracks && (
        <Text style={[styles.message, { color: palette.textDim }]}>
          Media access is blocked. Allow audio access for EliLain in your device settings, then
          scan again.
        </Text>
      )}

      {permission === 'unsupported' && (
        <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            Device audio is not available on web.
          </Text>
          <Text style={[styles.message, { color: palette.textDim }]}>
            A browser cannot scan this phone&apos;s media library. The downloader and settings
            still work here; install the native app to play local audio.
          </Text>
        </View>
      )}

      {!hasTracks && permission !== 'denied' && permission !== 'unsupported' && !scanning && (
        <View style={[styles.emptyCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>No local audio yet.</Text>
          <Text style={[styles.message, { color: palette.textDim }]}>
            Scan this device to index the music already on it. Nothing leaves the phone.
          </Text>
        </View>
      )}

      {hasTracks && visible.length === 0 && (
        <Text style={[styles.message, { color: palette.textDim }]}>
          {groupMode === 'favorites'
            ? favorites.length === 0
              ? 'No favorites yet. Tap the star on any track.'
              : hasQuery
                ? 'No favorite matches the current search.'
                : 'None of your favorites are in the library on this device.'
            : `Nothing matches “${query}”.`}
        </Text>
      )}

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderTrack}
        renderSectionHeader={({ section }) =>
          section.title === '' ? null : (
            <Text style={[styles.sectionHeader, { color: palette.signal, backgroundColor: palette.backgroundTop }]}>
              {section.title.toUpperCase()}
            </Text>
          )
        }
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />

      <NowPlayingBar onOpen={() => router.push('/now-playing')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 12,
  },
  // The actions wrap under the title on narrow phones instead of squeezing
  // "Player" into two lines.
  headerText: { gap: 4, flexGrow: 1, flexShrink: 1, minWidth: 160 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0, marginLeft: 'auto' },
  eyebrow: { fontSize: 12, fontFamily: 'monospace', letterSpacing: 1.5 },
  title: { fontSize: 32, lineHeight: 40, fontWeight: '600' },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
  },
  scanLabel: { fontSize: 14, fontWeight: '600' },
  search: {
    minHeight: 48,
    marginHorizontal: 24,
    marginBottom: 12,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  groupRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 24, marginBottom: 12 },
  groupChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
  message: { paddingHorizontal: 24, fontSize: 14, lineHeight: 21 },
  emptyCard: {
    marginHorizontal: 24,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  emptyTitle: { fontSize: 18, fontWeight: '600', paddingHorizontal: 8 },
  listContent: { paddingHorizontal: 24, paddingBottom: 8 },
  sectionHeader: { fontSize: 12, letterSpacing: 1.2, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingLeft: 4,
  },
  favoriteButton: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowMeta: { fontSize: 13 },
  rowDuration: { fontSize: 12, fontFamily: 'monospace' },
});
