"""Landing at "/", the app at "/app", static files, and that /api and /brand are unaffected."""

from pathlib import Path

import pytest

from app.main import BRAND_DIR
from tests.conftest import make_client


@pytest.fixture
def web(tmp_path: Path) -> Path:
    (tmp_path / "index.html").write_text("<h1>APP HOME</h1>", encoding="utf-8")
    (tmp_path / "landing.html").write_text("<h1>LANDING</h1>", encoding="utf-8")
    (tmp_path / "styles.css").write_text("body{}", encoding="utf-8")
    (tmp_path / "app.js").write_text("export {};", encoding="utf-8")
    (tmp_path / "landing").mkdir()
    (tmp_path / "landing" / "shot.png").write_bytes(b"\x89PNG fake")
    return tmp_path


def test_root_serves_the_landing_when_present(web: Path):
    r = make_client(web_dir=web).get("/")
    assert r.status_code == 200 and "LANDING" in r.text
    assert "default-src 'self'" in r.headers["content-security-policy"]


def test_head_on_pages_follows_the_same_routes(web: Path):
    client = make_client(web_dir=web)
    landing_len = len((web / "landing.html").read_bytes())
    app_len = len((web / "index.html").read_bytes())
    assert int(client.head("/").headers["content-length"]) == landing_len  # the landing, not index.html
    assert int(client.head("/app").headers["content-length"]) == app_len
    assert client.head("/app/", follow_redirects=False).status_code == 307


def test_root_falls_back_to_the_app_without_a_landing(web: Path):
    (web / "landing.html").unlink()
    assert "APP HOME" in make_client(web_dir=web).get("/").text


def test_app_route_serves_the_app_with_query_kept(web: Path):
    client = make_client(web_dir=web)
    for path in ("/app", "/app?mock=1"):
        r = client.get(path)
        assert r.status_code == 200 and "APP HOME" in r.text, path
        assert r.headers["x-content-type-options"] == "nosniff"


def test_app_slash_redirects_to_app(web: Path):
    client = make_client(web_dir=web)
    r = client.get("/app/", follow_redirects=False)
    assert (r.status_code, r.headers["location"]) == (307, "/app")
    r = client.get("/app/?mock=1", follow_redirects=False)
    assert r.headers["location"] == "/app?mock=1"


def test_static_files_keep_their_paths(web: Path):
    client = make_client(web_dir=web)
    assert client.get("/styles.css").status_code == 200
    assert client.get("/app.js").status_code == 200
    assert client.get("/landing/shot.png").status_code == 200
    assert client.get("/index.html").status_code == 200
    assert client.get("/missing.js").status_code == 404


def test_api_and_brand_are_unaffected(web: Path):
    client = make_client(web_dir=web)
    assert client.get("/api/health").json()["ok"] is True
    assert client.get("/api/nope").json()["code"] == "not_found"
    font = sorted(p.name for p in (BRAND_DIR / "fonts").glob("*.woff2"))[0]
    assert client.get(f"/brand/fonts/{font}").headers["content-type"] == "font/woff2"
