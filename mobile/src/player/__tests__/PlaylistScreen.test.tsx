import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { PlaylistScreen } from '../PlaylistScreen';
import type { Playlist } from '../collections';
import type { Track } from '../track';

const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockPlayTrack = jest.fn();
const mockCollections = {
  playlists: [] as Playlist[],
  createPlaylist: jest.fn(),
  renamePlaylist: jest.fn(),
  deletePlaylist: jest.fn(),
  addTrackToPlaylist: jest.fn(),
  removeTrackFromPlaylist: jest.fn(),
};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, canGoBack: mockCanGoBack }),
}));

jest.mock('../library', () => ({
  loadLibrary: jest.fn(async () => []),
}));

jest.mock('../PlayerProvider', () => ({
  usePlayer: () => ({ playTrack: mockPlayTrack }),
}));

jest.mock('../CollectionsProvider', () => ({
  useCollections: () => mockCollections,
}));

jest.mock('@/theme/ThemeProvider', () => {
  const { getPalette } = jest.requireActual('@/theme/palette');
  return {
    useLainTheme: () => ({ palette: getPalette('dark'), setThemeMode: jest.fn() }),
  };
});

const { loadLibrary } = jest.requireMock('../library') as { loadLibrary: jest.Mock };

const TRACKS: Track[] = ['a', 'b', 'c'].map((id) => ({
  id,
  title: `Track ${id}`,
  artist: 'Unknown artist',
  album: 'Unknown album',
  durationMs: 1000,
  filename: `${id}.mp3`,
}));

const PLAYLIST: Playlist = { id: 'playlist-1', name: 'Night drive', trackIds: ['b', 'gone', 'a'] };

describe('PlaylistScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loadLibrary.mockResolvedValue(TRACKS);
    mockCollections.playlists = [];
    mockCanGoBack.mockReturnValue(true);
  });

  it('shows the empty state and creates a playlist by name', async () => {
    const rendered = await render(<PlaylistScreen />);
    expect(screen.getByText(/No playlists yet/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('New playlist name'), 'Mix');
    await fireEvent.press(screen.getByRole('button', { name: 'Create playlist' }));

    expect(mockCollections.createPlaylist).toHaveBeenCalledWith('Mix');
    expect(screen.getByLabelText('New playlist name').props.value).toBe('');
    await rendered.unmount();
  });

  it('refuses a duplicate playlist name and keeps the input for correction', async () => {
    mockCollections.playlists = [{ id: 'playlist-1', name: 'Mix', trackIds: [] }];
    const rendered = await render(<PlaylistScreen />);

    await fireEvent.changeText(screen.getByLabelText('New playlist name'), ' mix ');
    await fireEvent.press(screen.getByRole('button', { name: 'Create playlist' }));

    expect(mockCollections.createPlaylist).not.toHaveBeenCalled();
    expect(screen.getByText('A playlist with that name already exists.')).toBeTruthy();
    expect(screen.getByLabelText('New playlist name').props.value).toBe(' mix ');
    await rendered.unmount();
  });

  it('expands a playlist and plays its resolvable tracks in order', async () => {
    mockCollections.playlists = [PLAYLIST];
    const rendered = await render(<PlaylistScreen />);
    await screen.findByText('Night drive');

    await fireEvent.press(screen.getByRole('button', { name: /Night drive, 3 tracks/ }));
    expect(screen.getByText('Track b')).toBeTruthy();
    expect(screen.getByText(/1 track is no longer in the library/)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Play Night drive' }));

    expect(mockPlayTrack).toHaveBeenCalledWith([TRACKS[1], TRACKS[0]], 0);
    expect(mockBack).toHaveBeenCalled();
    await rendered.unmount();
  });

  it('disables play for a playlist with no resolvable tracks', async () => {
    mockCollections.playlists = [{ id: 'p', name: 'Empty', trackIds: ['gone'] }];
    const rendered = await render(<PlaylistScreen />);

    const play = await screen.findByRole('button', { name: 'Play Empty' });
    expect(play.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(play);
    expect(mockPlayTrack).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('adds and removes tracks by stable id', async () => {
    mockCollections.playlists = [PLAYLIST];
    const rendered = await render(<PlaylistScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Night drive, 3 tracks/ }));

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Track b from Night drive' }));
    expect(mockCollections.removeTrackFromPlaylist).toHaveBeenCalledWith('playlist-1', 'b');

    await fireEvent.changeText(screen.getByLabelText('Search library to add'), 'c');
    await fireEvent.press(screen.getByRole('button', { name: 'Add Track c to Night drive' }));
    expect(mockCollections.addTrackToPlaylist).toHaveBeenCalledWith('playlist-1', 'c');
    await rendered.unmount();
  });

  it('caps the add-track picker and asks for a narrower search', async () => {
    const many: Track[] = Array.from({ length: 60 }, (_, index) => ({
      id: `t${index}`,
      title: `Track t${index}`,
      artist: 'Unknown artist',
      album: 'Unknown album',
      durationMs: 1000,
      filename: `t${index}.mp3`,
    }));
    loadLibrary.mockResolvedValueOnce(many);
    mockCollections.playlists = [{ id: 'p', name: 'Mix', trackIds: [] }];
    const rendered = await render(<PlaylistScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Mix, 0 tracks/ }));

    expect(await screen.findAllByRole('button', { name: /^Add Track t/ })).toHaveLength(50);
    expect(screen.getByText(/Showing the first 50 of 60 matches/)).toBeTruthy();
    await rendered.unmount();
  });

  it('renames and deletes with a destructive confirmation', async () => {
    mockCollections.playlists = [
      PLAYLIST,
      { id: 'playlist-2', name: 'Dawn', trackIds: [] },
    ];
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const rendered = await render(<PlaylistScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: /Night drive, 3 tracks/ }));

    await fireEvent.changeText(screen.getByLabelText('Playlist name'), 'Dawn drive');
    await fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(mockCollections.renamePlaylist).toHaveBeenCalledWith('playlist-1', 'Dawn drive');

    // A rename onto another playlist's name is refused with a message.
    await fireEvent.changeText(screen.getByLabelText('Playlist name'), 'dawn');
    await fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(mockCollections.renamePlaylist).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Another playlist already uses that name.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Night drive' }));
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
    buttons.find((button) => button.text === 'Delete')?.onPress?.();
    expect(mockCollections.deletePlaylist).toHaveBeenCalledWith('playlist-1');
    alert.mockRestore();
    await rendered.unmount();
  });

  it('explains a library read failure instead of hiding it', async () => {
    loadLibrary.mockRejectedValueOnce(new Error('unreadable'));
    const rendered = await render(<PlaylistScreen />);

    expect(await screen.findByText(/Could not read the local library/)).toBeTruthy();
    await rendered.unmount();
  });
});
