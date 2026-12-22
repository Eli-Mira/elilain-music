import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  FAVORITES_STORAGE_KEY,
  MAX_PLAYLIST_NAME_LENGTH,
  PLAYLISTS_STORAGE_KEY,
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  loadFavorites,
  loadPlaylists,
  nextPlaylistId,
  parseStoredFavorites,
  parseStoredPlaylists,
  removeTrackFromPlaylist,
  renamePlaylist,
  resolvePlaylistTracks,
  saveFavorites,
  savePlaylists,
  toggleFavorite,
  type Playlist,
} from '../collections';
import type { Track } from '../track';

const TRACKS: Track[] = ['a', 'b', 'c'].map((id) => ({
  id,
  title: `Track ${id}`,
  artist: 'Unknown artist',
  album: 'Unknown album',
  durationMs: 1000,
  filename: `${id}.mp3`,
}));

const PLAYLIST: Playlist = { id: 'playlist-1', name: 'Night drive', trackIds: ['a'] };

describe('favorites', () => {
  it('toggles an id in and out while keeping order', () => {
    const first = toggleFavorite([], 'a');
    expect(first).toEqual(['a']);
    const second = toggleFavorite(first, 'b');
    expect(second).toEqual(['a', 'b']);
    expect(toggleFavorite(second, 'a')).toEqual(['b']);
  });

  it('parses only non-empty unique strings', () => {
    expect(parseStoredFavorites(JSON.stringify(['a', '', 'a', 3, 'b']))).toEqual(['a', 'b']);
    expect(parseStoredFavorites('not json')).toEqual([]);
    expect(parseStoredFavorites(null)).toEqual([]);
    expect(parseStoredFavorites(JSON.stringify({ a: 1 }))).toEqual([]);
  });

  it('round-trips through AsyncStorage', async () => {
    await saveFavorites(['a', 'b']);
    expect(await AsyncStorage.getItem(FAVORITES_STORAGE_KEY)).toBe(JSON.stringify(['a', 'b']));
    expect(await loadFavorites()).toEqual(['a', 'b']);
  });
});

describe('playlists', () => {
  it('parses stored playlists and drops malformed entries', () => {
    const raw = JSON.stringify([
      { id: 'playlist-1', name: 'Night drive', trackIds: ['a', 'a', 'b'] },
      { id: '', name: 'No id', trackIds: [] },
      { id: 'playlist-2', name: '', trackIds: [] },
      { id: 'playlist-3', name: 'Bad tracks', trackIds: ['a', 2] },
      { id: 'playlist-1', name: 'Duplicate id', trackIds: [] },
      'nope',
    ]);
    expect(parseStoredPlaylists(raw)).toEqual([
      { id: 'playlist-1', name: 'Night drive', trackIds: ['a', 'b'] },
    ]);
    expect(parseStoredPlaylists('{oops')).toEqual([]);
    expect(parseStoredPlaylists(null)).toEqual([]);
  });

  it('creates playlists with incrementing ids and trimmed names', () => {
    const once = createPlaylist([], '  Night   drive ');
    expect(once).toHaveLength(1);
    expect(once[0]).toMatchObject({ id: 'playlist-1', name: 'Night drive', trackIds: [] });

    const twice = createPlaylist(once, 'Morning');
    expect(twice[1]).toMatchObject({ id: 'playlist-2', name: 'Morning' });
    expect(nextPlaylistId(twice)).toBe('playlist-3');
  });

  it('refuses empty names and duplicate names', () => {
    const existing = createPlaylist([], 'Night drive');
    expect(createPlaylist(existing, '   ')).toEqual(existing);
    expect(createPlaylist(existing, 'night DRIVE')).toEqual(existing);
  });

  it('truncates a name to the maximum length', () => {
    const [created] = createPlaylist([], 'x'.repeat(MAX_PLAYLIST_NAME_LENGTH + 20));
    expect(created?.name).toHaveLength(MAX_PLAYLIST_NAME_LENGTH);
  });

  it('renames and deletes by id', () => {
    const renamed = renamePlaylist([PLAYLIST], 'playlist-1', 'Dawn drive');
    expect(renamed[0]?.name).toBe('Dawn drive');
    expect(renamePlaylist([PLAYLIST], 'playlist-1', '  ')).toEqual([PLAYLIST]);
    // Renaming onto another playlist's name is refused (case-insensitive).
    const other: Playlist = { id: 'playlist-2', name: 'Dawn', trackIds: [] };
    expect(renamePlaylist([PLAYLIST, other], 'playlist-2', 'night DRIVE')).toEqual([
      PLAYLIST,
      other,
    ]);
    // A playlist may keep its own name.
    expect(renamePlaylist([PLAYLIST], 'playlist-1', 'night drive')[0]?.name).toBe('night drive');
    expect(deletePlaylist([PLAYLIST], 'playlist-1')).toEqual([]);
    expect(deletePlaylist([PLAYLIST], 'missing')).toEqual([PLAYLIST]);
  });

  it('adds tracks without duplicates and removes them', () => {
    const added = addTrackToPlaylist([PLAYLIST], 'playlist-1', 'b');
    expect(added[0]?.trackIds).toEqual(['a', 'b']);
    expect(addTrackToPlaylist(added, 'playlist-1', 'b')).toEqual(added);
    expect(removeTrackFromPlaylist(added, 'playlist-1', 'a')[0]?.trackIds).toEqual(['b']);
  });

  it('resolves playlist ids to library tracks in playlist order, skipping missing ids', () => {
    const playlist: Playlist = { id: 'p', name: 'Mix', trackIds: ['c', 'gone', 'a'] };
    expect(resolvePlaylistTracks(playlist, TRACKS).map((track) => track.id)).toEqual(['c', 'a']);
  });

  it('round-trips through AsyncStorage', async () => {
    await savePlaylists([PLAYLIST]);
    expect(await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY)).toBe(JSON.stringify([PLAYLIST]));
    expect(await loadPlaylists()).toEqual([PLAYLIST]);
  });
});
