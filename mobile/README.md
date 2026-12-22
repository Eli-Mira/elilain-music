# EliLain Mobile

Local-first music player and downloader client for the EliLain desktop stack.
One Expo / React Native / TypeScript app with `expo-router` tabs for **Player**,
**Downloader** and **Settings**. It plays audio already on the phone, manages
favorites and playlists, and drives downloads through the user's own FastAPI
server.

## Requirements

- Node 22.13+ (Expo SDK 58) and npm
- Expo Go or a development build on a phone/emulator for device testing
- Optional: the EliLain FastAPI downloader server for the Downloader tab
- For a local Android build only: JDK 17 and the Android SDK (not available in
  this WSL environment - see below)

## Run

```bash
npm install
npx expo start          # then press a / i, or scan the QR code
npm run android        # Expo Go on an Android device/emulator
npm run ios            # Expo Go on iOS (macOS only)
```

## Checks

```bash
npx tsc --noEmit
npx jest --ci
npx expo-doctor
```

The integration suite for the downloader needs a running server:

```bash
ELILAIN_INTEGRATION_URL=http://127.0.0.1:8081 npx jest -c jest.integration.config.js
```

## Build an APK

The APK is a native artifact: it is never built by the test suite, and no APK is
committed to this repository.

### EAS cloud build (no local Android SDK needed)

```bash
npm install -g eas-cli
eas login                       # Expo account
eas init                        # creates the EAS project, writes extra.eas.projectId
eas update:configure            # writes updates.url into the app config
eas build -p android --profile preview     # internal-distribution APK
```

`eas.json` defines the profiles:

| Profile | Output | Channel |
| --- | --- | --- |
| `development` | development client | `development` |
| `preview` | **APK**, internal distribution | `preview` |
| `production` | AAB (store), auto-incremented build number | `production` |

`eas.json` sets `appVersionSource: "local"`: the `version` in `app.json` is the
single source for both `eas build` and `eas update`. With the `remote` source,
EAS could bump the version on its servers while a local `eas update` still
computed the old `runtimeVersion`, publishing an update no installed binary
would accept.

### Cleartext HTTP to the downloader server

The downloader server URL is user-supplied and usually a plain `http://`
address on the LAN (the default is `http://127.0.0.1:8081`). Android blocks
cleartext traffic by default in release builds - but not in Expo Go or debug
builds - so `app.json` sets `android.usesCleartextTraffic: true` through
`expo-build-properties`. Without it a release APK silently fails to reach the
server while development works. This is a deliberate trusted-LAN posture:
`http://` is unencrypted and unauthenticated, Settings says so under the URL
field, and `https://` is preferable whenever the server has a certificate.

### Local build on Windows (Android Studio)

Requires JDK 17 and the Android SDK. In this WSL2 environment `java` is not
installed and `ANDROID_HOME` / `ANDROID_SDK_ROOT` are empty, so no local release
build is possible here.

```powershell
npx expo prebuild -p android
cd android
.\gradlew.bat assembleRelease
# output: android\app\build\outputs\apk\release\app-release.apk
```

### Install on the phone

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

## OTA updates (EAS Update)

JavaScript and assets can be updated without reinstalling; native changes
cannot.

```bash
eas update --channel preview --message "fix: corrected the queue label"
```

The app checks on launch (`checkAutomatically: "ON_LOAD"`) and the Settings tab
has a manual **Check for updates** flow. `runtimeVersion` uses the
`appVersion` policy: the `version` in `app.json` is the runtime version.

- **JS-only change:** keep `version`, build once, publish with `eas update`.
- **Native change** (new native module, permission, SDK bump): bump `version`,
  rebuild and reinstall the APK; old updates no longer apply.

The update URL is env-driven (`app.config.ts`): set
`EAS_UPDATES_URL=https://u.expo.dev/<project-id>` or let
`eas update:configure` write it. Without an EAS project, expo-updates reports
itself unavailable and Settings says so instead of pretending to update. Expo
Go does not include expo-updates.

## Background audio

`expo-audio` is configured for background playback and lock-screen metadata
(`shouldPlayInBackground`, `doNotMix` interruption mode, media controls). Real
background behavior, lock-screen controls and phone-call interruptions must be
verified on hardware - see `docs/phase-4-polish.md`.

## Artwork and licensing

The app bundles only the neutral Expo template assets. No Lain artwork is
included: reusing the desktop artwork requires the instructor's confirmation of
redistribution rights. The now-playing screen states that no album artwork is
available rather than showing invented art.

## Documentation

- `PLAN.md` - scope, feature inventory and API contract
- `docs/phase-1-verification.md` - shell, theme and settings evidence
- `docs/phase-2-player.md` - player core and Expo API limits
- `docs/phase-3-downloader.md` - downloader client and integration smoke test
- `docs/phase-4-polish.md` - favorites/playlists, background audio, updater, release readiness
- `docs/pwa-ios.md` - installing the web app on iOS/Android and serving it from the downloader
