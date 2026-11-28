"""brand/ served read-only at /brand/: content types, cache headers, no path traversal."""

from pathlib import Path

import pytest

from app.main import BRAND_DIR, FONT_CACHE
from tests.conftest import make_client

TRAVERSALS = (
    "/brand/../secret.txt",
    "/brand/%2e%2e/secret.txt",
    "/brand/..%2fsecret.txt",
    "/brand/fonts/../../secret.txt",
    "/brand/fonts/%2e%2e/%2e%2e/secret.txt",
    "/brand/%2e%2e%2fsecret.txt",
)
SENTINEL = "SENTINEL-OUTSIDE-BRAND"


def first_font() -> str:
    return sorted(p.name for p in (BRAND_DIR / "fonts").glob("*.woff2"))[0]


def test_font_serves_as_woff2_with_a_long_cache():
    r = make_client().get(f"/brand/fonts/{first_font()}")
    assert r.status_code == 200
    assert r.headers["content-type"] == "font/woff2"
    assert r.headers["cache-control"] == FONT_CACHE
    assert r.content[:4] == b"wOF2"


def test_mascot_and_licence_serve_with_the_right_types():
    client = make_client()
    svg = client.get("/brand/gloss-mascot.svg")
    assert svg.status_code == 200 and svg.headers["content-type"] == "image/svg+xml"
    assert "<svg" in svg.text
    ofl = client.get("/brand/fonts/OFL.txt")
    assert ofl.status_code == 200 and ofl.headers["content-type"].startswith("text/plain")
    assert "Open Font License" in ofl.text or "OFL" in ofl.text
    assert "max-age=31536000" not in ofl.headers["cache-control"]  # only fonts get the year


def test_brand_directories_are_not_listed():
    client = make_client()
    for path in ("/brand/", "/brand/fonts/", "/brand/nope.woff2"):
        assert client.get(path).status_code == 404, path


def test_real_app_never_serves_env_through_brand():
    client = make_client()
    for path in ("/brand/../.env", "/brand/%2e%2e/.env", "/brand/..%2f.env", "/brand/fonts/%2e%2e/%2e%2e/.env"):
        assert client.get(path).status_code == 404, path  # status only: never print a response body here


@pytest.fixture
def fake_root(tmp_path: Path) -> Path:
    (tmp_path / "brand" / "fonts").mkdir(parents=True)
    (tmp_path / "brand" / "fonts" / "x-v1.woff2").write_bytes(b"wOF2fake")
    (tmp_path / "secret.txt").write_text(SENTINEL, encoding="utf-8")
    return tmp_path


@pytest.mark.parametrize("path", TRAVERSALS)
def test_path_traversal_out_of_brand_is_refused(fake_root: Path, path: str):
    client = make_client(brand_dir=fake_root / "brand")
    assert client.get("/brand/fonts/x-v1.woff2").status_code == 200
    r = client.get(path)
    assert r.status_code == 404
    assert SENTINEL not in r.text


def test_missing_brand_dir_does_not_break_the_app(tmp_path: Path):
    client = make_client(brand_dir=tmp_path / "no-brand")
    assert client.get("/api/health").json()["ok"] is True
    assert client.get("/brand/gloss-mascot.svg").status_code == 404
