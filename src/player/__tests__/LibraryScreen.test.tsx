import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { LibraryScreen } from '../LibraryScreen';
import {
  getLibraryPermission,
  isMediaLibrarySupported,
  loadLibrary,
  requestLibraryPermission,
  saveLibrary,
  scanAudioLibrary,
} from '../library';
import type { Track } from '../track';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('../library', () => ({
  isMediaLibrarySupported: jest.fn(() => true),
  loadLibrary: jest.fn(async () => []),
  getLibraryPermission: jest.fn(async () => 'undetermined'),
  requestLibraryPermission: jest.fn(async () => 'granted'),
  scanAudioLibrary: jest.fn(async () => []),
  saveLibrary: jest.fn(async () => undefined),
}));

jest.mock('../PlayerProvider', () => ({
  usePlayer: () => ({
    currentTrack: null,
    isPlaying: false,
    positionMs: 0,
    durationMs: 0,
    togglePlayPause: jest.fn(),
    next: jest.fn(),
    playTrack: jest.fn(),
  }),
}));

const mockCollections = { favorites: [] as string[], toggleFavorite: jest.fn() };

jest.mock('../CollectionsProvider', () => ({
  useCollections: () => mockCollections,
}));

jest.mock('@/theme/ThemeProvider', () => {
  const { getPalette } = jest.requireActual('@/theme/palette');
  return {
    useLainTheme: () => ({ palette: getPalette('dark'), setThemeMode: jest.fn() }),
  };
});

const libraryMock = {
  isMediaLibrarySupported: isMediaLibrarySupported as jest.Mock,
  loadLibrary: loadLibrary as jest.Mock,
  getLibraryPermission: getLibraryPermission as jest.Mock,
  requestLibraryPermission: requestLibraryPermission as jest.Mock,
  scanAudioLibrary: scanAudioLibrary as jest.Mock,
  saveLibrary: saveLibrary as jest.Mock,
};

const tracks: Track[] = [
  {
    id: 'a',
    title: 'Alpha Signal',
    artist: 'Unknown artist',
    album: 'Unknown album',
    durationMs: 61_000,
    filename: 'Alpha_Signal.mp3',
  },
  {
    id: 'b',
    title: 'Beta Rain',
    artist: 'Unknown artist',
    album: 'Unknown album',
    durationMs: 125_000,
    filename: 'Beta_Rain.mp3',
  },
];

describe('LibraryScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCollections.favorites = [];
    libraryMock.isMediaLibrarySupported.mockReturnValue(true);
    libraryMock.loadLibrary.mockResolvedValue([]);
    libraryMock.getLibraryPermission.mockResolvedValue('undetermined');
    libraryMock.requestLibraryPermission.mockResolvedValue('granted');
    libraryMock.scanAudioLibrary.mockResolvedValue([]);
  });

  it('shows the empty state and scans the device on request', async () => {
    libraryMock.scanAudioLibrary.mockResolvedValueOnce(tracks);
    const rendered = await render(<LibraryScreen />);

    expect(await screen.findByText('No local audio yet.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Scan device audio' }));

    await waitFor(() => expect(libraryMock.saveLibrary).toHaveBeenCalledWith(tracks));
    expect(await screen.findByText('Alpha Signal')).toBeTruthy();
    await rendered.unmount();
  });

  it('explains that device audio is unavailable on web', async () => {
    libraryMock.isMediaLibrarySupported.mockReturnValue(false);
    const rendered = await render(<LibraryScreen />);

    expect(await screen.findByText('Device audio is not available on web.')).toBeTruthy();
    expect(screen.queryByText('No local audio yet.')).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Device audio scanning is not available on web' }),
    );
    expect(libraryMock.requestLibraryPermission).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('asks for permission and explains a denial', async () => {
    libraryMock.requestLibraryPermission.mockResolvedValueOnce('denied');
    const rendered = await render(<LibraryScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Scan device audio' }));

    expect(await screen.findByText(/Media library permission is needed/)).toBeTruthy();
    expect(libraryMock.scanAudioLibrary).not.toHaveBeenCalled();
    await rendered.unmount();
  });

  it('lists the stored library and filters it with search', async () => {
    libraryMock.loadLibrary.mockResolvedValueOnce(tracks);
    libraryMock.getLibraryPermission.mockResolvedValueOnce('granted');
    const rendered = await render(<LibraryScreen />);

    expect(await screen.findByText('Alpha Signal')).toBeTruthy();
    expect(screen.getByText('Beta Rain')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Search tracks'), 'beta');
    expect(screen.getByText('Beta Rain')).toBeTruthy();
    expect(screen.queryByText('Alpha Signal')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Search tracks'), 'zzz');
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    await rendered.unmount();
  });

  it('groups the list by album or artist', async () => {
    libraryMock.loadLibrary.mockResolvedValueOnce(tracks);
    const rendered = await render(<LibraryScreen />);
    await screen.findByText('Alpha Signal');

    await fireEvent.press(screen.getByRole('tab', { name: 'By album' }));
    expect(screen.getByText('UNKNOWN ALBUM')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'By artist' }));
    expect(screen.getByText('UNKNOWN ARTIST')).toBeTruthy();
    await rendered.unmount();
  });

  it('marks favorites and toggles them by stable id', async () => {
    mockCollections.favorites = ['a'];
    libraryMock.loadLibrary.mockResolvedValueOnce(tracks);
    const rendered = await render(<LibraryScreen />);
    await screen.findByText('Alpha Signal');

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Alpha Signal from favorites' }));
    expect(mockCollections.toggleFavorite).toHaveBeenCalledWith('a');

    await fireEvent.press(screen.getByRole('button', { name: 'Add Beta Rain to favorites' }));
    expect(mockCollections.toggleFavorite).toHaveBeenCalledWith('b');
    await rendered.unmount();
  });

  it('filters to favorites and explains an empty favorites list', async () => {
    mockCollections.favorites = ['b'];
    libraryMock.loadLibrary.mockResolvedValueOnce(tracks);
    const rendered = await render(<LibraryScreen />);
    await screen.findByText('Alpha Signal');

    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites' }));
    expect(screen.getByText('Beta Rain')).toBeTruthy();
    expect(screen.queryByText('Alpha Signal')).toBeNull();

    mockCollections.favorites = [];
    await fireEvent.press(screen.getByRole('tab', { name: 'All tracks' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites' }));
    expect(screen.getByText('No favorites yet. Tap the star on any track.')).toBeTruthy();
    await rendered.unmount();
  });

  it('explains favorites missing from the library without blaming a search', async () => {
    mockCollections.favorites = ['gone'];
    libraryMock.loadLibrary.mockResolvedValueOnce(tracks);
    const rendered = await render(<LibraryScreen />);
    await screen.findByText('Alpha Signal');

    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites' }));
    expect(
      screen.getByText('None of your favorites are in the library on this device.'),
    ).toBeTruthy();
    expect(screen.queryByText('No favorite matches the current search.')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Search tracks'), 'zzz');
    expect(screen.getByText('No favorite matches the current search.')).toBeTruthy();
    await rendered.unmount();
  });
});
