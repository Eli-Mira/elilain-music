# EliLain-Music

[![License: Prosperity 3.0](https://img.shields.io/badge/License-Prosperity%203.0-blue.svg)](LICENSE)

A local music downloader with a PySide6 + QML desktop app and a matching browser dashboard. Pulls audio from YouTube, YouTube Music, SoundCloud, and resolves Spotify links to free sources. No account, no API key, no cloud service, no paywall.

---

## Quick start

```bash
# from the repo root
python -m pip install -e ".[dev]"

python -m elilain_music.cli doctor     # check the environment
python -m elilain_music.gui            # desktop app
python -m elilain_music.web            # browser dashboard at http://127.0.0.1:8081
```

Or double-click `launch-gui.bat` / `launch-web.bat` on Windows.

---

## Architecture

```mermaid
flowchart TB
    subgraph CLI[CLI]
        CLIDown[down]
        CLIInfo[info]
        CLIGui[gui]
        CLIWeb[web]
        CLIDoc[doctor]
    end

    subgraph GUI[Desktop App]
        QML[Qt Quick UI]
        Bridge[QObject Bridge]
        Worker[QThread Worker]
    end

    subgraph WEB[Browser Dashboard]
        FastAPI[FastAPI Server]
        Assets[HTML + Palette]
        JobStore[In-memory Job Store]
    end

    subgraph ENGINE[Core Engine]
        Downloader[Downloader]
        Config[EngineConfig]
        Models[Track, Playlist, Quality, Source]
        Spotify[Spotify Resolver]
    end

    CLIDown --> Downloader
    CLIInfo --> Spotify
    CLIGui --> QML
    CLIWeb --> FastAPI
    QML --> Bridge
    Bridge --> Worker
    Worker --> Downloader
    FastAPI --> JobStore
    FastAPI --> Downloader
    Assets --> FastAPI
    Spotify --> Downloader
    Downloader --> ytdlp[yt-dlp Python API]
    Config --> Downloader
    Models --> Downloader
```

---

## The three ways in

### Desktop app

```bash
python -m elilain_music.gui
```

Paste a link or type a search, pick a quality, hit Download. Live speed and ETA, per-item status, working Stop button, dark/light theme that persists.

The desktop frontend is Qt Quick, not an embedded browser or a recoloured QWidget window. Custom buttons, keycaps, toggles and format controls share a typed palette with the browser. Your supplied portrait, scene and banner are bundled locally; there are no hotlinked artwork or web-font dependencies. Downloads still require an internet connection.

**Shortcuts:** `Ctrl L` focuses/selects the source, `Enter` or `Ctrl Enter` starts a transfer, `Ctrl T` switches themes, `Esc` stops the active transfer. CRT motion is optional and off by default.

Closing during a transfer requests cancellation and waits asynchronously for the worker thread to finish; it does not destroy a running QThread or freeze the interface. A queue row is only marked Saved after a nonempty output file has been verified.

### Browser dashboard

```bash
python -m elilain_music.web            # http://127.0.0.1:8081
python -m elilain_music.web --port 9000
```

Same engine, same theme tokens as the desktop app. Binds to `127.0.0.1` only.

### CLI

```bash
# by link
python -m elilain_music.cli down "https://youtube.com/watch?v=..."

# by search
python -m elilain_music.cli down "billie eilish bad guy" --search

# Spotify (resolved to a free source)
python -m elilain_music.cli down "https://open.spotify.com/track/..."

# what does this link resolve to? downloads nothing
python -m elilain_music.cli info "spotify:track:4cOdK2wGLETKBW3PvgPWqT"

# quality + parallelism + destination
python -m elilain_music.cli down "<url>" -q lossless -j 4 -o "D:/Music"

# is everything installed?
python -m elilain_music.cli doctor
```

---

## Quality presets

| Preset   | Container | Notes |
|----------|-----------|-------|
| `low`    | opus      | ~96 kbps, smallest files |
| `medium` | opus      | ~192 kbps |
| `high`   | **mp3**   | ~320 kbps, re-encoded — maximum compatibility |
| `best`   | *source codec* | highest available bitrate, **no re-encode** |
| `lossless` | flac    | when the source has it |

`best` deliberately does not force mp3. Converting to mp3 would throw away the very bitrate the format selector just chose, so it hands you the original stream instead.

---

## Requirements

- Python 3.10+
- **ffmpeg** — required for audio conversion, tag embedding and cover art. `doctor` finds it on PATH or in the Hermes tools directory: `%LOCALAPPDATA%\hermes\tools\ffmpeg-*/bin/ffmpeg.exe`
- `yt-dlp`, `PySide6`, `fastapi`, `uvicorn`, `requests`, `pydantic` — all via pip

Without ffmpeg the app still runs, but you get the raw stream with no tags.

---

## Settings

Stored at `%LOCALAPPDATA%\EliLain-Music\settings.json`:

```json
{
  "theme": "dark",
  "quality": "high",
  "parallel": 4,
  "fragments": 8,
  "output_dir": "C:\\Users\\you\\Music\\EliLain",
  "embed_metadata": true,
  "embed_thumbnail": true,
  "overwrite": false
}
```

Writes are atomic, unknown keys are rejected, out-of-range numbers are clamped, and a corrupt file falls back to defaults instead of crashing.

---

## Tests

```bash
python -m pytest                      # offline regression suite
ELM_LIVE=1 python -m pytest          # opt-in source-service integration tests
python -m ruff check .                # lint
python tools/render_qml.py out/qml/  # real QML pixels, both modes and window sizes
python tools/render_check.py out/    # legacy QWidget regression renderer
python tools/serve_uiqa.py            # isolated loopback browser QA server
python tools/render_web.py "%LOCALAPPDATA%/hermes/cache/scratch/elilain-browser-preview"
```

`tools/render_qml.py` instantiates the real QML engine, renders dark and light modes at 1340×940 and 1120×820, samples actual background pixels, checks control bounds, repeats theme switching, and fails on QML diagnostics.

`tools/render_web.py` uses the Chromium engine bundled with PySide6 QtWebEngine to render the real HTTP dashboard at desktop, 390px and 320px widths. It checks image loading, horizontal reflow, validation, persisted theme switching and the keyboard shortcut. QA settings are isolated from the user's settings.

The QML lifecycle tests exercise actual QThreads and Qt mouse/key events without network access, including deferred close, cancellation and failed/empty results.

---

## Legal note

This tool downloads content that is publicly accessible. What you do with it is your responsibility: respect copyright in your jurisdiction, and only download material you have the right to keep. Spotify audio itself is never downloaded — only its public metadata is read, and the audio comes from a different source.

---

## License

Code: [Prosperity Public License 3.0](LICENSE) — free for noncommercial use, with a thirty-day trial for commercial use. User-supplied Lain artwork remains © its respective rights holders and is **not** covered by the code license. Author credits and redistribution permissions have not been verified; see `elilain_music/assets/CREDITS.md`.