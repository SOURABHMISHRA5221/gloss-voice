"""A daily cap on Gemini calls for the public deploy, resetting at midnight IST.

Counted before each call, so a burst can't overshoot. One /api/explain or /api/recheck that
reaches the model counts once (its internal retries included). Answers that need no model
(an ambiguous "this" offering choices, a missing key, a bad request) don't count.
The count lives in memory per instance: see docs/streams/v-core.md for what that means.
"""

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Callable, TypeVar

from pydantic import BaseModel

from app.errors import ApiError
from app.llm import LLM

log = logging.getLogger("gloss.cap")

IST = timezone(timedelta(hours=5, minutes=30))  # India has no daylight saving time
DAILY_CAP_MESSAGE = "Gloss is busy right now, please try again later."

T = TypeVar("T", bound=BaseModel)


def _now_ist() -> datetime:
    return datetime.now(IST)


class DailyCap:
    def __init__(self, limit: int, clock: Callable[[], datetime] = _now_ist, *, label: str = "Gemini calls") -> None:
        self._limit = limit
        self._clock = clock
        self._label = label
        self._day: date | None = None
        self._used = 0

    @property
    def used(self) -> int:
        return self._used

    def acquire(self, amount: int = 1) -> bool:
        """Take `amount` units of today's cap (calls, or characters for TTS); False if they don't fit."""
        today = self._clock().astimezone(IST).date()
        if today != self._day:
            self._day, self._used = today, 0
        if self._used + amount > self._limit:
            return False
        self._used += amount
        if self._used == self._limit:
            log.warning("Daily cap of %d %s reached for %s IST", self._limit, self._label, today.isoformat())
        return True


class CappedLLM:
    """Wraps the model: each call takes one unit of today's cap first."""

    def __init__(self, inner: LLM, cap: DailyCap) -> None:
        self._inner = inner
        self.cap = cap

    async def generate(self, system: str, prompt: str, schema: type[T]) -> T:
        if not self.cap.acquire():
            raise ApiError("daily_cap", DAILY_CAP_MESSAGE, 503)
        return await self._inner.generate(system, prompt, schema)
