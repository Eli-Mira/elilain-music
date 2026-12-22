import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import {
  Asset,
  Query,
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-media-library';

import {
  LIBRARY_STORAGE_KEY,
  clearUriCache,
  getLibraryPermission,
  loadLibrary,
  parseStoredLibrary,
  requestLibraryPermission,
  resolveTrackUri,
  saveLibrary,
  scanAudioLibrary,
} from '../library';

interface MockedMediaLibrary {
  readonly Query: jest.Mock;
  readonly Asset: jest.Mock;
  readonly getPermissionsAsync: jest.Mock;
  readonly requestPermissionsAsync: jest.Mock;
  readonly query: {
    readonly eq: jest.Mock;
    readonly exeForMetadata: jest.Mock;
  };
  readonly asset: { readonly getUri: jest.Mock };
}

jest.mock('expo-media-library', () => {
  const query = {
    eq: jest.fn(),
    exeForMetadata: jest.fn(async () => []),
  };
  query.eq.mockReturnValue(query);

  const asset = { getUri: jest.fn(async () => 'file:///music/track.mp3') };

  const AssetMock = jest.fn(() => asset);
  const QueryMock = jest.fn(() => query);

  return {
    Asset: AssetMock,
    Query: QueryMock,
    AssetField: { MEDIA_TYPE: 'mediaType' },
    MediaType: { AUDIO: 'audio' },
    getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  };
});

const mediaLibrary = {
  Query: Query as unknown as jest.Mock,
  Asset: Asset as unknown as jest.Mock,
  getPermissionsAsync: getPermissionsAsync as jest.Mock,
  requestPermissionsAsync: requestPermissionsAsync as jest.Mock,
  query: (Query as unknown as jest.Mock)() as MockedMediaLibrary['query'],
  asset: (Asset as unknown as jest.Mock)('asset-1') as MockedMediaLibrary['asset'],
};

describe('local audio library', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearUriCache();
    jest.clearAllMocks();
  });

  it('maps permission responses including a permanent denial', async () => {
    mediaLibrary.getPermissionsAsync.mockResolvedValueOnce({ granted: true });
    await expect(getLibraryPermission()).resolves.toBe('granted');

    mediaLibrary.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true });
    await expect(getLibraryPermission()).resolves.toBe('undetermined');

    mediaLibrary.getPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await expect(getLibraryPermission()).resolves.toBe('denied');
  });

  it('requests audio permission through the media library', async () => {
    mediaLibrary.requestPermissionsAsync.mockResolvedValueOnce({ granted: true });
    await expect(requestLibraryPermission()).resolves.toBe('granted');
    expect(mediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(false, ['audio']);
  });

  it('scans all audio assets and dedupes by asset id', async () => {
    mediaLibrary.query.exeForMetadata.mockResolvedValueOnce([
      { id: 'a', filename: 'One.mp3', duration: 10, mediaType: 'audio' },
      { id: 'b', filename: 'Two.flac', duration: 20.5, mediaType: 'audio' },
      { id: 'a', filename: 'One.mp3', duration: 10, mediaType: 'audio' },
      { id: 'img', filename: 'cover.jpg', duration: null, mediaType: 'image' },
    ]);

    const tracks = await scanAudioLibrary();

    expect(mediaLibrary.query.eq).toHaveBeenCalledWith('mediaType', 'audio');
    expect(tracks.map((track) => track.id)).toEqual(['a', 'b']);
    expect(tracks[1]?.durationMs).toBe(20_500);
  });

  it('persists and reloads the library with runtime validation', async () => {
    const tracks = [
      {
        id: 'a',
        title: 'One',
        artist: 'Unknown artist',
        album: 'Unknown album',
        durationMs: 10_000,
        filename: 'One.mp3',
      },
    ];
    await saveLibrary(tracks);
    await expect(loadLibrary()).resolves.toEqual(tracks);

    await AsyncStorage.setItem(
      LIBRARY_STORAGE_KEY,
      JSON.stringify([...tracks, { id: 42 }, null]),
    );
    await expect(loadLibrary()).resolves.toEqual(tracks);
  });

  it('returns an empty library for missing or corrupt storage', () => {
    expect(parseStoredLibrary(null)).toEqual([]);
    expect(parseStoredLibrary('not json')).toEqual([]);
    expect(parseStoredLibrary('{"id":"a"}')).toEqual([]);
  });

  it('resolves a playable uri once per asset and caches it', async () => {
    await expect(resolveTrackUri('asset-1')).resolves.toBe('file:///music/track.mp3');
    await expect(resolveTrackUri('asset-1')).resolves.toBe('file:///music/track.mp3');
    expect(mediaLibrary.Asset).toHaveBeenCalledTimes(1);
    expect(mediaLibrary.asset.getUri).toHaveBeenCalledTimes(1);
  });

  it('reports an unresolvable asset instead of throwing', async () => {
    mediaLibrary.asset.getUri.mockRejectedValueOnce(new Error('native failure'));
    await expect(resolveTrackUri('asset-1')).resolves.toBeNull();
  });

  it('reports unsupported on web instead of evaluating the native module', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');

    await expect(getLibraryPermission()).resolves.toBe('unsupported');
    await expect(requestLibraryPermission()).resolves.toBe('unsupported');
    await expect(scanAudioLibrary()).resolves.toEqual([]);
    await expect(resolveTrackUri('asset-1')).resolves.toBeNull();
    expect(mediaLibrary.getPermissionsAsync).not.toHaveBeenCalled();
    expect(mediaLibrary.Query).not.toHaveBeenCalled();
  });
});
