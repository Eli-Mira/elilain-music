# Phase 3 - Downloader client

## What is implemented

### Typed API client (`src/downloader/api.ts`)

Every endpoint from the FastAPI contract in `PLAN.md` is a typed function, and
every response is runtime-validated at the boundary before it reaches UI code:

| Function | Endpoint | Validated result |
| --- | --- | --- |
| `checkHealth` | `GET /api/health` | `HealthStatus` |
| `getPalettes` | `GET /api/palettes` | `{ dark, light }` with every palette field |
| `setTheme` | `POST /api/theme` | `'dark' \| 'light'` |
| `listJobs` | `GET /api/jobs` | `DownloadJob[]` |
| `getJob` | `GET /api/jobs/{id}` | `DownloadJob` |
| `cancelJob` | `POST /api/jobs/{id}/cancel` | `DownloadJob` |
| `clearFinishedJobs` | `DELETE /api/jobs/finished` | `removed: number` |
| `clearAllJobs` | `DELETE /api/jobs` | `removed: number` |
| `startDownload` | `POST /api/download` | `DownloadJob` |

Shared transport behavior:

- Reuses `normalizeServerUrl` from Settings, so the loopback-safe base URL is
  parsed once and used by every request.
- A 5 s `AbortController` timeout per request.
- HTTP errors become `Downloader server returned HTTP <status>.`
- Malformed JSON is handed to the endpoint parser as `undefined`, so it reports
  `... invalid <kind> response.` instead of a misleading network error.
- Network/timeout failures do not leak server internals.
- Job ids are `encodeURIComponent`-ed into the path.
- The download body is mapped explicitly to the server's snake_case schema
  (`output_dir`, `embed_metadata`, `embed_thumbnail`) with the server defaults.

### Polling queue (`src/downloader/useJobsPolling.ts`)

- Polls `GET /api/jobs` every 3 s while mounted; interval cleared on unmount and
  when the server URL changes.
- One request at a time: a tick is skipped while the previous one is pending.
- Stale-response protection: a response is dropped if it arrives after unmount,
  after a newer request, or after the server URL changed.
- Errors are surfaced without stopping the poll; the next success clears them.

### Downloader screen (`src/downloader/DownloaderScreen.tsx`)

- Server health chip (`Online` / `Offline` / `Checking…`), `yt-dlp` version,
  `ffmpeg ready|missing`, the configured base URL, and a "Check again" action.
- Download form (`DownloadForm.tsx`): URL (1-2000 chars, `http(s)://` required),
  quality picker (`low`/`medium`/`high`/`best`/`lossless` with the same bitrate
  meanings as the engine), optional output directory, embed metadata/thumbnail
  toggles, pending and error states. The URL is kept on failure for a retry.
- Job list (`JobCard.tsx`): state badge (`QUEUED`/`RUNNING`/`DONE`/`ERROR`/
  `CANCELLED`), server percent only (no client-side progress), speed, ETA,
  status text, error text and output files. A queued job shows no fake bar.
- Actions: cancel active downloads, clear finished, clear all with a
  destructive `Alert` confirmation, pull-to-refresh (health + queue).
- Empty, loading, offline and error states, with a "Retry queue" action.
- Accessibility: labeled inputs and buttons, `radio`/`radiogroup`, `switch`
  roles with checked state, `progressbar` with `accessibilityValue`, live
  regions for status text, alerts for errors, and 48 dp minimum targets.

The cancel action is deliberately worded "Cancel all active downloads" with the
visible note "Cancel stops every active download on the server.", because the
server's `cancel_job` handler calls the engine's global `cancel_all()`.

## Verification (actually run)

Environment: WSL2, Node v20.19.2 (the local `node` binary; `PLAN.md` records
Node 22.18 as the target runtime), Expo SDK 58, jest-expo 58.

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | PASS (exit 0) |
| `npx jest --ci --coverage` | PASS: 17 suites, 132 tests, 0 failures |
| `npx expo-doctor` | PASS: 18/18 checks |
| `ELILAIN_INTEGRATION_URL=http://127.0.0.1:8081 npx jest -c jest.integration.config.js` | PASS: 1 suite, 5 tests |

Coverage from the passing `--coverage` run (global thresholds 80%):

| File | Stmts | Branch | Funcs | Lines |
| --- | --- | --- | --- | --- |
| All files | 90.6 | 85.15 | 92.43 | 90.55 |
| downloader/api.ts | 95.31 | 95.18 | 100 | 95 |
| downloader/format.ts | 100 | 94.44 | 100 | 100 |
| downloader/useJobsPolling.ts | 97.77 | 77.77 | 100 | 97.77 |
| downloader/DownloadForm.tsx | 100 | 90.9 | 100 | 100 |
| downloader/JobCard.tsx | 100 | 90 | 100 | 100 |
| downloader/DownloaderScreen.tsx | 91.89 | 75.8 | 95.65 | 91.89 |

