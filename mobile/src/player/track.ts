/**
 * Typed local-audio track model.
 *
 * Source: expo-media-library assets. That API exposes id, filename, duration
 * and media type only - it does not expose embedded audio tags or artwork, so
 * artist/album are honest "unknown" values instead of invented metadata.
 */
export interface Track {
  /** Stable media-library asset id; the identity used for dedupe. */
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly durationMs: number;
  readonly filename: string;
}

export const UNKNOWN_ARTIST = 'Unknown artist';
export const UNKNOWN_ALBUM = 'Unknown album';

export interface AudioAssetMetadata {
  readonly id: string;
  readonly filename: string | null;
  /** Duration in seconds, as reported by the media library. */
  readonly duration: number | null;
}

/** Turns a filename into a readable title without pretending to read tags. */
export function titleFromFilename(filename: string): string {
  const withoutExtension = filename.replace(/\.[a-z0-9]+$/i, '');
  const cleaned = withoutExtension.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned === '' ? filename : cleaned;
}

export function trackFromAsset(asset: AudioAssetMetadata): Track {
  const filename = asset.filename ?? '';
  const durationSeconds = asset.duration ?? 0;

  return {
    id: asset.id,
    title: filename === '' ? 'Untitled track' : titleFromFilename(filename),
    artist: UNKNOWN_ARTIST,
    album: UNKNOWN_ALBUM,
    durationMs: Math.max(0, Math.round(durationSeconds * 1000)),
    filename,
  };
}

/** Removes duplicate asset ids, keeping the first occurrence and its order. */
export function dedupeTracks(tracks: readonly Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const track of tracks) {
    if (!seen.has(track.id)) {
      seen.add(track.id);
      result.push(track);
    }
  }
  return result;
}

/** Case-insensitive substring search across title, artist, album and filename. */
export function searchTracks(tracks: readonly Track[], query: string): Track[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return [...tracks];
  }
  return tracks.filter((track) =>
    [track.title, track.artist, track.album, track.filename].some((value) =>
      value.toLowerCase().includes(needle),
    ),
  );
}

export interface TrackGroup {
  readonly title: string;
  readonly tracks: readonly Track[];
}

export function groupTracks(
  tracks: readonly Track[],
  keyOf: (track: Track) => string,
): TrackGroup[] {
  const groups = new Map<string, Track[]>();
  for (const track of tracks) {
    const key = keyOf(track);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, [track]);
    } else {
      existing.push(track);
    }
  }
  return [...groups.entries()]
    .map(([title, grouped]) => ({ title, tracks: grouped }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function groupByAlbum(tracks: readonly Track[]): TrackGroup[] {
  return groupTracks(tracks, (track) => track.album);
}

export function groupByArtist(tracks: readonly Track[]): TrackGroup[] {
  return groupTracks(tracks, (track) => track.artist);
}

/** `m:ss` (or `h:mm:ss`), matching the desktop player's duration text. */
export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const padded = `${seconds.toString().padStart(2, '0')}`;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${padded}`;
  }
  return `${minutes}:${padded}`;
}
