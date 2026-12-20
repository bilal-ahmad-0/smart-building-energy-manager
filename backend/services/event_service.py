"""Thread-safe event log."""
from __future__ import annotations

import threading
import time
from collections import deque
from collections.abc import Mapping
from typing import Any

from backend.models.events import EventLog
from backend.services.message_bus import MessageBus


class EventService:
    """Append-only, bounded, thread-safe store of :class:`EventLog` records.

    Lock hierarchy: PowerController lock -> EventService lock -> MessageBus lock.
    EventService never calls the controller, so no cycle (deadlock) is possible.
    """

    def __init__(self, bus: MessageBus | None = None, max_events: int = 5000) -> None:
        self._lock = threading.Lock()
        self._events: deque[EventLog] = deque(maxlen=max_events)
        self._next_id = 1
        self._bus = bus

    def publish(self, category: str, description: str, *, severity: str = "info",
                room: str | None = None, agent: str | None = None, status: str = "info",
                details: Mapping[str, Any] | None = None) -> EventLog:
        """Record an event and broadcast it.

        Raises: ValueError for an invalid severity/category (from EventLog).
        Post: the event is stored (until evicted by the size bound) with a unique, increasing id.
        """
        with self._lock:
            event = EventLog(self._next_id, time.time(), category, severity, description,
                             room, agent, status, dict(details or {}))
            self._next_id += 1
            self._events.append(event)
        if self._bus is not None:
            self._bus.publish("event", event.to_dict())
        return event

    def query(self, *, room: str | None = None, category: str | None = None,
              severity: str | None = None, agent: str | None = None,
              since: float | None = None, limit: int = 200) -> tuple[EventLog, ...]:
        """Newest-first events matching all given filters (new tuple; at most ``limit``)."""
        with self._lock:
            snapshot = tuple(self._events)
        out: list[EventLog] = []
        for ev in reversed(snapshot):
            if room and ev.room != room:
                continue
            if category and ev.category != category:
                continue
            if severity and ev.severity != severity:
                continue
            if agent and ev.agent != agent:
                continue
            if since is not None and ev.timestamp < since:
                continue
            out.append(ev)
            if len(out) >= limit:
                break
        return tuple(out)

    def all_since(self, since: float | None) -> tuple[EventLog, ...]:
        """Oldest-first events at or after ``since`` (all when ``None``)."""
        with self._lock:
            return tuple(e for e in self._events if since is None or e.timestamp >= since)

    def clear(self) -> None:
        """Drop all events (used on reset). Ids keep increasing."""
        with self._lock:
            self._events.clear()
