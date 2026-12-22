import { fireEvent, render, screen } from '@testing-library/react-native';

import { NowPlayingScreen } from '../NowPlayingScreen';
import { usePlayer } from '../PlayerProvider';
import type { Track } from '../track';

jest.mock('../PlayerProvider', () => ({
  usePlayer: jest.fn(),
}));

jest.mock('@/theme/ThemeProvider', () => {
  const { getPalette } = jest.requireActual('@/theme/palette');
  return {
    useLainTheme: () => ({ palette: getPalette('dark'), setThemeMode: jest.fn() }),
  };
});

const usePlayerMock = usePlayer as jest.Mock;

const track: Track = {
  id: 'a',
  title: 'Neon Rain',
  artist: 'Unknown artist',
  album: 'Unknown album',
  durationMs: 245_000,
  filename: 'Neon_Rain.mp3',
};

function playerState(overrides: Record<string, unknown> = {}) {
  return {
    currentTrack: track,
    isPlaying: false,
    positionMs: 65_000,
    durationMs: 245_000,
    playbackError: null,
    togglePlayPause: jest.fn(),
    next: jest.fn(),
    previous: jest.fn(),
    seekTo: jest.fn(),
    ...overrides,
  };
}

describe('NowPlayingScreen', () => {
  it('shows the real track details and transport controls', async () => {
    const state = playerState();
    usePlayerMock.mockReturnValue(state);
    const rendered = await render(<NowPlayingScreen />);

    expect(screen.getByText('Neon Rain')).toBeTruthy();
    expect(screen.getByText('Unknown artist')).toBeTruthy();
    expect(screen.getByText('Unknown album')).toBeTruthy();
    expect(screen.getByText('No album artwork available')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(state.togglePlayPause).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Next track' }));
    expect(state.next).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Previous track' }));
    expect(state.previous).toHaveBeenCalledTimes(1);
    await rendered.unmount();
  });

  it('seeks through the position control', async () => {
    const state = playerState();
    usePlayerMock.mockReturnValue(state);
    const rendered = await render(<NowPlayingScreen />);

    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });

    expect(state.seekTo).toHaveBeenCalledWith(75_000);
    await rendered.unmount();
  });

  it('shows a playback error and an empty state without a track', async () => {
    usePlayerMock.mockReturnValue(
      playerState({ currentTrack: null, durationMs: 0, playbackError: 'Cannot play "X".' }),
    );
    const rendered = await render(<NowPlayingScreen />);

    expect(screen.getByText('Pick a track from your library.')).toBeTruthy();
    expect(screen.getByText('Cannot play "X".')).toBeTruthy();
    await rendered.unmount();
  });

  it('renders inside a scroll container so large text and landscape do not clip', async () => {
    usePlayerMock.mockReturnValue(playerState());
    const rendered = await render(<NowPlayingScreen />);

    expect(screen.getByTestId('now-playing-scroll')).toBeTruthy();
    await rendered.unmount();
  });
});
