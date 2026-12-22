import {
  UNKNOWN_ALBUM,
  UNKNOWN_ARTIST,
  dedupeTracks,
  formatDuration,
  groupByAlbum,
  groupByArtist,
  searchTracks,
  titleFromFilename,
  trackFromAsset,
  type Track,
} from '../track';

const makeTrack = (overrides: Partial<Track> & Pick<Track, 'id'>): Track => ({
  title: `Track ${overrides.id}`,
  artist: UNKNOWN_ARTIST,
  album: UNKNOWN_ALBUM,
  durationMs: 60_000,
  filename: `${overrides.id}.mp3`,
  ...overrides,
});

describe('track model', () => {
  it('derives a readable title from a filename without pretending to read tags', () => {
    expect(titleFromFilename('01 - Blue_Hour.mp3')).toBe('01 - Blue Hour');
    expect(titleFromFilename('no-extension')).toBe('no-extension');
    expect(titleFromFilename('.mp3')).toBe('.mp3');
  });

  it('maps media-library metadata into a typed track', () => {
    expect(
      trackFromAsset({ id: 'asset-1', filename: 'Signal_Fade.flac', duration: 213.4 }),
    ).toEqual({
      id: 'asset-1',
      title: 'Signal Fade',
      artist: UNKNOWN_ARTIST,
      album: UNKNOWN_ALBUM,
      durationMs: 213_400,
      filename: 'Signal_Fade.flac',
    });
  });

  it('handles assets without a filename or duration', () => {
    const track = trackFromAsset({ id: 'asset-2', filename: null, duration: null });
    expect(track.title).toBe('Untitled track');
    expect(track.durationMs).toBe(0);
  });

  it('dedupes by stable asset id keeping the first occurrence', () => {
    const first = makeTrack({ id: 'a', title: 'First' });
    const duplicate = makeTrack({ id: 'a', title: 'Duplicate' });
    const other = makeTrack({ id: 'b' });

    expect(dedupeTracks([first, duplicate, other])).toEqual([first, other]);
  });

  it('searches case-insensitively across title, artist, album and filename', () => {
    const tracks = [
      makeTrack({ id: 'a', title: 'Neon Rain', artist: 'Lain', album: 'Wired' }),
      makeTrack({ id: 'b', title: 'Quiet Hours', artist: 'Mira', album: 'Static' }),
      makeTrack({ id: 'c', title: 'Other', filename: 'hidden-signal.mp3' }),
    ];

    expect(searchTracks(tracks, 'NEON').map((track) => track.id)).toEqual(['a']);
    expect(searchTracks(tracks, 'lain').map((track) => track.id)).toEqual(['a']);
    expect(searchTracks(tracks, 'static').map((track) => track.id)).toEqual(['b']);
    expect(searchTracks(tracks, 'signal').map((track) => track.id)).toEqual(['c']);
    expect(searchTracks(tracks, '   ').map((track) => track.id)).toEqual(['a', 'b', 'c']);
    expect(searchTracks(tracks, 'nothing')).toEqual([]);
  });

  it('groups by album and artist with sorted group titles', () => {
    const tracks = [
      makeTrack({ id: 'a', album: 'Beta', artist: 'Zed' }),
      makeTrack({ id: 'b', album: 'Alpha', artist: 'Amy' }),
      makeTrack({ id: 'c', album: 'Alpha', artist: 'Amy' }),
    ];

    expect(groupByAlbum(tracks).map((group) => [group.title, group.tracks.length])).toEqual([
      ['Alpha', 2],
      ['Beta', 1],
    ]);
    expect(groupByArtist(tracks).map((group) => group.title)).toEqual(['Amy', 'Zed']);
  });

  it('formats durations like the desktop player', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(59_999)).toBe('0:59');
    expect(formatDuration(60_000)).toBe('1:00');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
    expect(formatDuration(-5)).toBe('0:00');
  });
});
