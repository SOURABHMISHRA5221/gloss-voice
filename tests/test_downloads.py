"""The Wispr dictionary downloads; nothing else in data/ is served as a raw file."""

from pathlib import Path

import pytest

from tests.conftest import MISSING_DIR, make_client

REAL_DATA = Path(__file__).resolve().parent.parent / "data"


@pytest.fixture
def data(tmp_path: Path) -> Path:
    d = tmp_path / "data"
    d.mkdir()
    (d / "wispr-dictionary.csv").write_text("repo rate\nexpense ratio\n", encoding="utf-8")
    (d / "wispr-dictionary.txt").write_text("repo rate\nexpense ratio\n", encoding="utf-8")
    (d / "graph.json").write_text('{"secret": "graph"}', encoding="utf-8")
    return d


@pytest.fixture
def web(tmp_path: Path) -> Path:
    w = tmp_path / "web"
    w.mkdir()
    (w / "index.html").write_text("<h1>APP</h1>", encoding="utf-8")
    return w


def test_csv_downloads_as_an_attachment(data: Path, web: Path):
    r = make_client(data_dir=data, web_dir=web).get("/wispr-dictionary.csv")
    assert r.status_code == 200
    assert r.headers["content-type"] == "text/csv; charset=utf-8"
    assert r.headers["content-disposition"] == 'attachment; filename="gloss-voice-wispr-dictionary.csv"'
    assert r.text.startswith("repo rate")


def test_txt_serves_as_plain_text(data: Path, web: Path):
    r = make_client(data_dir=data, web_dir=web).get("/wispr-dictionary.txt")
    assert r.status_code == 200
    assert r.headers["content-type"] == "text/plain; charset=utf-8"
    assert "content-disposition" not in r.headers
    assert "expense ratio" in r.text


def test_head_requests_get_the_same_headers(data: Path, web: Path):
    client = make_client(data_dir=data, web_dir=web)
    r = client.head("/wispr-dictionary.csv")
    assert r.status_code == 200 and r.headers["content-type"] == "text/csv; charset=utf-8"
    assert "attachment" in r.headers["content-disposition"]
    assert client.head("/wispr-dictionary.txt").status_code == 200


def test_missing_dictionary_is_404(web: Path):
    client = make_client(data_dir=MISSING_DIR, web_dir=web)
    for path in ("/wispr-dictionary.csv", "/wispr-dictionary.txt"):
        r = client.get(path)
        assert (r.status_code, r.json()["code"]) == (404, "not_found"), path


def test_nothing_else_in_data_is_served_raw(data: Path, web: Path):
    client = make_client(data_dir=data, web_dir=web)
    for path in ("/data/graph.json", "/graph.json", "/data/wispr-dictionary.csv",
                 "/wispr-dictionary.csv/../graph.json", "/data/personas.json"):
        assert client.get(path).status_code == 404, path


@pytest.mark.skipif(not (REAL_DATA / "wispr-dictionary.csv").is_file(), reason="real dictionary not present")
def test_real_dictionary_files_serve():
    client = make_client(data_dir=REAL_DATA)
    assert client.get("/wispr-dictionary.csv").status_code == 200
    assert client.get("/wispr-dictionary.txt").status_code == 200
    assert client.get("/data/graph.json").status_code == 404
    assert client.get("/api/graph").status_code == 200  # the graph stays behind the API
