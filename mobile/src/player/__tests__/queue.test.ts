import {
  RESTART_THRESHOLD_MS,
  createQueue,
  currentTrack,
  nextIndex,
  previousAction,
} from '../queue';
import type { Track } from '../track';

const tracks: Track[] = ['a', 'b', 'c'].map((id) => ({
  id,
  title: `Track ${id}`,
  artist: 'Unknown artist',
  album: 'Unknown album',
  durationMs: 1000,
  filename: `${id}.mp3`,
}));

describe('play queue', () => {
  it('creates an immutable snapshot at the requested index', () => {
    const queue = createQueue(tracks, 1);
    expect(queue).not.toBeNull();
    expect(currentTrack(queue)?.id).toBe('b');

    const laterTracks = [...tracks, { ...tracks[0]!, id: 'late' }];
    expect(laterTracks).toHaveLength(4);
    expect(queue?.tracks).toHaveLength(3);
    expect(queue?.tracks).not.toBe(tracks);
  });

  it('rejects empty queues and out-of-range starts', () => {
    expect(createQueue([], 0)).toBeNull();
    expect(createQueue(tracks, -1)).toBeNull();
    expect(createQueue(tracks, 3)).toBeNull();
    expect(createQueue(tracks, 1.5)).toBeNull();
  });

  it('advances until the end of the queue', () => {
    expect(nextIndex({ tracks, index: 0 })).toBe(1);
    expect(nextIndex({ tracks, index: 1 })).toBe(2);
    expect(nextIndex({ tracks, index: 2 })).toBeNull();
  });

  it('previous restarts after the threshold and steps back before it', () => {
    expect(previousAction({ tracks, index: 1 }, RESTART_THRESHOLD_MS)).toEqual({
      kind: 'restart',
    });
    expect(previousAction({ tracks, index: 1 }, RESTART_THRESHOLD_MS - 1)).toEqual({
      kind: 'index',
      index: 0,
    });
    expect(previousAction({ tracks, index: 0 }, 0)).toEqual({ kind: 'restart' });
  });
});
