# EliLain Mobile — implementation plan

## Scope and source evidence

One Expo / React Native / TypeScript application with `expo-router` tabs for **Player**, **Downloader**, and **Settings**. Reference repositories are read-only sources of product behavior; no Python implementation is copied.

The initial implementation is Phase 1 only: typed dark/light themes, the three-tab shell, persisted Settings, and a validated FastAPI health check. Player playback and downloader job operations are planned but not implemented in Phase 1.

### Feature parity inventory

| Module | Desktop behavior to reproduce | Phase 1 | Later |
| --- | --- | --- | --- |
| EliLain Player | Read-only local music indexing; recursive scan with cancellation | — | Scan device audio with `expo-media-library`, request permission, dedupe by stable asset ID, cache library locally |
| EliLain Player | Metadata, search, favorites, playlists, album filtering | — | Port data model and persisted library behavior; keep tags as plain text |
| EliLain Player | Play/pause, previous/restart after 3 seconds, next, seek, queue | — | `expo-audio` controller with queue snapshot independent of search |
| EliLain Player | Volume, mute, shuffle, repeat off/all/one, EndOfMedia advance | — | Persist playback preferences and implement automatic queue behavior |
| EliLain Player | Embedded/sidecar cover art, local fallback, now-playing details | Placeholder | Local artwork with bounded caching; no network art or remote URLs from tags |
| EliLain Player | Real PCM amplitude meter and optional reflection/CRT motion | Placeholder | Only derive meters from real decoded samples; motion remains opt-in and respects reduced motion |
| EliLain Music / Downloader | Start a download with URL, quality, destination and embedding options | Placeholder | Typed `POST /api/download` client and accessible form |
| EliLain Music / Downloader | Live job state, progress, speed, ETA, errors and output files | Placeholder | Poll `GET /api/jobs` and `GET /api/jobs/{job_id}` with cleanup and stale-response protection |
| EliLain Music / Downloader | Cancel, clear finished, clear all | Placeholder | Typed job actions with confirmation for destructive queue clearing |
| Shared | Dark/light Lain palette, quiet local typography, no external art/fonts | Implemented | Reuse typed semantic tokens across all screens |
| Shared | Settings persistence | Implemented locally | Keep mobile settings separate from desktop JSON; server theme sync is optional and explicit |

### Player-specific adaptation limits

Desktop metadata extraction uses Mutagen/Pillow and Qt Multimedia. Those APIs are not available in React Native. Expo media assets provide device audio metadata and artwork; `expo-audio` provides local playback. Any feature not exposed by those APIs must be reported rather than simulated. WMA/album-art limitations and background-playback support require device testing.

## Screens and data flow

- **Player:** Phase 1 explains that local library/playback arrives in Phase 2; no fake tracks or simulated playback controls.
- **Downloader:** Phase 1 explains that jobs are managed through the user's own FastAPI server; no fake jobs or download action.
- **Settings:** controlled server URL and appearance controls; saves to AsyncStorage; validates the URL before saving; health-check button calls only the configured server's `GET /api/health`.
- **Theme provider:** persisted `dark`/`light` mode (default `dark`) supplies one typed palette to the router and screens. System appearance is not silently substituted for an explicit saved preference.

Data flow: route → screen component → small feature service/hook → AsyncStorage or `fetch`. API responses are runtime-validated at the network boundary. No server-state cache library is needed for the single Phase 1 health request.

## FastAPI contract summary

Source: `elilain-music/elilain_music/web/main.py` (read-only). Base URL defaults to `http://127.0.0.1:8081`; Android emulators normally need `10.0.2.2` because device localhost differs. The existing server binds to loopback, so a physical phone cannot directly reach a server bound only to `127.0.0.1`; the instructor must decide whether to provide a separate trusted loopback tunnel/proxy for device testing. No proxy or remote server is added in Phase 1.

