import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/ActionButton';
import { Screen } from '@/components/Screen';
import { useLainTheme } from '@/theme/ThemeProvider';

import { useCollections } from './CollectionsProvider';
import {
  isPlaylistNameTaken,
  MAX_PLAYLISTS,
  resolvePlaylistTracks,
  sanitizePlaylistName,
  type Playlist,
} from './collections';
import { loadLibrary } from './library';
import { usePlayer } from './PlayerProvider';
import { searchTracks, type Track } from './track';

function trackCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'track' : 'tracks'}`;
}

/** The picker lives inside the screen's ScrollView, so it is capped instead of virtualized. */
const PICKER_RESULT_LIMIT = 50;

/**
 * Playlist management: create, rename, delete, add/remove tracks by stable
 * asset id, and play a playlist as an ordered queue.
 */
export function PlaylistScreen() {
  const { palette } = useLainTheme();
  const router = useRouter();
  const { playTrack } = usePlayer();
  const {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
  } = useCollections();

  const [library, setLibrary] = useState<readonly Track[]>([]);
  const [libraryError, setLibraryError] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newNameError, setNewNameError] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState('');
  const [pickerQuery, setPickerQuery] = useState('');

  useEffect(() => {
    let active = true;
    void loadLibrary()
      .then((tracks) => {
        if (active) {
          setLibrary(tracks);
        }
      })
      .catch(() => {
        if (active) {
          setLibraryError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const expanded = useMemo(
    () => playlists.find((playlist) => playlist.id === expandedId) ?? null,
    [playlists, expandedId],
  );

  const expandedTracks = useMemo(
    () => (expanded === null ? [] : resolvePlaylistTracks(expanded, library)),
    [expanded, library],
  );

  const missingCount = expanded === null ? 0 : expanded.trackIds.length - expandedTracks.length;

  const pickerMatches = useMemo(() => {
    if (expanded === null) {
      return [];
    }
    const inPlaylist = new Set(expanded.trackIds);
    return searchTracks(library, pickerQuery).filter((track) => !inPlaylist.has(track.id));
  }, [expanded, library, pickerQuery]);

  const pickerTracks = useMemo(
    () => pickerMatches.slice(0, PICKER_RESULT_LIMIT),
    [pickerMatches],
  );

  const toggleExpanded = useCallback((playlist: Playlist) => {
    setExpandedId((current) => (current === playlist.id ? null : playlist.id));
    setRenameDraft(playlist.name);
    setRenameError('');
    setPickerQuery('');
  }, []);

  const playPlaylist = useCallback(
    (playlist: Playlist) => {
      const tracks = resolvePlaylistTracks(playlist, library);
      if (tracks.length === 0) {
        return;
      }
      void playTrack(tracks, 0);
      if (router.canGoBack()) {
        router.back();
      }
    },
    [library, playTrack, router],
  );

  const confirmDelete = useCallback(
    (playlist: Playlist) => {
      Alert.alert(
        'Delete playlist?',
        `"${playlist.name}" will be removed. The tracks stay on your device.`,
        [
          { text: 'Keep', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              deletePlaylist(playlist.id);
              setExpandedId((current) => (current === playlist.id ? null : current));
            },
          },
        ],
      );
    },
    [deletePlaylist],
  );

  const handleCreate = () => {
    if (playlists.length >= MAX_PLAYLISTS) {
      setNewNameError(`You can keep at most ${MAX_PLAYLISTS} playlists.`);
      return;
    }
    if (isPlaylistNameTaken(playlists, newName)) {
      setNewNameError('A playlist with that name already exists.');
      return;
    }
    createPlaylist(newName);
    // Only clear the field once the playlist was actually created.
    setNewName('');
    setNewNameError('');
  };

  const handleRename = (playlist: Playlist) => {
    const clean = sanitizePlaylistName(renameDraft);
    if (clean === '') {
      return;
    }
    if (isPlaylistNameTaken(playlists, clean, playlist.id)) {
      setRenameError('Another playlist already uses that name.');
      return;
    }
    renamePlaylist(playlist.id, clean);
    setRenameDraft(clean);
    setRenameError('');
  };

  return (
    <Screen eyebrow="LOCAL / COLLECTIONS" title="Playlists">
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>New playlist</Text>
        <TextInput
          accessibilityLabel="New playlist name"
          value={newName}
          onChangeText={(value) => {
            setNewName(value);
            setNewNameError('');
          }}
          placeholder="Night drive"
          placeholderTextColor={palette.textFaint}
          maxLength={60}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceAlt,
              borderColor: palette.border,
            },
          ]}
        />
        {newNameError !== '' && (
          <Text accessibilityRole="alert" style={[styles.help, { color: palette.err }]}>
            {newNameError}
          </Text>
        )}
        <ActionButton
          label="Create playlist"
          onPress={handleCreate}
          disabled={newName.trim() === ''}
        />
      </View>

      {playlists.length === 0 && (
        <Text style={[styles.help, { color: palette.textDim }]}>
          No playlists yet. Create one above, then add tracks from your library.
        </Text>
      )}

      {libraryError && (
        <Text accessibilityRole="alert" style={[styles.help, { color: palette.err }]}>
          Could not read the local library. Rescan device audio in Player, then reopen this
          screen.
        </Text>
      )}

      {playlists.map((playlist) => {
        const isOpen = playlist.id === expandedId;
        const resolved = resolvePlaylistTracks(playlist, library);
        return (
          <View
            key={playlist.id}
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${playlist.name}, ${trackCountLabel(playlist.trackIds.length)}`}
              accessibilityState={{ expanded: isOpen }}
              onPress={() => toggleExpanded(playlist)}
              style={styles.playlistHeader}
            >
              <View style={styles.playlistHeaderText}>
                <Text numberOfLines={1} style={[styles.playlistName, { color: palette.text }]}>
                  {playlist.name}
                </Text>
                <Text style={[styles.meta, { color: palette.textDim }]}>
                  {trackCountLabel(playlist.trackIds.length)}
                </Text>
              </View>
              <Ionicons
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={palette.textDim}
              />
            </Pressable>

            <View style={styles.actions}>
              <ActionButton
                label={`Play ${playlist.name}`}
                onPress={() => playPlaylist(playlist)}
                disabled={resolved.length === 0}
              />
              <ActionButton
                label={`Delete ${playlist.name}`}
                onPress={() => confirmDelete(playlist)}
                secondary
              />
            </View>

            {isOpen && (
              <>
                <View style={styles.renameRow}>
                  <TextInput
                    accessibilityLabel="Playlist name"
                    value={renameDraft}
                    onChangeText={(value) => {
                      setRenameDraft(value);
                      setRenameError('');
                    }}
                    maxLength={60}
                    style={[
                      styles.input,
                      styles.renameInput,
                      {
                        color: palette.text,
                        backgroundColor: palette.surfaceAlt,
                        borderColor: palette.border,
                      },
                    ]}
                  />
                  <ActionButton
                    label="Save name"
                    onPress={() => handleRename(playlist)}
                    disabled={renameDraft.trim() === ''}
                    secondary
                  />
                </View>
                {renameError !== '' && (
                  <Text accessibilityRole="alert" style={[styles.help, { color: palette.err }]}>
                    {renameError}
                  </Text>
                )}

                {resolved.map((track) => (
                  <View key={track.id} style={[styles.trackRow, { borderBottomColor: palette.border }]}>
                    <Text numberOfLines={1} style={[styles.trackTitle, { color: palette.text }]}>
                      {track.title}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${track.title} from ${playlist.name}`}
                      onPress={() => removeTrackFromPlaylist(playlist.id, track.id)}
                      style={styles.iconButton}
                    >
                      <Ionicons name="remove-circle-outline" size={22} color={palette.textDim} />
                    </Pressable>
                  </View>
                ))}

                {missingCount > 0 && (
                  <Text style={[styles.help, { color: palette.warn }]}>
                    {missingCount} {missingCount === 1 ? 'track is' : 'tracks are'} no longer in the
                    library.
                  </Text>
                )}

                <Text style={[styles.fieldLabel, { color: palette.text }]}>Add tracks</Text>
                <TextInput
                  accessibilityLabel="Search library to add"
                  value={pickerQuery}
                  onChangeText={setPickerQuery}
                  placeholder="Search title, artist, album…"
                  placeholderTextColor={palette.textFaint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      color: palette.text,
                      backgroundColor: palette.surfaceAlt,
                      borderColor: palette.border,
                    },
                  ]}
                />
                {pickerMatches.length > PICKER_RESULT_LIMIT && (
                  <Text style={[styles.help, { color: palette.textDim }]}>
                    Showing the first {PICKER_RESULT_LIMIT} of {pickerMatches.length} matches.
                    Refine the search to narrow it.
                  </Text>
                )}
                {pickerTracks.map((track) => (
                  <View key={track.id} style={[styles.trackRow, { borderBottomColor: palette.border }]}>
                    <Text numberOfLines={1} style={[styles.trackTitle, { color: palette.text }]}>
                      {track.title}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${track.title} to ${playlist.name}`}
                      onPress={() => addTrackToPlaylist(playlist.id, track.id)}
                      style={styles.iconButton}
                    >
                      <Ionicons name="add-circle-outline" size={22} color={palette.accent} />
                    </Pressable>
                  </View>
                ))}
                {pickerTracks.length === 0 && (
                  <Text style={[styles.help, { color: palette.textDim }]}>
                    {library.length === 0
                      ? 'No tracks in the library yet. Scan your device audio in Player first.'
                      : 'Every matching track is already in this playlist.'}
                  </Text>
                )}
              </>
            )}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '600' },
  fieldLabel: { fontSize: 15, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  renameInput: { flex: 1 },
  playlistHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playlistHeaderText: { flex: 1, gap: 2 },
  playlistName: { fontSize: 18, fontWeight: '600' },
  meta: { fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trackRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  trackTitle: { flex: 1, fontSize: 15 },
  iconButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  help: { fontSize: 14, lineHeight: 21 },
});
