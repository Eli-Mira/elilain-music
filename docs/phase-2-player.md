# Phase 2 - Player core

## What is implemented

- **Permission flow:** read-only audio access via `expo-media-library`
  (`requestPermissionsAsync(false, ['audio'])`), with granted / undetermined /
  permanently-denied states surfaced in the UI.
- **Device scan:** a whole-media-store audio query (`Query` with
  `MEDIA_TYPE = audio`). The mobile media store is already a recursive index of
  the device, so this is the recursive scan; results are deduped by stable
  asset id.
- **Typed track model:** `id`, `title`, `artist`, `album`, `durationMs`,
  `filename` (`src/player/track.ts`), with runtime validation of persisted data.
- **Persisted library:** tracks (ids + display metadata) are stored in
  AsyncStorage under `@elilain/library`; URIs are resolved on demand
  (`Asset(id).getUri()`) and cached in memory, because asset file URIs are not
  guaranteed to survive an app restart while ids are.
- **Library UI:** search across title/artist/album/filename, grouping by
  album/artist, empty and error states, 48dp rows.
- **Playback:** `expo-audio` single-player queue with play/pause, next,
  previous (restart after 3 s, matching the desktop player), tap-to-seek and
  screen-reader-adjustable seek, now-playing bar and modal screen, automatic
  advance on end of media, and a stop at the end of the queue.
- **Accessibility:** every transport control has a role, a name and a 48dp
  target; the seek bar is an `adjustable` with value text and
  increment/decrement actions; track rows announce title, artist and duration.

## Honest limitations of the Expo APIs

- `expo-media-library` exposes **no embedded audio tags**: only id, filename,
  duration and media type. Titles therefore come from filenames; artist and
  album are shown as "Unknown artist" / "Unknown album" rather than invented.
- It exposes **no artwork**. The now-playing screen states "No album artwork
  available" instead of faking cover art. Artwork would require reading the
  files with another native API (not part of this phase).
- On iOS, audio assets may not be exposed by the Photos-backed media library at
  all; this needs a real-device check.

## Verification (actually run)

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS (exit 0) |
| `npx jest --ci --coverage` | PASS: 13 suites, 78 tests; 91.88% stmts / 84.96% branch / 93.39% funcs / 91.94% lines |
| `npx expo-doctor` | PASS: 18/18 checks |

Player-specific coverage: 40 unit/component tests across the track model,
queue, library service (mocked `expo-media-library`), `PlayerProvider`
(mocked `expo-audio`), `NowPlayingBar`, `NowPlayingScreen`, `SeekBar` and
`LibraryScreen`.

## Device-untested (must be verified on hardware)

- Real permission dialogs and Android 13+ granular audio permission.
- Whether the media store returns every audio file, and iOS audio availability.
- Actual playback, codec support, seek accuracy, interruptions, and
  end-of-track auto-advance with the native player.
- Background playback and lock-screen controls (not implemented; Phase 4).
- Layout on small screens, dynamic type and TalkBack/VoiceOver.

No claim above is a device result; every native behavior is covered only by
mocked tests here.
