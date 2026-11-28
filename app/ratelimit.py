"""Per-client sliding-window rate limit for the model routes (public deploy).

Memory is bounded: clients idle for a whole window are dropped, and the table never holds more
than `max_clients` entries (least recently seen go first).
"""

import time
from collections import OrderedDict, deque
from typing import Callable

WINDOW_S = 60.0
MAX_CLIENTS = 10_000
MAX_IP_LENGTH = 64


def _bare_ip(entry: str) -> str:
    """Strip an IPv6 bracket form ("[::1]:443") or an IPv4 port ("1.2.3.4:80")."""
    entry = entry.strip()
    if entry.startswith("[") and "]" in entry:
        return entry[1 : entry.index("]")]
    if entry.count(":") == 1:
        return entry.split(":")[0]
    return entry


def client_ip(forwarded_for: str | None, peer: str | None, trust_forwarded_for: bool) -> str:
    """The client address to rate-limit on.

    On Cloud Run (trust_forwarded_for) Google's front end appends the address it saw to
    X-Forwarded-For, so the LAST entry is the real client; earlier entries are whatever the
    client sent and are ignored. Everywhere else the header is ignored and the socket peer is used.
    """
    if trust_forwarded_for and forwarded_for:
        entries = [e for e in forwarded_for.split(",") if e.strip()]
        if entries:
            return _bare_ip(entries[-1])[:MAX_IP_LENGTH] or "unknown"
    return (peer or "unknown")[:MAX_IP_LENGTH]


class PerClientLimiter:
    def __init__(
        self,
        per_window: int,
        *,
        window_s: float = WINDOW_S,
        max_clients: int = MAX_CLIENTS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._per_window = per_window
        self._window_s = window_s
        self._max_clients = max_clients
        self._clock = clock
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()  # least recently seen first

    def __len__(self) -> int:
        return len(self._hits)

    def allow(self, client: str) -> bool:
        now = self._clock()
        self._evict(now)
        hits = self._hits.pop(client, None) or deque()
        self._hits[client] = hits  # re-insert at the most recently seen end
        while hits and now - hits[0] >= self._window_s:
            hits.popleft()
        if len(hits) >= self._per_window:
            return False
        hits.append(now)
        return True

    def _evict(self, now: float) -> None:
        while self._hits:
            oldest_hits = next(iter(self._hits.values()))
            idle = not oldest_hits or now - oldest_hits[-1] >= self._window_s
            if not idle and len(self._hits) < self._max_clients:
                return
            self._hits.popitem(last=False)
