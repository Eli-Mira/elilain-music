# EliLain on iOS / Android without an app store (PWA)

An iPhone cannot install an APK. The Apple-compatible path is the **web app**:
Safari opens it and "Add to Home Screen" gives you an EliLain icon that launches
full-screen, like an app. Android can do the same from Chrome (or install the
APK, which is the fuller experience).

The web app is exported from this repo and served by the FastAPI downloader
server (`elilain-music`), so the phone and the downloader talk over the same
origin - no CORS, and no mixed-content blocking of the API.

## 1. Build the web export

```bash
cd elilain-mobile
npx expo export --platform web
```

For the `/mobile` mount on the downloader server (the normal phone setup):

```bash
EXPO_WEB_BASE_URL=/mobile npx expo export --platform web
```

`EXPO_WEB_BASE_URL` sets `experiments.baseUrl`, so every asset URL is prefixed
with `/mobile`. Leave it unset if you serve the export at a domain root. The
output lands in `dist/` (`dist/index.html`, `dist/sw.js`, `dist/manifest.webmanifest`,
`dist/icons/*`).

Check it before shipping:

```bash
node scripts/verify-pwa.mjs dist --base-url /mobile
```

## 2. Serve it from the downloader

The FastAPI server (`elilain_music/web/main.py`) mounts the export at `/mobile`
when it can find it, from either:

- `ELILAIN_MOBILE_WEB_DIR=/path/to/elilain-mobile/dist`, or
- the default `elilain_music/web/mobile/` directory (copy the export there).

By default the server only listens on `127.0.0.1`, which a phone cannot reach.
Pass `--host` deliberately:

```bash
cd elilain-music
ELILAIN_MOBILE_WEB_DIR=/path/to/elilain-mobile/dist \
  python -m elilain_music.web --host 0.0.0.0 --port 8081
```

> `--host 0.0.0.0` exposes the downloader (it can write files) to everyone on
> the network. Do it only on a trusted home LAN.

Then, on the phone (same Wi-Fi):

1. Open `http://<computer-lan-ip>:8081/mobile` (e.g. `http://192.168.1.20:8081/mobile`).
2. In the app's **Settings**, set the downloader server URL to the same origin
   (`http://192.168.1.20:8081`) so the downloader tab can talk to the API.

## 3. Install it

**iOS (Safari - it must be Safari, not Chrome):**
1. Open the URL above.
2. Tap **Share** -> **Add to Home Screen**.
3. Name it EliLain and tap **Add**. It opens standalone from the home screen.

**Android (Chrome):**
1. Open the URL.
2. Menu -> **Install app** (or "Add to Home screen").

The icon, name, theme colours, splash colour and `standalone` display come from
`public/manifest.webmanifest` and `src/app/+html.tsx`; the colours match
`src/theme/palette.ts`.

## 4. What works where

| Feature | iOS PWA | Android PWA | Native APK |
|---|---|---|---|
| Download from the server | yes | yes | yes |
| Downloader jobs / settings | yes | yes | yes |
| Scan the phone's local audio library | **no** (browser limit) | **no** (browser limit) | yes |
| Play local audio | **no** (no library to play) | **no** | yes |
| Install from a link | yes (Safari) | yes (Chrome) | yes (APK sideload) |
| Offline caching | only over HTTPS | only over HTTPS | n/a |

The web build says this honestly: the Player tab shows "Device audio is not
available on web" instead of pretending the scan failed. The browser cannot
read the phone's media library - that is an OS restriction, not a bug.

## 5. HTTP vs HTTPS, and offline

A service worker only registers in a **secure context**: HTTPS, or
`localhost`/`127.0.0.1`. On the plain `http://<lan-ip>:8081` install, the app
works and installs, but it has **no offline caching** - every launch needs the
server reachable.

If you want offline:

- Put the downloader and the PWA behind HTTPS on the same origin, e.g. a
  reverse proxy (Caddy) with a local certificate, or a tunnel such as
  `tailscale serve` / `cloudflared`. Then the service worker registers and
  caches the app shell.
- Keep the API on that **same** HTTPS origin. An HTTPS page calling
  `http://<lan-ip>:8081` is blocked as mixed content.

The service worker (`public/sw.js`) caches only the app shell and same-origin
static assets. API responses and the downloader traffic are never cached - the
`/api/` bypass is checked by `scripts/verify-pwa.mjs`.

## 6. Updating the installed app

1. Rebuild the export (`npx expo export --platform web` ...).
2. Bump `CACHE_NAME` in `public/sw.js` (`elilain-shell-v1` -> `v2`) so old
   cached assets are dropped.
3. Redeploy the export (copy it over the served directory).
4. On the phone, close and reopen the PWA. The new service worker installs on
   the next load; a second reopen may be needed on iOS to pick it up.

Without HTTPS (no service worker) the PWA simply reloads from the server, so
step 2 only matters for the offline setup.

## 7. Native builds

The native app is unchanged: `npx expo run:android` / `npx expo run:ios`, or
the existing APK. Over-the-air JS updates for native builds still use
expo-updates; on web the Settings screen explains that redeploying the web
build is the update path.
