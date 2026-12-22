# Phase 4 - Polish, OTA updates and release readiness

Branch `phase-4-polish`, worktree `elilain-mobile-phase4` (isolated from the
checkout the instructor device-tests). Node v20.19.2 (local binary; SDK 58
targets Node 22.13+), Expo SDK 58, React Native 0.88.2, Jest 30.

## What changed

### 1. Favorites and playlists (persisted by stable asset id)

- `src/player/collections.ts` - pure model + AsyncStorage I/O.
  - `@elilain/favorites`: ordered track ids.
  - `@elilain/playlists`: `{ id, name, trackIds }[]`, ids like `playlist-1`.
  - Runtime validation of both blobs (malformed entries, duplicate ids and
    duplicate track ids are dropped), name cleanup/truncation (60 chars),
    max 50 playlists.
  - `resolvePlaylistTracks` maps ids to the current library and skips tracks
    whose files are gone instead of playing broken entries.
- `src/player/CollectionsProvider.tsx` - single owner of the state; AsyncStorage
  is a mirror written through one serialized queue (same pattern as settings).
  Hydration merges instead of overwriting: an edit made while the stored blob is
  still loading is recorded and replayed on top of it, so neither the edit nor
  the stored playlist is lost. A storage read failure keeps the session usable
  (edits still apply in memory) and does not write over data it could not read.
- `src/player/LibraryScreen.tsx` - star per track row (48dp target, selected
  state), a **Favorites** filter tab, and an honest empty state (a missing
  favorite is not blamed on a search when no query is active).
- `src/player/PlaylistScreen.tsx` + `src/app/playlists.tsx` (modal route,
  opened from the Player header) - create, rename, delete (confirmed), add /
  remove tracks by id, play a playlist as an ordered queue, and a track picker
  with search. The picker is capped at 50 results (with a refine hint) because
  it renders inside the screen's ScrollView; duplicate names are refused for
  create and rename, and the create field is only cleared when it worked.
- Tests: `collections.test.ts` (11), `CollectionsProvider.test.tsx` (7),
  `PlaylistScreen.test.tsx` (8), favorites cases in `LibraryScreen.test.tsx`.
  Persistence is asserted against the AsyncStorage mock; queue behavior is
  asserted by the exact `playTrack([...], 0)` argument in playlist order. The
  hydration-race test gates the storage read, edits first, then proves both
  playlists survive.

### 2. Background audio readiness

- `PlayerProvider` now sets
  `{ playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: true }`
  and registers the player for lock-screen controls with title/artist/album
  metadata plus seek forward/backward (`setActiveForLockScreen`). Next/previous
  are not requested: expo-audio 58 only implements them for `AudioPlaylist`,
  and this provider plays one `AudioPlayer` at a time (`supportsNextTrack` is
  false there), so they would never render. Track changes are driven by the
  app's own queue and `didJustFinish` instead.
- `app.json` configures the `expo-audio` plugin with `enableBackgroundPlayback:
  true` (adds `UIBackgroundModes: audio` on iOS and the Android media-playback
  foreground service/permissions).
- The installed expo-audio 58.0.12 **does** expose these APIs (verified in
  `node_modules/expo-audio/build/AudioModule.types.d.ts` and the plugin source),
  so nothing is faked. No artwork is published because the app has none.
- Tests: 2 new cases in `PlayerProvider.test.tsx` (audio mode, metadata on
  play and on next).

### 3. Downloader polish

