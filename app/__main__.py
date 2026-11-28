"""Start the server: `python -m app`. Listens on $PORT (Cloud Run sets it), default 8000."""

import uvicorn

from app.config import server_port


def main() -> None:
    # Proxy headers are read by the app itself (see client_ip in app/main.py), never by uvicorn.
    uvicorn.run("app.main:app", host="0.0.0.0", port=server_port(), access_log=False, proxy_headers=False)


if __name__ == "__main__":
    main()