| Endpoint | Request | Success response |
| --- | --- | --- |
| `GET /api/health` | None | `{ ok: boolean, yt_dlp: string, ffmpeg: boolean, active: number, jobs: number, theme: string }` |
| `GET /api/palettes` | None | `{ dark: Palette, light: Palette }`; palette fields are `name`, `bg_top`, `bg_bottom`, `surface`, `surface_alt`, `border`, `border_strong`, `text`, `text_dim`, `text_faint`, `accent`, `accent_hover`, `accent_press`, `accent_text`, `signal`, `ok`, `warn`, `err`, `track`, `glow` |
| `POST /api/theme` | JSON `{ mode: string }` | `{ theme: "dark" \| "light" }`; invalid modes fall back to `dark` on the server |
| `GET /api/jobs` | None | `{ jobs: Job[] }`, newest first |
| `GET /api/jobs/{job_id}` | Path ID | `Job`; unknown ID returns 404 `{ detail: "no such job" }` |
| `POST /api/jobs/{job_id}/cancel` | Path ID; no body | `Job`; cancellation calls the engine's global `cancel_all()`, not a per-job cancellation |
| `DELETE /api/jobs/finished` | None | `{ removed: number }`; retains queued/running jobs |
| `DELETE /api/jobs` | None | `{ removed: number }`; cancels active downloads and clears all jobs |
| `POST /api/download` | JSON `{ url: string (1–2000 chars), quality?: string, output_dir?: string, embed_metadata?: boolean, embed_thumbnail?: boolean }` | `Job`; quality defaults/falls back to `high`; endpoint returns HTTP 200, not 201 |

`Job` fields: `id`, `url`, `label`, `quality`, `state`, `percent`, `speed`, `eta`, `status_text`, `path`, `files: string[]`, `error`, `elapsed`. States are `queued`, `running`, `done`, `error`, or `cancelled`. Validation failures use FastAPI's 422 `{ detail: ... }` shape.

Quality values: `low` (Opus ~96 kbps), `medium` (Opus ~192 kbps), `high` (MP3 ~320 kbps), `best` (source codec), `lossless` (FLAC when available).

## Theme tokens

Phase 1 ports the music palette values into semantic RN tokens for background, surface, border, primary/muted text, accent, signal, status, and progress. Player-only values (`bg`, `panel`, `raised`, `error`) are mapped into that shared model rather than maintaining divergent color systems. System fonts only: serif wordmark, sans body, monospace micro-labels. No copied raster art, external fonts, or network assets.

## Risks and mitigations

1. **Loopback networking:** a phone cannot use the phone's loopback to reach a Windows server. Document emulator/host mapping and request instructor-approved device-test networking; do not expose the filesystem-writing server publicly.
2. **Native API parity:** Expo media/audio capabilities differ from Mutagen/Qt. Verify metadata, artwork, codecs, permissions, and background audio on real devices before promising parity.
3. **Global cancellation:** the API's cancel action cancels all active engine downloads. Label this clearly in Phase 2 rather than implying job-specific cancellation.
4. **Server trust and data:** only a user-configured HTTP(S) base URL is supported; no credentials, secrets, or automatic remote discovery. Validate URLs and API payloads; surface connection failures without leaking internals.
5. **Desktop art/licensing:** Phase 1 uses no artwork. Any later reuse of supplied Lain art requires instructor confirmation of redistribution permission.
6. **Runtime/tooling:** Expo SDK 58 requires Node 22.13+. Verification uses the existing Node 22.18 runtime. `/tmp` is nearly full in this environment; installs use the Windows-backed project/cache where possible.
7. **Accessibility/device QA:** semantic labels, 48 dp minimum controls, safe areas, dynamic text, and both palettes are implemented structurally; physical VoiceOver/TalkBack, 375 px, landscape, and large-text checks remain target-environment verification.

## Phases 2+

- **Phase 2 — Player core:** permission-aware `expo-media-library` indexing, typed track model, persisted local library, search/favorites, `expo-audio` queue transport, seek/volume/mute/shuffle/repeat, local cover art. Add unit/component tests and device smoke tests.
- **Phase 3 — Downloader client:** typed client for every listed endpoint, runtime response schemas, URL/quality/destination form, polling jobs, progress/status, cancellation and clear actions with safe confirmations. Test with mocked fetch; only then test against the instructor-approved local server.
- **Phase 4 — Parity polish and release QA:** playlists if supported by the chosen local library model, artwork handling, background playback investigation, reduced-motion behavior, accessibility/device matrix, dependency audit, documentation and release build.

## Verification and evidence

Tests are written before implementation. Commands and actual results are recorded in `docs/phase-1-verification.md`; no unexecuted check is reported as passing.
