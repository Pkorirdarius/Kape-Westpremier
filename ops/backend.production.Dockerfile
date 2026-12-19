# syntax=docker/dockerfile:1
# Production backend image. The base is pinned by digest so rebuilds cannot
# silently move to a different patch release. No staging defaults are present:
# secrets, hosts and provider credentials must come from the deployment env.
FROM python:3.14-slim@sha256:f184ac0582d6fbb935f7398493e0e2dc0a378afb0ee0ce9fe9cf42529e419f76

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DJANGO_SETTINGS_MODULE=config.settings.prod

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY backend/ /app/

# Defence in depth: .dockerignore excludes these already, but never ship a
# developer's local database, sample payment proofs or coverage artifacts.
RUN rm -f /app/db.sqlite3 /app/db.sqlite3-journal /app/.coverage /app/coverage.xml \
    && rm -rf /app/media /app/staticfiles /app/logs

# Run as an unprivileged user; only the writable directories are owned by it.
RUN groupadd --gid 10001 app \
    && useradd --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app \
    && mkdir -p /app/staticfiles /app/media \
    && chown -R app:app /app/staticfiles /app/media

USER 10001:10001

EXPOSE 8000

CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "2", "--timeout", "60"]
