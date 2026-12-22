import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Track } from './track';

export const FAVORITES_STORAGE_KEY = '@elilain/favorites';
export const PLAYLISTS_STORAGE_KEY = '@elilain/playlists';
export const MAX_PLAYLIST_NAME_LENGTH = 60;
export const MAX_PLAYLISTS = 50;

/** A user playlist references tracks by stable asset id, never by URI. */
export interface Playlist {
  readonly id: string;
  readonly name: string;
  readonly trackIds: readonly string[];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function uniqueStrings(values: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (isNonEmptyString(value) && !seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  }
  return result;
}

/** Runtime-validates the stored favorites blob; anything malformed is dropped. */
export function parseStoredFavorites(raw: string | null): string[] {
  if (raw === null) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? uniqueStrings(value) : [];
  } catch {
    return [];
  }
}

/** Runtime-validates stored playlists; invalid entries and duplicate ids are dropped. */
export function parseStoredPlaylists(raw: string | null): Playlist[] {
  if (raw === null) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) {
      return [];
    }
    const seen = new Set<string>();
    const playlists: Playlist[] = [];
    for (const entry of value) {
      if (typeof entry !== 'object' || entry === null) {
        continue;
      }
      const candidate = entry as Record<string, unknown>;
      const { id, name, trackIds } = candidate;
      if (
        !isNonEmptyString(id) ||
        seen.has(id) ||
        !isNonEmptyString(name) ||
        !Array.isArray(trackIds) ||
        !trackIds.every(isNonEmptyString)
      ) {
        continue;
      }
      seen.add(id);
      playlists.push({
        id,
        name: name.trim().slice(0, MAX_PLAYLIST_NAME_LENGTH),
        trackIds: uniqueStrings(trackIds),
      });
      if (playlists.length >= MAX_PLAYLISTS) {
        break;
      }
    }
    return playlists;
  } catch {
    return [];
  }
}

/** Adds the id when absent, removes it when present; order is preserved. */
export function toggleFavorite(favorites: readonly string[], trackId: string): string[] {
  return favorites.includes(trackId)
    ? favorites.filter((id) => id !== trackId)
    : [...favorites, trackId];
}

export function isFavorite(favorites: readonly string[], trackId: string): boolean {
  return favorites.includes(trackId);
}

/** Trims, collapses whitespace and truncates; returns '' for a blank name. */
export function sanitizePlaylistName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYLIST_NAME_LENGTH);
}

/** Deterministic id so persisted playlists stay readable and tests stay stable. */
export function nextPlaylistId(playlists: readonly Playlist[]): string {
  let highest = 0;
  for (const playlist of playlists) {
    const match = /^playlist-(\d+)$/.exec(playlist.id);
    if (match !== null) {
      highest = Math.max(highest, Number(match[1]));
    }
  }
  return `playlist-${highest + 1}`;
}

/**
 * True when a playlist already uses this name (case-insensitive).
 * `exceptId` lets a playlist keep its own name while renaming.
 */
export function isPlaylistNameTaken(
  playlists: readonly Playlist[],
  name: string,
  exceptId?: string,
): boolean {
  const clean = sanitizePlaylistName(name).toLowerCase();
  if (clean === '') {
    return false;
  }
  return playlists.some(
    (playlist) => playlist.id !== exceptId && playlist.name.toLowerCase() === clean,
  );
}

export function createPlaylist(playlists: readonly Playlist[], name: string): Playlist[] {
  const clean = sanitizePlaylistName(name);
  if (clean === '' || playlists.length >= MAX_PLAYLISTS) {
    return [...playlists];
  }
  if (isPlaylistNameTaken(playlists, clean)) {
    return [...playlists];
  }
  return [...playlists, { id: nextPlaylistId(playlists), name: clean, trackIds: [] }];
}

export function renamePlaylist(
  playlists: readonly Playlist[],
  playlistId: string,
  name: string,
): Playlist[] {
  const clean = sanitizePlaylistName(name);
  if (clean === '' || isPlaylistNameTaken(playlists, clean, playlistId)) {
    return [...playlists];
  }
  return playlists.map((playlist) =>
    playlist.id === playlistId ? { ...playlist, name: clean } : playlist,
  );
}

export function deletePlaylist(playlists: readonly Playlist[], playlistId: string): Playlist[] {
  return playlists.filter((playlist) => playlist.id !== playlistId);
}

export function addTrackToPlaylist(
  playlists: readonly Playlist[],
  playlistId: string,
  trackId: string,
): Playlist[] {
  return playlists.map((playlist) => {
    if (playlist.id !== playlistId || playlist.trackIds.includes(trackId)) {
      return playlist;
    }
    return { ...playlist, trackIds: [...playlist.trackIds, trackId] };
  });
}

export function removeTrackFromPlaylist(
  playlists: readonly Playlist[],
  playlistId: string,
  trackId: string,
): Playlist[] {
  return playlists.map((playlist) =>
    playlist.id === playlistId
      ? { ...playlist, trackIds: playlist.trackIds.filter((id) => id !== trackId) }
      : playlist,
  );
}

/**
 * Playlist ids resolved against the current library, in playlist order.
 * Ids whose files are gone are skipped rather than played as broken entries.
 */
export function resolvePlaylistTracks(playlist: Playlist, library: readonly Track[]): Track[] {
  const byId = new Map(library.map((track) => [track.id, track]));
  const tracks: Track[] = [];
  for (const id of playlist.trackIds) {
    const track = byId.get(id);
    if (track !== undefined) {
      tracks.push(track);
    }
  }
  return tracks;
}

export async function loadFavorites(): Promise<string[]> {
  return parseStoredFavorites(await AsyncStorage.getItem(FAVORITES_STORAGE_KEY));
}

export async function saveFavorites(favorites: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
}

export async function loadPlaylists(): Promise<Playlist[]> {
  return parseStoredPlaylists(await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY));
}

export async function savePlaylists(playlists: readonly Playlist[]): Promise<void> {
  await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
}
