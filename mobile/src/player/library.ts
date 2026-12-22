import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { dedupeTracks, trackFromAsset, type Track } from './track';

export const LIBRARY_STORAGE_KEY = '@elilain/library';

/**
 * `unsupported` is the web state: expo-media-library has no web module, so
 * the app must say so instead of pretending access was denied.
 */
export type LibraryPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** expo-media-library only ships native modules (no web implementation). */
export function isMediaLibrarySupported(): boolean {
  return Platform.OS !== 'web';
}

type MediaLibrary = typeof import('expo-media-library');

let mediaLibrary: MediaLibrary | null = null;

/**
 * Loads expo-media-library lazily. A top-level import would evaluate the
 * native module on web and crash the whole bundle before the UI can render
 * an "not available on web" state.
 *
 * `require` (not `import()`): Metro keeps it inside the function, while the
 * function guard keeps it from ever running on web. Jest also resolves it
 * synchronously, so the existing expo-media-library mocks keep working.
 */
function loadMediaLibrary(): MediaLibrary {
  mediaLibrary ??= require('expo-media-library') as MediaLibrary;
  return mediaLibrary;
}

function toPermission(response: { granted: boolean; canAskAgain?: boolean }): LibraryPermission {
  if (response.granted) {
    return 'granted';
  }
  return response.canAskAgain === false ? 'denied' : 'undetermined';
}

/** Read-only audio access; the app never writes to the media library. */
export async function getLibraryPermission(): Promise<LibraryPermission> {
  if (!isMediaLibrarySupported()) {
    return 'unsupported';
  }
  const { getPermissionsAsync } = loadMediaLibrary();
  return toPermission(await getPermissionsAsync(false, ['audio']));
}

export async function requestLibraryPermission(): Promise<LibraryPermission> {
  if (!isMediaLibrarySupported()) {
    return 'unsupported';
  }
  const { requestPermissionsAsync } = loadMediaLibrary();
  return toPermission(await requestPermissionsAsync(false, ['audio']));
}

/**
 * Scans every audio asset the media library exposes - the mobile media store
 * is already a recursive index of the device, so this is the recursive scan.
 * Results are deduped by stable asset id.
 */
export async function scanAudioLibrary(): Promise<Track[]> {
  if (!isMediaLibrarySupported()) {
    return [];
  }
  const { AssetField, MediaType, Query } = loadMediaLibrary();
  const assets = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
    .exeForMetadata();

  const tracks = assets
    .filter((asset) => asset.mediaType === MediaType.AUDIO)
    .map((asset) =>
      trackFromAsset({ id: asset.id, filename: asset.filename, duration: asset.duration }),
    );

  return dedupeTracks(tracks);
}

function isStoredTrack(value: unknown): value is Track {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id !== '' &&
    typeof candidate.title === 'string' &&
    typeof candidate.artist === 'string' &&
    typeof candidate.album === 'string' &&
    typeof candidate.durationMs === 'number' &&
    Number.isFinite(candidate.durationMs) &&
    typeof candidate.filename === 'string'
  );
}

/** Runtime-validates a stored library blob; anything malformed is dropped. */
export function parseStoredLibrary(raw: string | null): Track[] {
  if (raw === null) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) {
      return [];
    }
    return dedupeTracks(value.filter(isStoredTrack));
  } catch {
    return [];
  }
}

export async function loadLibrary(): Promise<Track[]> {
  return parseStoredLibrary(await AsyncStorage.getItem(LIBRARY_STORAGE_KEY));
}

export async function saveLibrary(tracks: readonly Track[]): Promise<void> {
  await AsyncStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(dedupeTracks(tracks)));
}

const uriCache = new Map<string, string>();

/**
 * Resolves the playable URI for an asset id on demand. Asset ids are stable,
 * but their file URIs are not guaranteed to survive an app restart, so only
 * ids are persisted and the URI is resolved (and cached in memory) when played.
 */
export async function resolveTrackUri(trackId: string): Promise<string | null> {
  if (!isMediaLibrarySupported()) {
    return null;
  }
  const cached = uriCache.get(trackId);
  if (cached !== undefined) {
    return cached;
  }
  try {
    const { Asset } = loadMediaLibrary();
    const uri = await new Asset(trackId).getUri();
    if (typeof uri !== 'string' || uri === '') {
      return null;
    }
    uriCache.set(trackId, uri);
    return uri;
  } catch {
    return null;
  }
}

export function clearUriCache(): void {
  uriCache.clear();
}
