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

import {
  addTrackToPlaylist as addTrack,
  createPlaylist as create,
  deletePlaylist as removePlaylist,
  loadFavorites,
  loadPlaylists,
  removeTrackFromPlaylist as removeTrack,
  renamePlaylist as rename,
  saveFavorites,
  savePlaylists,
  toggleFavorite as toggle,
  type Playlist,
} from './collections';

interface CollectionsContextValue {
  readonly favorites: readonly string[];
  readonly playlists: readonly Playlist[];
  readonly isHydrated: boolean;
  readonly toggleFavorite: (trackId: string) => void;
  readonly createPlaylist: (name: string) => void;
  readonly renamePlaylist: (playlistId: string, name: string) => void;
  readonly deletePlaylist: (playlistId: string) => void;
  readonly addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  readonly removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
}

interface CollectionsState {
  readonly favorites: readonly string[];
  readonly playlists: readonly Playlist[];
}

type CollectionsOp = (state: CollectionsState) => CollectionsState;

const CollectionsContext = createContext<CollectionsContextValue | undefined>(undefined);

/**
 * Owns favorites and playlists. AsyncStorage is only a mirror: updates read
 * the latest in-memory value and persist through one serialized write queue,
 * so a slow write can never resurrect an older snapshot.
 *
 * Hydration is a merge, not an overwrite: anything the user changed while the
 * stored blob was still loading is recorded as an operation and replayed on
 * top of the stored data, so neither side can be lost to the race.
 */
export function CollectionsProvider({ children }: { readonly children: ReactNode }) {
  const [favorites, setFavorites] = useState<readonly string[]>([]);
  const [playlists, setPlaylists] = useState<readonly Playlist[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  const favoritesRef = useRef<readonly string[]>([]);
  const playlistsRef = useRef<readonly Playlist[]>([]);
  const hydratedRef = useRef(false);
  const pendingOps = useRef<CollectionsOp[]>([]);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  const persist = useCallback((write: () => Promise<void>) => {
    writeQueue.current = writeQueue.current.catch(() => undefined).then(write);
  }, []);

  const persistState = useCallback(
    (state: CollectionsState) => {
      persist(() =>
        Promise.all([saveFavorites(state.favorites), savePlaylists(state.playlists)]).then(
          () => undefined,
        ),
      );
    },
    [persist],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([loadFavorites(), loadPlaylists()])
      .then(([storedFavorites, storedPlaylists]) => {
        if (!active) {
          return;
        }
        const pending = pendingOps.current;
        pendingOps.current = [];
        let merged: CollectionsState = {
          favorites: storedFavorites,
          playlists: storedPlaylists,
        };
        for (const op of pending) {
          merged = op(merged);
        }
        hydratedRef.current = true;
        favoritesRef.current = merged.favorites;
        playlistsRef.current = merged.playlists;
        setFavorites(merged.favorites);
        setPlaylists(merged.playlists);
        setIsHydrated(true);
        // Replayed edits were never written while storage was loading; persist
        // the merged result so the edit and the stored data both survive.
        if (pending.length > 0) {
          persistState(merged);
        }
      })
      .catch(() => {
        // Storage is unreadable: keep whatever the user already changed and
        // stop pretending the provider is still loading. Later edits persist
        // normally; nothing is written here to avoid clobbering stored data
        // that could not be read.
        if (active) {
          pendingOps.current = [];
          hydratedRef.current = true;
          setIsHydrated(true);
        }
      });
    return () => {
      active = false;
    };
  }, [persistState]);

  const runOp = useCallback(
    (op: CollectionsOp) => {
      const next = op({ favorites: favoritesRef.current, playlists: playlistsRef.current });
      favoritesRef.current = next.favorites;
      playlistsRef.current = next.playlists;
      setFavorites(next.favorites);
      setPlaylists(next.playlists);
      if (hydratedRef.current) {
        persistState(next);
      } else {
        // Do not write yet: the in-memory state is missing the stored blob, so
        // persisting it would clobber data the read has not returned. The op is
        // replayed and written once hydration finishes.
        pendingOps.current.push(op);
      }
    },
    [persistState],
  );

  const toggleFavorite = useCallback(
    (trackId: string) => {
      runOp((state) => ({ ...state, favorites: toggle(state.favorites, trackId) }));
    },
    [runOp],
  );

  const updatePlaylists = useCallback(
    (update: (playlists: readonly Playlist[]) => Playlist[]) => {
      runOp((state) => ({ ...state, playlists: update(state.playlists) }));
    },
    [runOp],
  );

  const createPlaylist = useCallback(
    (name: string) => updatePlaylists((current) => create(current, name)),
    [updatePlaylists],
  );

  const renamePlaylist = useCallback(
    (playlistId: string, name: string) =>
      updatePlaylists((current) => rename(current, playlistId, name)),
    [updatePlaylists],
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => updatePlaylists((current) => removePlaylist(current, playlistId)),
    [updatePlaylists],
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) =>
      updatePlaylists((current) => addTrack(current, playlistId, trackId)),
    [updatePlaylists],
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) =>
      updatePlaylists((current) => removeTrack(current, playlistId, trackId)),
    [updatePlaylists],
  );

  const value = useMemo<CollectionsContextValue>(
    () => ({
      favorites,
      playlists,
      isHydrated,
      toggleFavorite,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
    }),
    [
      favorites,
      playlists,
      isHydrated,
      toggleFavorite,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
    ],
  );

  return <CollectionsContext.Provider value={value}>{children}</CollectionsContext.Provider>;
}

export function useCollections(): CollectionsContextValue {
  const context = useContext(CollectionsContext);
  if (context === undefined) {
    throw new Error('useCollections must be used inside CollectionsProvider');
  }
  return context;
}
