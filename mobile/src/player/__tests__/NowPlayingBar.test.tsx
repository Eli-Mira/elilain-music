import { fireEvent, render, screen } from '@testing-library/react-native';

import { NowPlayingBar } from '../NowPlayingBar';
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
    togglePlayPause: jest.fn(),
    next: jest.fn(),
    ...overrides,
  };
}

describe('NowPlayingBar', () => {
  it('renders nothing without a current track', async () => {
    usePlayerMock.mockReturnValue(playerState({ currentTrack: null }));
    const onOpen = jest.fn();
    const rendered = await render(<NowPlayingBar onOpen={onOpen} />);
    expect(screen.queryByRole('button')).toBeNull();
    await rendered.unmount();
  });

  it('shows real track details and transport controls', async () => {
    const state = playerState();
    usePlayerMock.mockReturnValue(state);
    const onOpen = jest.fn();
    const rendered = await render(<NowPlayingBar onOpen={onOpen} />);

    expect(screen.getByText('Neon Rain')).toBeTruthy();
    expect(screen.getByText('Unknown artist · 1:05 / 4:05')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Play' }));
    expect(state.togglePlayPause).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Next track' }));
    expect(state.next).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: /Now playing Neon Rain/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    await rendered.unmount();
  });

  it('shows a pause control while playing', async () => {
    usePlayerMock.mockReturnValue(playerState({ isPlaying: true }));
    const rendered = await render(<NowPlayingBar onOpen={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    await rendered.unmount();
  });
});
