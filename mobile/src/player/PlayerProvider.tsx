import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { resolveTrackUri } from './library';
import {
  createQueue,
  currentTrack as trackAt,
  nextIndex,
  previousAction,
  type QueueSnapshot,
} from './queue';
import type { Track } from './track';

interface PlayerContextValue {
  readonly queue: readonly Track[];
  readonly currentTrack: Track | null;
  readonly isPlaying: boolean;
  readonly positionMs: number;
  readonly durationMs: number;
  readonly playbackError: string | null;
  /** Starts playback of `tracks[index]`; the queue is a snapshot, not a live search. */
  readonly playTrack: (tracks: readonly Track[], index: number) => Promise<void>;
  readonly togglePlayPause: () => void;
  readonly next: () => void;
  readonly previous: () => void;
  readonly seekTo: (positionMs: number) => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

export function PlayerProvider({ children }: { readonly children: ReactNode }) {
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const [queue, setQueue] = useState<QueueSnapshot | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const queueRef = useRef<QueueSnapshot | null>(null);
  const playRequest = useRef(0);

  queueRef.current = queue;

  useEffect(() => {
    // Keep playing while the phone is on silent and while the app is in the
    // background; exclusive focus is required for lock-screen controls.
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
      shouldPlayInBackground: true,
    }).catch(() => undefined);
  }, []);

  const playAt = useCallback(
    async (snapshot: QueueSnapshot, index: number) => {
      const track = snapshot.tracks[index];
      if (track === undefined) {
        return;
      }
      const token = ++playRequest.current;
      setPlaybackError(null);
      try {
        const uri = await resolveTrackUri(track.id);
        if (token !== playRequest.current) {
          return;
        }
        if (uri === null) {
          setPlaybackError(`Cannot open "${track.title}" on this device.`);
          return;
        }
        const nextQueue: QueueSnapshot = { tracks: snapshot.tracks, index };
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        player.replace({ uri });
        player.play();
        // Lock-screen / notification controls need the player registered as
        // the active media session with metadata for the current track.
        // Next/previous are deliberately not requested: expo-audio 58 only
        // implements them for `AudioPlaylist`, and `AudioPlayer` reports
        // `supportsNextTrack`/`supportsPreviousTrack` as false, so they would
        // never render. Seek controls do work on a single player.
        player.setActiveForLockScreen(
          true,
          { title: track.title, artist: track.artist, albumTitle: track.album },
          {
            showSeekForward: true,
            showSeekBackward: true,
          },
        );
      } catch {
        if (token === playRequest.current) {
          setPlaybackError(`Cannot play "${track.title}".`);
        }
      }
    },
    [player],
  );

  const playTrack = useCallback(
    async (tracks: readonly Track[], index: number) => {
      const snapshot = createQueue(tracks, index);
      if (snapshot === null) {
        return;
      }
      await playAt(snapshot, index);
    },
    [playAt],
  );

  const togglePlayPause = useCallback(() => {
    if (queueRef.current === null) {
      return;
    }
    if (status.playing) {
      player.pause();
    } else {
      player.play();
    }
  }, [player, status.playing]);

  const next = useCallback(() => {
    const snapshot = queueRef.current;
    if (snapshot === null) {
      return;
    }
    const index = nextIndex(snapshot);
    if (index !== null) {
      void playAt(snapshot, index);
    }
  }, [playAt]);

  const previous = useCallback(() => {
    const snapshot = queueRef.current;
    if (snapshot === null) {
      return;
    }
    const action = previousAction(snapshot, Math.round(status.currentTime * 1000));
    if (action.kind === 'restart') {
      void player.seekTo(0);
    } else {
      void playAt(snapshot, action.index);
    }
  }, [playAt, player, status.currentTime]);

  const seekTo = useCallback(
    (positionMs: number) => {
      if (queueRef.current === null) {
        return;
      }
      void player.seekTo(Math.max(0, positionMs) / 1000);
    },
    [player],
  );

  // End of media: advance to the next queued track, or stop at the end.
  const finishedHandled = useRef(false);
  useEffect(() => {
    if (!status.didJustFinish) {
      finishedHandled.current = false;
      return;
    }
    if (finishedHandled.current) {
      return;
    }
    finishedHandled.current = true;
    const snapshot = queueRef.current;
    if (snapshot === null) {
      return;
    }
    const index = nextIndex(snapshot);
    if (index === null) {
      player.pause();
      return;
    }
    void playAt(snapshot, index);
  }, [status.didJustFinish, playAt, player]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue: queue?.tracks ?? [],
      currentTrack: trackAt(queue),
      isPlaying: status.playing,
      positionMs: Math.round(status.currentTime * 1000),
      durationMs:
        status.duration > 0
          ? Math.round(status.duration * 1000)
          : (trackAt(queue)?.durationMs ?? 0),
      playbackError,
      playTrack,
      togglePlayPause,
      next,
      previous,
      seekTo,
    }),
    [
      queue,
      status.playing,
      status.currentTime,
      status.duration,
      playbackError,
      playTrack,
      togglePlayPause,
      next,
      previous,
      seekTo,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (context === undefined) {
    throw new Error('usePlayer must be used inside PlayerProvider');
  }
  return context;
}
