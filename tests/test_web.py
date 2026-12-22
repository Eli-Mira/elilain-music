"""API tests for the web dashboard — FastAPI TestClient, no server needed."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from elilain_music.web.assets import render
from elilain_music.web.main import create_app


@pytest.fixture()
def client():
    return TestClient(create_app())


# ==================================================================== #
# health / meta
# ==================================================================== #
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["yt_dlp"]
    assert isinstance(body["ffmpeg"], bool)


def test_palettes_expose_both_modes(client):
    body = client.get("/api/palettes").json()
    assert set(body) == {"dark", "light"}
    assert body["dark"]["accent"] != body["light"]["accent"]
    # every palette must define the full token set the template substitutes
    for mode, pal in body.items():
        for key in ("bg_top", "surface", "text", "accent", "signal", "ok", "err"):
            assert pal.get(key), f"{mode}.{key} missing"


def test_theme_endpoint_roundtrips(client):
    assert client.post("/api/theme", json={"mode": "light"}).json()["theme"] == "light"
    assert client.post("/api/theme", json={"mode": "nonsense"}).json()["theme"] == "dark"


# ==================================================================== #
# index
# ==================================================================== #
def test_index_renders_html(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "text/html" in r.headers["content-type"]
    assert "EliLain-Music" in r.text


def test_index_has_no_unsubstituted_placeholders(client):
    html = client.get("/").text
    assert "__" not in html.replace("__", "", 0) or "undefined" not in html
    # the template uses __TOKEN__ markers; none may survive rendering
    for marker in ("__BG_TOP__", "__ACCENT__", "__MODE__", "__SIGNAL__"):
        assert marker not in html, f"{marker} left unsubstituted"


def test_render_switches_palette():
    dark = render("dark")
    light = render("light")
    assert dark != light
    from elilain_music.gui.theme import DARK, LIGHT
    assert DARK.accent in dark
    assert LIGHT.accent in light


def test_index_uses_textcontent_not_innerhtml():
    """User input must reach the DOM only via textContent.

    Checks actual assignments, not the word "innerHTML" — the template mentions
    it in a comment explaining why it is avoided.
    """
    import re

    html = render("dark")
    # any `.innerHTML =` / `.innerHTML +=` assignment is a real sink
    assert not re.search(r"\.innerHTML\s*\+?=", html), "innerHTML assignment found"
    # outerHTML and document.write are equivalent sinks
    assert not re.search(r"\.outerHTML\s*\+?=", html), "outerHTML assignment found"
    assert "document.write" not in html
    # the rows are built with textContent
    assert re.search(r"\.textContent\s*=", html)


# ==================================================================== #
# jobs
# ==================================================================== #
def test_jobs_start_empty(client):
    assert client.get("/api/jobs").json()["jobs"] == []


def test_download_creates_a_job(client):
    r = client.post("/api/download", json={
        "url": "https://youtu.be/does-not-matter",
        "quality": "low",
    })
    assert r.status_code == 200
    job = r.json()
    assert job["state"] in ("queued", "running", "error", "done")
    assert job["quality"] == "low"
    assert job["id"]

    listed = client.get("/api/jobs").json()["jobs"]
    assert any(j["id"] == job["id"] for j in listed)


def test_download_rejects_empty_url(client):
    assert client.post("/api/download", json={"url": ""}).status_code == 422


def test_download_rejects_unknown_quality_by_falling_back(client):
    r = client.post("/api/download", json={"url": "https://youtu.be/x", "quality": "bogus"})
    assert r.status_code == 200
    assert r.json()["quality"] == "high"


def test_get_job_404s_for_unknown_id(client):
    assert client.get("/api/jobs/deadbeef").status_code == 404


def test_cancel_unknown_job_404s(client):
    assert client.post("/api/jobs/deadbeef/cancel").status_code == 404


def test_clear_finished_endpoint_exists(client):
    r = client.delete("/api/jobs/finished")
    assert r.status_code == 200
    assert "removed" in r.json()


def test_clear_all_jobs(client):
    client.post("/api/download", json={"url": "https://youtu.be/a"})
    client.post("/api/download", json={"url": "https://youtu.be/b"})
    assert client.delete("/api/jobs").json()["removed"] >= 2
    assert client.get("/api/jobs").json()["jobs"] == []


def test_job_public_shape_is_json_safe(client):
    client.post("/api/download", json={"url": "https://youtu.be/shape"})
    job = client.get("/api/jobs").json()["jobs"][0]
    for key in ("id", "url", "label", "quality", "state", "percent",
                "speed", "eta", "status_text", "path", "files", "error", "elapsed"):
        assert key in job
    assert isinstance(job["files"], list)


# ==================================================================== #
# mobile PWA mount
# ==================================================================== #
@pytest.fixture()
def mobile_export(tmp_path, monkeypatch):
    """A tiny stand-in for the exported EliLain PWA."""
    (tmp_path / "index.html").write_text("<!doctype html><title>EliLain</title>", encoding="utf-8")
    (tmp_path / "manifest.webmanifest").write_text('{"name": "EliLain"}', encoding="utf-8")
    (tmp_path / "downloader.html").write_text("<!doctype html><title>Downloader</title>", encoding="utf-8")
    monkeypatch.setenv("ELILAIN_MOBILE_WEB_DIR", str(tmp_path))
    return tmp_path


def test_mobile_pwa_is_served_when_configured(mobile_export):
    client = TestClient(create_app())
    index = client.get("/mobile/")
    assert index.status_code == 200
    assert "EliLain" in index.text
    assert client.get("/mobile/manifest.webmanifest").json() == {"name": "EliLain"}
    # clean URLs map onto the per-route HTML files of the static export
    assert "Downloader" in client.get("/mobile/downloader").text
    # the API keeps working next to the static mount
    assert client.get("/api/health").json()["ok"] is True


def test_mobile_mount_is_absent_without_an_export(monkeypatch, tmp_path):
    monkeypatch.setenv("ELILAIN_MOBILE_WEB_DIR", str(tmp_path / "missing"))
    client = TestClient(create_app())
    assert client.get("/mobile/").status_code == 404


def test_bind_args_default_to_localhost():
    from elilain_music.web.main import parse_bind_args

    assert parse_bind_args([]) == ("127.0.0.1", 8081)
    assert parse_bind_args(["--port", "9000"]) == ("127.0.0.1", 9000)
    assert parse_bind_args(["--host=0.0.0.0", "--port=8082"]) == ("0.0.0.0", 8082)
