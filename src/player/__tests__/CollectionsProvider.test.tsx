import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { CollectionsProvider, useCollections } from '../CollectionsProvider';
import { FAVORITES_STORAGE_KEY, PLAYLISTS_STORAGE_KEY } from '../collections';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function Consumer() {
  const collections = useCollections();
  return (
    <>
      <Text>{`hydrated:${collections.isHydrated}`}</Text>
      <Text>{`favorites:${collections.favorites.join(',')}`}</Text>
      <Text>{`playlists:${collections.playlists
        .map((playlist) => `${playlist.name}(${playlist.trackIds.join('|')})`)
        .join(';')}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="favorite a" onPress={() => collections.toggleFavorite('a')}>
        <Text>favorite a</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="create mix" onPress={() => collections.createPlaylist('Mix')}>
        <Text>create mix</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="add b"
        onPress={() => collections.addTrackToPlaylist('playlist-1', 'b')}
      >
        <Text>add b</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="remove a"
        onPress={() => collections.removeTrackFromPlaylist('playlist-1', 'a')}
      >
        <Text>remove a</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="rename mix"
        onPress={() => collections.renamePlaylist('playlist-1', 'Dawn')}
      >
        <Text>rename mix</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="delete mix"
        onPress={() => collections.deletePlaylist('playlist-1')}
      >
        <Text>delete mix</Text>
      </Pressable>
    </>
  );
}

async function renderCollections() {
  return render(
    <CollectionsProvider>
      <Consumer />
    </CollectionsProvider>,
  );
}

describe('CollectionsProvider', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it('hydrates favorites and playlists from storage', async () => {
    await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(['a', 'b']));
    await AsyncStorage.setItem(
      PLAYLISTS_STORAGE_KEY,
      JSON.stringify([{ id: 'playlist-1', name: 'Night', trackIds: ['c'] }]),
    );
    const rendered = await renderCollections();

    expect(await screen.findByText('hydrated:true')).toBeTruthy();
    expect(screen.getByText('favorites:a,b')).toBeTruthy();
    expect(screen.getByText('playlists:Night(c)')).toBeTruthy();
    await rendered.unmount();
  });

  it('ignores malformed stored data', async () => {
    await AsyncStorage.setItem(FAVORITES_STORAGE_KEY, 'not json');
    await AsyncStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify([{ id: '', name: '' }]));
    const rendered = await renderCollections();

    expect(await screen.findByText('hydrated:true')).toBeTruthy();
    expect(screen.getByText('favorites:')).toBeTruthy();
    expect(screen.getByText('playlists:')).toBeTruthy();
    await rendered.unmount();
  });

  it('toggles a favorite and persists it', async () => {
    const rendered = await renderCollections();
    await screen.findByText('hydrated:true');

    fireEvent.press(screen.getByRole('button', { name: 'favorite a' }));
    expect(await screen.findByText('favorites:a')).toBeTruthy();
    expect(await AsyncStorage.getItem(FAVORITES_STORAGE_KEY)).toBe(JSON.stringify(['a']));

    fireEvent.press(screen.getByRole('button', { name: 'favorite a' }));
    expect(await screen.findByText('favorites:')).toBeTruthy();
    await rendered.unmount();
  });

  it('creates, renames and deletes a playlist and persists each change', async () => {
    const rendered = await renderCollections();
    await screen.findByText('hydrated:true');

    fireEvent.press(screen.getByRole('button', { name: 'create mix' }));
    expect(await screen.findByText('playlists:Mix()')).toBeTruthy();
    expect(await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY)).toBe(
      JSON.stringify([{ id: 'playlist-1', name: 'Mix', trackIds: [] }]),
    );

    fireEvent.press(screen.getByRole('button', { name: 'rename mix' }));
    expect(await screen.findByText('playlists:Dawn()')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'delete mix' }));
    expect(await screen.findByText('playlists:')).toBeTruthy();
    expect(await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY)).toBe(JSON.stringify([]));
    await rendered.unmount();
  });

  it('adds and removes tracks from a playlist and persists them', async () => {
    await AsyncStorage.setItem(
      PLAYLISTS_STORAGE_KEY,
      JSON.stringify([{ id: 'playlist-1', name: 'Mix', trackIds: ['a'] }]),
    );
    const rendered = await renderCollections();
    await screen.findByText('hydrated:true');

    fireEvent.press(screen.getByRole('button', { name: 'add b' }));
    expect(await screen.findByText('playlists:Mix(a|b)')).toBeTruthy();
    expect(await AsyncStorage.getItem(PLAYLISTS_STORAGE_KEY)).toBe(
      JSON.stringify([{ id: 'playlist-1', name: 'Mix', trackIds: ['a', 'b'] }]),
    );

    fireEvent.press(screen.getByRole('button', { name: 'remove a' }));
    expect(await screen.findByText('playlists:Mix(b)')).toBeTruthy();
    await rendered.unmount();
  });

  it('keeps edits made before hydration and the stored playlist both', async () => {
    const gate = deferred();
    const getItem = AsyncStorage.getItem as jest.Mock;
    getItem
      .mockImplementationOnce(async () => {
        await gate.promise;
        return JSON.stringify(['a']);
      })
      .mockImplementationOnce(async () => {
        await gate.promise;
        return JSON.stringify([{ id: 'playlist-1', name: 'Stored', trackIds: ['x'] }]);
      });

    const rendered = await renderCollections();
    // Edit while the stored blob is still loading.
    fireEvent.press(screen.getByRole('button', { name: 'create mix' }));
    expect(await screen.findByText('playlists:Mix()')).toBeTruthy();

    gate.resolve();

    expect(await screen.findByText('hydrated:true')).toBeTruthy();
    expect(screen.getByText('favorites:a')).toBeTruthy();
    expect(screen.getByText('playlists:Stored(x);Mix()')).toBeTruthy();
    await waitFor(() =>
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        PLAYLISTS_STORAGE_KEY,
        JSON.stringify([
          { id: 'playlist-1', name: 'Stored', trackIds: ['x'] },
          { id: 'playlist-2', name: 'Mix', trackIds: [] },
        ]),
      ),
    );
    await rendered.unmount();
  });

  it('keeps the session usable when storage cannot be read', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));
    const rendered = await renderCollections();

    fireEvent.press(screen.getByRole('button', { name: 'favorite a' }));
    expect(await screen.findByText('favorites:a')).toBeTruthy();
    expect(await screen.findByText('hydrated:true')).toBeTruthy();
    await rendered.unmount();
  });
});