Test files: `api.test.ts` (every client method: success, malformed payload and
HTTP error, plus timeout and bad-URL cases), `format.test.ts`,
`useJobsPolling.test.tsx` (starts, stops on unmount, no overlap, stale drop,
error recovery, manual refresh), `DownloadForm.test.tsx` (validation, defaults,
selected options, pending, server error) and `DownloaderScreen.test.tsx`
(health online/offline, loading/empty/error states, job fields, global cancel,
clear finished, destructive confirmation, pull-to-refresh, form wiring).

One full run transiently failed to load `NowPlayingBar.test.tsx` (an
`expo-font` module-load error on the `/mnt/d` 9p mount) while all executed tests
passed. That suite passes alone, and two full reruns passed 17/17 suites. This
is the environment flakiness already documented in Phase 1, not a code failure.

## Real integration smoke test

The reference FastAPI app was run locally without modifying the read-only
reference repository:

```bash
python3 -m venv ~/.cache/elilain-venv/venv
~/.cache/elilain-venv/venv/bin/pip install fastapi uvicorn pydantic yt-dlp requests PySide6
mkdir -p ~/.cache/elilain-venv/run && cd ~/.cache/elilain-venv/run
PYTHONPATH=/mnt/d/Projects/CODING/CODINGWITHMIRA/elilain-music \
  ~/.cache/elilain-venv/venv/bin/python -m uvicorn elilain_music.web.main:app \
  --host 127.0.0.1 --port 8081
```

`PySide6` is needed because `web/main.py` imports `gui.theme`/`gui.wired`; the Qt
libraries are present in this WSL2 install. The server's working directory is
outside the reference repo, so the settings file written by `POST /api/theme`
does not pollute it. Observed health payload:

```json
{"ok":true,"yt_dlp":"2026.12.12","ffmpeg":false,"active":0,"jobs":0,"theme":"dark"}
```

`ffmpeg` is not installed in this WSL2 environment, which is why the health chip
would show `ffmpeg missing` here.

The opt-in integration suite (`src/downloader/__tests__/integration.test.ts`)
hits the live server through the real client and real Node `fetch`: health,
both palettes, job listing, the 404 for an unknown job id, and the 422 for an
empty download URL. It is excluded from the default Jest run
(`testPathIgnorePatterns`) and needs `jest.integration.config.js` because the
jest-expo environment mocks `fetch` and cannot reach a real socket.

Every integration call is non-destructive on purpose. A successful download,
cancel, clear or theme change mutates the server (and a download writes files),
so those paths are covered by mocked unit tests instead.

## Device testing notes

- **Android emulator:** set the server URL to `http://10.0.2.2:8081`. `10.0.2.2`
  is the emulator's alias for the host machine's loopback, where FastAPI binds.
- **Physical Android over USB:** the server only listens on the host's
  `127.0.0.1`, so forward the port to the phone:

  ```bash
  adb reverse tcp:8081 tcp:8081
  ```

  then use `http://127.0.0.1:8081` in the app. The phone's localhost:8081 now
  reaches the computer's localhost:8081. Re-run the command after reconnecting.
- **iOS simulator:** it shares the host network, so `http://127.0.0.1:8081`
  works when the server runs on the same Mac.
- **Physical iOS:** there is no `adb reverse` equivalent; it needs a trusted
  tunnel (e.g. `iproxy 8081 8081`) or the server exposed beyond loopback, which
  its own docstring forbids because it has filesystem write access.
- **Cleartext HTTP:** the app talks plain `http://` to loopback. Expo Go and
  debug builds normally allow cleartext; a standalone Android release build
  blocks it by default and would need an explicit cleartext policy (for example
  via `expo-build-properties`). That is an instructor decision and was not
  added in this phase.

## Honest limits / device-untested

- No emulator or device was available in this WSL2 environment. All screen
  behavior is covered by React Native Testing Library only; real layout,
  Touchable behavior, TalkBack/VoiceOver output, 375 px width, landscape and
  large text remain device-untested.
- No real download was executed: it would fetch actual media, and this server
  instance has no `ffmpeg` for conversion/embedding. Job progress, speed and
  ETA rendering are tested with fixture values, not live yt-dlp output.
- The integration test does not call the mutating endpoints (download success,
  cancel, clear, theme). Those are covered with mocked fetch only.
- Polling is a fixed 3 s interval with no backoff; a server that is offline
  keeps retrying at that rate. Speed and ETA are server values only - the app
  never estimates or animates progress on its own.
- The server keeps at most 200 jobs in memory; the list shows whatever the
  server returns.
- Hermes' runtime behavior of all of this (in particular `AbortController` and
  `fetch` timeouts) has only run under Jest/Node here.
