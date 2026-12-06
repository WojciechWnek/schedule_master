FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Run as an unprivileged user.
RUN useradd --system --uid 10001 --no-create-home app
COPY --chown=app:app . .
USER app

EXPOSE 8000
# Production command: no --reload, and no migrations/seed here (the compose `migrate` service runs those once).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