- `src/downloader/formPreferences.ts` - last-used quality, output directory and
  embed toggles persisted under `@elilain/download-form`, field-by-field
  validation, defaults on bad data. `DownloadForm` merges them on mount (a field
  the user already changed keeps the user's value), debounces writes by 300 ms
  through one serialized queue, does not write the just-loaded values back, and
  never writes after a failed load.
- `JobCard` - a copy button per finished file path with an explicit screen-reader
  announcement and a two-second confirmation that resets. Copy uses the
  `Clipboard` module that still ships in react-native 0.88 through
  `src/downloader/clipboard.ts`; it is deprecated upstream (replacement:
  `@react-native-clipboard/clipboard`), so it is isolated in one file for a
  later swap. No new native dependency was added.
- `DownloaderScreen` - a prominent offline banner ("Downloader server
  unreachable", retry action) that says it is the app's connection to the
  server, not the phone's network. No fake `navigator.onLine` claim.
- Tests: `formPreferences.test.ts` (3), `JobCard.test.tsx` (2),
  `clipboard.test.ts` (1), persistence case in `DownloadForm.test.tsx`, banner
  retry in `DownloaderScreen.test.tsx`.

### 4. Accessibility / responsive polish

- `src/player/layout.ts` - pure `artworkSize(width, height)` (clamped 96-220)
  so the now-playing artwork fits 375 px portrait, landscape and tablets.
  Tested at 375x667, 667x375, 1024x1366 and a tiny 240x320 screen.
- Now-playing content is now inside a `ScrollView` (`flexGrow: 1`), so large
  dynamic type and short landscape viewports can scroll instead of clipping.
- Playlists screen reports a library read failure instead of swallowing it.
- **Reduced motion:** audited, not implemented, because there is nothing custom
  to disable - `grep` for `Animated|useNativeDriver|withTiming|withSpring|
  transition|animation` across `src` returns no matches. Navigation
  transitions and `ActivityIndicator` are native and already follow the OS
  reduce-motion setting. Adding a hook with no motion to control would be dead
  code.

### 5. OTA feature updater (expo-updates)

- `expo-updates ~58.0.24` installed in the worktree.
- `app.config.ts` (dynamic part of the config) sets `updates.enabled: true`,
  `checkAutomatically: "ON_LOAD"`, `fallbackToCacheTimeout: 0`,
  `runtimeVersion: { policy: "appVersion" }` and `updates.url` from
  `EAS_UPDATES_URL` (or an `updates.url` written into app.json by EAS).
- `src/settings/appUpdates.ts` reads update identity defensively (Expo Go has
  no updates module) and wraps check/download/reload.
- `src/settings/useAppUpdates.ts` drives the states and does a silent launch
  check that never surfaces its own failure (the native `ON_LOAD` check is the
  retrying one). One in-flight guard is shared by the launch check, manual
  check/download and reload, so a tap during startup cannot run a second
  operation concurrently.
- Settings tab: update id (short), channel, runtime version, "Check for
  updates", "Download update", "Reload to apply update", progress text and an
  alert on error. When expo-updates is unavailable it says exactly that
  instead of pretending.
- Tests: `appUpdates.test.ts` (5), `useAppUpdates.test.tsx` (7), updater
  states in `SettingsScreen.test.tsx`.
- Reload is user-initiated rather than automatic after download, so a
  downloaded update cannot restart the app under the user.

### 6. APK pipeline / release readiness

- `app.json` - name `EliLain`, slug `elilain-mobile`, scheme `elilain`,
  version `1.0.0`, orientation `default` (kept because landscape is in scope),
  `com.elilain.mobile` bundle id/package, adaptive icon, splash plugin, favicon.
  `expo-build-properties` sets `android.usesCleartextTraffic: true`: the
  downloader server is user-supplied and usually plain `http://` on the LAN,
  and Android blocks cleartext in release builds by default (Expo Go and debug
  builds do not, which hid the problem). The posture is trusted-LAN-only and
  the Settings screen warns that `http://` is unencrypted; `https://` is
  preferred when available.
- `eas.json` - `development`, `preview` (internal distribution, APK) and
  `production` (AAB) profiles with matching update channels.
  `appVersionSource` is `local`, so `eas build` and `eas update` both derive the
  `appVersion` runtime version from `expo.version` in `app.json` instead of a
  version bumped only on EAS servers.
- README rewritten with run/test/build/OTA instructions.
- No APK exists: no JDK and no Android SDK in this environment (see below).

## Commands and actual results

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS (exit 0), run repeatedly including after the final code change |
| `npx jest --ci` (final) | PASS: 28 suites, 202 tests, 0 failures |
| `npx expo-doctor` | PASS: 18/18 checks |
| `npx expo prebuild -p android --no-install` (first try) | FAILED: `ENOSPC` - `/tmp` is a 2.9 GB tmpfs at 100% |
| `TMPDIR=<project-drive>/.tmp-expo npx expo prebuild -p android --no-install` | PASS (exit 0), created `./android`; warns `edgeToEdgeEnabled` is obsolete (removed) |
| `java -version` | Not run - `java: command not found` |
| `ANDROID_HOME` / `ANDROID_SDK_ROOT` | Both empty |
| `unzip -l <apk>` | Not applicable - no APK was produced |

One full Jest run transiently failed to **load** `NowPlayingScreen.test.tsx`
(the known `/mnt/d` 9p mount module-load flakiness documented in Phase 1/3)
while all 179 executed tests passed; the suite passes alone (4 tests) and the
next full run passed 26/26 suites.

Baseline before this phase: `tsc` PASS, 17 suites / 132 tests.

## Commits

1. `b7eba6c` feat(mobile): added persisted favorites and playlists to the player
2. `0f77ce2` feat(mobile): enabled background playback and lock-screen metadata
3. `b702ef3` feat(mobile): persisted download options, copyable file paths and offline banner
4. `9b8ced7` feat(mobile): made now-playing responsive and scrollable for large text
5. `79523e3` feat(mobile): added OTA updater settings and EAS update configuration

## Review fixes (independent review of 5f73b7b..HEAD)

All six findings were fixed, plus the cheap lows; each has a test that fails if
the bug returns.

1. **Cleartext HTTP in release** - `expo-build-properties ~58.0.12` (new
   dependency) sets `android.usesCleartextTraffic: true` in `app.json`, because
   the server URL is user-supplied and usually `http://` on the LAN. The
   trusted-LAN-only posture is documented in the README, and Settings warns
   under the URL field that `http://` is unencrypted
   (`src/settings/networkPolicy.ts`). The policy is a constant, so the
   "blocked in release" branch is still tested even though the current posture
   allows cleartext. A config test (`releaseConfig.test.ts`) asserts the
   manifest flag, so removing it fails the suite.
2. **Hydration race** - `CollectionsProvider` replays pre-hydration edits on
   top of the stored blob instead of overwriting either side, and a read
   failure no longer leaves the provider stuck or clobbers unreadable storage.
3. **Lock-screen next/previous** - dropped from `setActiveForLockScreen`:
   expo-audio 58 only implements them for `AudioPlaylist`, and `AudioPlayer`
   reports `supportsNextTrack`/`supportsPreviousTrack` as false, so they could
   never render. Seek forward/backward remain. Migrating the provider to
   `AudioPlaylist` was not done: it rewrites the core queue/auto-advance logic
   and cannot be verified without a device.
4. **Download form preferences** - untouched fields merge the stored values,
   edited fields keep the user's value, writes are debounced (300 ms) and
   serialized, the just-loaded values are not written back, and nothing is
   written after a failed load.
5. **Playlist picker** - capped at 50 results with a refine hint (it renders
   inside the screen's ScrollView, so a nested virtualized list is not an
   option).
6. **EAS runtime version** - `appVersionSource` is `local`, so `eas build` and
   `eas update` derive the same `appVersion` runtime version from
   `expo.version`; the README explains the bump rule.
7. Playlist create/rename validate duplicates in the UI and the model, and the
   create field clears only on success.
8. (n/a - low 8 was not in the review list.)
9. Copy confirmation resets after two seconds, is announced explicitly on
   every copy, and its timer is cleared on unmount.
10. The favorites empty state distinguishes "no query" (favorites missing from
    the library) from "search matched nothing".
11. The launch check, check/download and reload share one in-flight guard.

## Device-only (needs the instructor on real hardware)

- Real background playback, lock-screen controls, notification permission on
  Android 13+, and interruption behavior (phone call, other media apps).
- Permission dialogs for the media library; whether iOS exposes audio assets at
  all; actual codec/seek/auto-advance behavior.
- A real OTA cycle: expo-updates only works in a release build tied to an EAS
  project - Expo Go and development builds show the unavailable state by design.
- APK build/install (no JDK/Android SDK here, no EAS login/project id).
- VoiceOver/TalkBack output, large dynamic type, 375 px and landscape rendering
  (RNTL cannot compute real layout).
- The native clipboard write (tested only against the mocked native module).
- After `expo prebuild`, confirm the release `AndroidManifest.xml` contains
  `android:usesCleartextTraffic="true"`, then test an `http://` LAN server from
  the release APK (the whole point of finding 1).
- Lock-screen seek controls (next/previous are intentionally not offered).

## What still must be done by the user

1. `eas login` (Expo account), `eas init` (creates the project id), then
   `eas update:configure` (writes `updates.url`) - or export
   `EAS_UPDATES_URL=https://u.expo.dev/<project-id>`.
2. Install JDK 17 + Android SDK for a local APK, or use `eas build -p android
   --profile preview` in the cloud.
3. Device-test the APK, then publish OTA updates with
   `eas update --channel preview --message "..."`.

## Known gaps

- No album artwork (the media library exposes none).
- Playlist track reordering is not implemented (add/remove/rename/delete are).
- Lock-screen next/previous are not offered while playback uses a single
  `AudioPlayer`; they need an `AudioPlaylist` migration (unverifiable here).
- Copy uses the deprecated react-native Clipboard module until a dependency
  change is approved.
- `node_modules` in the worktree is a symlink to the main checkout's install;
  the `expo-updates` and `expo-build-properties` installs added packages to that
  shared folder (the main checkout's `package.json`/`package-lock.json` were not
  modified - md5 verified for the earlier install).
