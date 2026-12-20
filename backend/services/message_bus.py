"""A tiny thread-safe publish/subscribe bus (backend -> WebSocket hub)."""
from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from typing import Any

log = logging.getLogger(__name__)
Subscriber = Callable[[dict[str, Any]], None]


class MessageBus:
    """Fan-out of JSON-serialisable messages ``{"type": ..., "data": ...}``.

    Subscribers must be quick and non-blocking (the WebSocket hub only enqueues).
    Lock hierarchy: callers may hold the controller lock while publishing; subscribers
    must therefore never call back into the controller.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: list[Subscriber] = []

    def subscribe(self, fn: Subscriber) -> None:
        """Register a subscriber. Post: it receives every later message."""
        with self._lock:
            self._subscribers.append(fn)

    def publish(self, msg_type: str, data: Any) -> None:
        """Deliver ``{"type": msg_type, "data": data}`` to all subscribers; one failing subscriber never blocks the others."""
        with self._lock:
            subscribers = tuple(self._subscribers)
        message = {"type": msg_type, "data": data}
        for fn in subscribers:
            try:
                fn(message)
            except Exception:  # pragma: no cover - defensive
                log.exception("bus subscriber failed")
