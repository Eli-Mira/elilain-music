import type { Track } from './track';

/** Immutable snapshot of the play queue; search changes never mutate it. */
export interface QueueSnapshot {
  readonly tracks: readonly Track[];
  readonly index: number;
}

/** After this position, "previous" restarts the track instead of going back. */
export const RESTART_THRESHOLD_MS = 3000;

export function createQueue(
  tracks: readonly Track[],
  startIndex: number,
): QueueSnapshot | null {
  if (tracks.length === 0 || !Number.isInteger(startIndex) || startIndex < 0 || startIndex >= tracks.length) {
    return null;
  }
  return { tracks: [...tracks], index: startIndex };
}

export function currentTrack(queue: QueueSnapshot | null): Track | null {
  if (queue === null) {
    return null;
  }
  return queue.tracks[queue.index] ?? null;
}

/** Index to play when the current track ends, or null at the end of the queue. */
export function nextIndex(queue: QueueSnapshot): number | null {
  const next = queue.index + 1;
  return next < queue.tracks.length ? next : null;
}

/** What "previous" does: restart past the threshold, otherwise step back. */
export function previousAction(
  queue: QueueSnapshot,
  positionMs: number,
): { readonly kind: 'restart' } | { readonly kind: 'index'; readonly index: number } {
  if (positionMs >= RESTART_THRESHOLD_MS || queue.index === 0) {
    return { kind: 'restart' };
  }
  return { kind: 'index', index: queue.index - 1 };
}
