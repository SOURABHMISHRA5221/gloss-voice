"""A small in-memory sliding-window limit, so a runaway client can't run up model costs."""

import time
from collections import deque


class RateLimiter:
    def __init__(self, per_minute: int) -> None:
        self._per_minute = per_minute
        self._hits: deque[float] = deque()

    def allow(self) -> bool:
        now = time.monotonic()
        while self._hits and now - self._hits[0] > 60:
            self._hits.popleft()
        if len(self._hits) >= self._per_minute:
            return False
        self._hits.append(now)
        return True
