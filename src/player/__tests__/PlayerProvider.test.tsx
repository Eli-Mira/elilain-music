import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { PlayerProvider, usePlayer } from '../PlayerProvider';
import type { Track } from '../track';

jest.mock('expo-audio', () => {
  const player = {
    replace: jest.fn(),
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    setActiveForLockScreen: jest.fn(),
    updateLockScreenMetadata: jest.fn(),
    clearLockScreenControls: jest.fn(),
  };
  const status = {
    playing: false,
    currentTime: 0,
    duration: 0,
    didJustFinish: false,
  };
  return {
    useAudioPlayer: () => player,
    useAudioPlayerStatus: () => status,
    setAudioModeAsync: jest.fn(async () => undefined),
    __player: player,
    __status: status,
  };
});

jest.mock('../library', () => ({
  resolveTrackUri: jest.fn(async (id: string) => `file:///${id}.mp3`),
}));

const audio = jest.requireMock('expo-audio') as {
  __player: {
    replace: jest.Mock;
    play: jest.Mock;
    pause: jest.Mock;
    seekTo: jest.Mock;
    setActiveForLockScreen: jest.Mock;
    updateLockScreenMetadata: jest.Mock;
    clearLockScreenControls: jest.Mock;
  };
  __status: {
    playing: boolean;
    currentTime: number;
    duration: number;
    didJustFinish: boolean;
  };
  setAudioModeAsync: jest.Mock;
};

const { resolveTrackUri } = jest.requireMock('../library') as { resolveTrackUri: jest.Mock };

const TRACKS: Track[] = ['a', 'b', 'c'].map((id) => ({
  id,
  title: `Track ${id}`,
  artist: 'Unknown artist',
  album: 'Unknown album',
  durationMs: 120_000,
  filename: `${id}.mp3`,
}));

function Consumer() {
  const player = usePlayer();
  return (
    <>
      <Text>{`track:${player.currentTrack?.id ?? 'none'}`}</Text>
      <Text>{`playing:${player.isPlaying}`}</Text>
      <Text>{`position:${player.positionMs}`}</Text>
      <Text>{`duration:${player.durationMs}`}</Text>
      <Text>{`error:${player.playbackError ?? 'none'}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="play first" onPress={() => void player.playTrack(TRACKS, 0)}>
        <Text>play first</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="play second" onPress={() => void player.playTrack(TRACKS, 1)}>
        <Text>play second</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="toggle" onPress={player.togglePlayPause}>
        <Text>toggle</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="next" onPress={player.next}>
        <Text>next</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="previous" onPress={player.previous}>
        <Text>previous</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="seek" onPress={() => player.seekTo(30_000)}>
        <Text>seek</Text>
      </Pressable>
    </>
  );
}

async function renderPlayer() {
  const rendered = await render(
    <PlayerProvider>
      <Consumer />
    </PlayerProvider>,
  );
  return rendered;
}

describe('PlayerProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    audio.__status.playing = false;
    audio.__status.currentTime = 0;
    audio.__status.duration = 0;
    audio.__status.didJustFinish = false;
    resolveTrackUri.mockImplementation(async (id: string) => `file:///${id}.mp3`);
  });

  it('resolves the asset uri and starts playback', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    expect(resolveTrackUri).toHaveBeenCalledWith('a');
    expect(audio.__player.replace).toHaveBeenCalledWith({ uri: 'file:///a.mp3' });
    expect(audio.__player.play).toHaveBeenCalled();
    expect(screen.getByText('track:a')).toBeTruthy();
    await rendered.unmount();
  });

  it('reports an unresolvable track instead of playing it', async () => {
    resolveTrackUri.mockResolvedValueOnce(null);
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    expect(audio.__player.play).not.toHaveBeenCalled();
    expect(screen.getByText('error:Cannot open "Track a" on this device.')).toBeTruthy();
    await rendered.unmount();
  });

  it('toggles between play and pause', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    audio.__status.playing = true;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'toggle' }));
    expect(audio.__player.pause).toHaveBeenCalled();

    audio.__status.playing = false;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'toggle' }));
    expect(audio.__player.play).toHaveBeenCalledTimes(2);
    await rendered.unmount();
  });

  it('advances to the next track and stops at the end of the queue', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));
    await fireEvent.press(screen.getByRole('button', { name: 'next' }));

    await waitFor(() =>
      expect(audio.__player.replace).toHaveBeenLastCalledWith({ uri: 'file:///b.mp3' }),
    );
    expect(screen.getByText('track:b')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'next' }));
    await waitFor(() =>
      expect(audio.__player.replace).toHaveBeenLastCalledWith({ uri: 'file:///c.mp3' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'next' }));
    expect(audio.__player.replace).toHaveBeenCalledTimes(3);
    await rendered.unmount();
  });

  it('advances automatically when the current track ends', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    audio.__status.didJustFinish = true;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );

    await waitFor(() =>
      expect(audio.__player.replace).toHaveBeenLastCalledWith({ uri: 'file:///b.mp3' }),
    );
    expect(screen.getByText('track:b')).toBeTruthy();
    await rendered.unmount();
  });

  it('previous restarts a track after 3 seconds and steps back before it', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play second' }));

    audio.__status.currentTime = 5;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'previous' }));
    expect(audio.__player.seekTo).toHaveBeenCalledWith(0);

    audio.__status.currentTime = 1;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'previous' }));
    await waitFor(() =>
      expect(audio.__player.replace).toHaveBeenLastCalledWith({ uri: 'file:///a.mp3' }),
    );
    await rendered.unmount();
  });

  it('seeks in seconds and exposes position and duration in ms', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    await fireEvent.press(screen.getByRole('button', { name: 'seek' }));
    expect(audio.__player.seekTo).toHaveBeenCalledWith(30);

    audio.__status.currentTime = 12.5;
    audio.__status.duration = 90;
    await rendered.rerender(
      <PlayerProvider>
        <Consumer />
      </PlayerProvider>,
    );
    expect(screen.getByText('position:12500')).toBeTruthy();
    expect(screen.getByText('duration:90000')).toBeTruthy();
    await rendered.unmount();
  });

  it('configures background playback with exclusive interruption handling', async () => {
    const rendered = await renderPlayer();

    await waitFor(() =>
      expect(audio.setAudioModeAsync).toHaveBeenCalledWith({
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
        shouldPlayInBackground: true,
      }),
    );
    await rendered.unmount();
  });

  it('publishes lock-screen metadata and only the controls a single player supports', async () => {
    const rendered = await renderPlayer();
    await fireEvent.press(screen.getByRole('button', { name: 'play first' }));

    expect(audio.__player.setActiveForLockScreen).toHaveBeenCalledWith(
      true,
      { title: 'Track a', artist: 'Unknown artist', albumTitle: 'Unknown album' },
      {
        // expo-audio 58 only renders next/previous for AudioPlaylist; asking
        // for them on AudioPlayer would be a no-op.
        showSeekForward: true,
        showSeekBackward: true,
      },
    );

    await fireEvent.press(screen.getByRole('button', { name: 'next' }));
    await waitFor(() =>
      expect(audio.__player.setActiveForLockScreen).toHaveBeenLastCalledWith(
        true,
        { title: 'Track b', artist: 'Unknown artist', albumTitle: 'Unknown album' },
        expect.anything(),
      ),
    );
    await rendered.unmount();
  });
});
