FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /srv

# Dev requirements include pytest, so `docker compose run --rm app pytest` works.
COPY requirements.txt requirements-dev.txt ./
RUN pip install -r requirements-dev.txt

# .dockerignore keeps .env and other local files out of the image.
COPY . .

# A local file saved with mode 600 must never break the image: the gloss user below could stat it
# but not read it (FileResponse then sends a length and no body). Make everything readable and
# every directory traversable.
RUN chmod -R a+rX /srv

RUN useradd --create-home --uid 10001 gloss
USER gloss

# Listens on $PORT (Cloud Run sets it), default 8000. The health check reads the same variable.
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD python -c "import urllib.request; from app.config import server_port; urllib.request.urlopen(f'http://127.0.0.1:{server_port()}/api/health', timeout=2)"

CMD ["python", "-m", "app"]
