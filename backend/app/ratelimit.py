import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from .config import settings

# Sliding-window limiter, in memory and per process: good enough for a single instance.
# Behind a reverse proxy request.client is the proxy; forward the real IP before relying on this.
_hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def reset() -> None:
    _hits.clear()


def auth_rate_limit(request: Request) -> None:
    now = time.monotonic()
    key = (request.url.path, request.client.host if request.client else "unknown")
    window = _hits[key]
    while window and now - window[0] > settings.auth_rate_window_seconds:
        window.popleft()
    if len(window) >= settings.auth_rate_limit:
        retry = max(1, int(settings.auth_rate_window_seconds - (now - window[0])))
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts, try again later",
                            headers={"Retry-After": str(retry)})
    window.append(now)
