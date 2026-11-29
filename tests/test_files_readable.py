"""Every served or loaded file can be read by whoever runs the app.

In the image this runs as the non-root gloss user (`docker compose run --rm app pytest`), so a file
copied in with a local mode such as 600 fails here instead of as an empty 502 in production.
"""

from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
SERVED_DIRS = ("web", "brand", "data", "samples")


@pytest.mark.parametrize("name", SERVED_DIRS)
def test_every_file_under_served_dirs_is_readable(name: str):
    base = ROOT / name
    if not base.is_dir():
        pytest.skip(f"{name}/ not present")
    unreadable = []
    count = 0
    for path in base.rglob("*"):
        try:
            if path.is_dir():
                list(path.iterdir())  # directories must be traversable too
            else:
                path.read_bytes()
                count += 1
        except OSError as exc:
            unreadable.append(f"{path.relative_to(ROOT)}: {exc.strerror}")
    assert unreadable == []
    assert count > 0, f"{name}/ has no files"
