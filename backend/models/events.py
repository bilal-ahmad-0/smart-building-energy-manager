"""Immutable event-log entries."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

SEVERITIES = ("info", "success", "warning", "critical")
CATEGORIES = ("device_on", "device_off", "request_rejected", "warning", "manual",
              "rules", "config", "occupancy", "simulation", "scenario", "system")


@dataclass(frozen=True)
class EventLog:
    """One thing that happened in the system.

    ``details`` is normalised to a tuple of ``(key, value)`` string pairs so the
    record is deeply immutable; use :meth:`details_dict` for a fresh dict copy.
    """

    id: int
    timestamp: float
    category: str
    severity: str
    description: str
    room: str | None = None
    agent: str | None = None
    status: str = "info"
    details: tuple[tuple[str, str], ...] = ()

    def __post_init__(self) -> None:
        if self.severity not in SEVERITIES:
            raise ValueError(f"severity must be one of {SEVERITIES}")
        if not self.category:
            raise ValueError("category must not be empty")
        raw = self.details.items() if isinstance(self.details, Mapping) else self.details
        object.__setattr__(self, "details", tuple((str(k), str(v)) for k, v in raw))

    def details_dict(self) -> dict[str, str]:
        """Fresh copy of the details; mutating it does not change the event."""
        return dict(self.details)

    def to_dict(self) -> dict[str, Any]:
        return {"id": self.id, "timestamp": self.timestamp, "category": self.category,
                "severity": self.severity, "description": self.description, "room": self.room,
                "agent": self.agent, "status": self.status, "details": self.details_dict()}
