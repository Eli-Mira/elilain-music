# Phase 1 verification

Environment: WSL2 on the Windows-mounted project drive (`/mnt/d/...`), Node 22.18,
Expo SDK 58.1.4, React Native 0.88.2, React 19.3.0, Jest 30.5.2, jest-expo 58.0.17.

## Commands and actual results

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS (exit 0, no diagnostics) |
| `npx jest --ci --coverage` | PASS: 5 suites, 38 tests, 0 failures |
| `npx expo-doctor` | PASS: 18/18 checks |

Coverage from `npx jest --ci --coverage` (thresholds are 80% for all four metrics):

| File | Stmts | Branch | Funcs | Lines |
| --- | --- | --- | --- | --- |
| All files | 93.92 | 84.4 | 96.96 | 93.82 |
| downloader/api.ts | 95.23 | 95.65 | 100 | 95 |
| settings/SettingsProvider.tsx | 91.17 | 50 | 90.9 | 91.17 |
| settings/SettingsScreen.tsx | 93.47 | 73.07 | 100 | 93.47 |
| settings/store.ts | 95.16 | 88.46 | 100 | 95.16 |
| theme/ThemeProvider.tsx | 92.3 | 75 | 100 | 90.9 |
| theme/palette.ts | 100 | 100 | 100 | 100 |

## The "hanging" test run: diagnosis

Reproduced with `npm test` and `npx jest --detectOpenHandles`:

- `--detectOpenHandles` reported **no open handles**. The run always finished;
  it was not a deadlock or a leaked timer/socket.
- The real symptom was the 5 s default per-test timeout firing. Measured
  first-render cost in a fresh worker is 5-8 s on this `/mnt/d` 9p mount
  (e.g. `Screen (SafeArea+ScrollView): +5354ms`, `render: +7790ms`), while
  warm renders are ~150 ms. React Native + Expo load a very large module
  graph, and the Windows-backed drive makes that I/O-bound.
- A related hard failure: `/tmp` is a 2.9 GB tmpfs at 99% full, so Jest's
  transform cache writes failed with `ENOSPC: no space left on device`,
  forcing repeated re-transforms and making runs slower and flakier.

Fixes (no `--forceExit`, which would have hidden real leaks instead of
resolving anything):

- `testTimeout: 30000` in the Jest config, justified by the measured cold
  render cost above.
- `cacheDirectory: <rootDir>/node_modules/.cache/jest` so the transform cache
  lives on the project drive instead of the nearly-full `/tmp` tmpfs.
- Removed the leftover diagnostic probe tests (`DebugProbe`, `PressProbe`) that
  only logged timings and hit the timeout.

## What changed in Phase 1 hardening

- `normalizeServerUrl` no longer uses `new URL(...).origin`: Hermes does not
  implement the WHATWG URL API, so that passed under Node/Jest but was not
  safe on device. It is now a small explicit parser with edge-case tests
  (missing scheme, credentials, path, query, hash, whitespace, bad/zero/out-of-range
  port, IPv6).
- One `SettingsProvider` owns `serverUrl` + `themeMode`. AsyncStorage is only a
  mirror; updates read the latest in-memory value and persist the whole object
  through a serialized write queue, so a theme toggle cannot overwrite a
  concurrent server URL save.
- `ThemeProvider` renders nothing until settings hydrate, so a saved light
  theme does not flash dark first.

## Device-untested (requires the instructor on real hardware)

- Hermes runtime behavior of the URL parser (the parser is plain string
  matching, but it has only run under Jest/Node here).
- Native tab bar, safe areas, dynamic type and VoiceOver/TalkBack behavior.
- The health check against a real FastAPI server: a phone cannot reach a
  server bound to `127.0.0.1`; emulator mapping (`10.0.2.2`) or an approved
  tunnel is needed.

## Known gaps

- Branch coverage of `SettingsProvider.tsx` is 50% (below the 80% global
  threshold applies as an aggregate; the global aggregate passes). Untested
  branches are unreadable-storage and write-failure paths.
