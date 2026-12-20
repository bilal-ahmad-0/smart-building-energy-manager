"""Immutable telemetry value objects (data-transfer objects)."""
from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any


def _pairs(value: Mapping | Iterable) -> tuple:
    """Defensive copy: turn a mapping/iterable of pairs into a tuple of tuples."""
    items = value.items() if isinstance(value, Mapping) else value
    return tuple((k, v) for k, v in items)


@dataclass(frozen=True)
class DeviceReading:
    """State and electrical draw of a single device at one instant.

    RI: ``watts`` finite and >= 0; ``watts == 0`` whenever ``on`` is False.
    """

    device: str
    on: bool
    watts: float

    def __post_init__(self) -> None:
        if not self.device:
            raise ValueError("device name must not be empty")
        if not math.isfinite(self.watts) or self.watts < 0:
            raise ValueError("watts must be finite and >= 0")
        if not self.on and self.watts != 0:
            raise ValueError("an OFF device cannot draw power")

    def to_dict(self) -> dict[str, Any]:
        return {"device": self.device, "on": self.on, "watts": self.watts}


@dataclass(frozen=True)
class TelemetryRecord:
    """One room's sensor reading at one simulation tick (immutable).

    ``devices`` is always stored as a tuple, even if the caller passed a list
    (defensive copy on the way in).
    """

    timestamp: float
    tick: int
    room: str
    temperature: float
    occupancy: bool
    power_w: float
    devices: tuple[DeviceReading, ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "devices", tuple(self.devices))
        if not self.room:
            raise ValueError("room must not be empty")
        if self.tick < 0:
            raise ValueError("tick must be >= 0")
        if not math.isfinite(self.temperature):
            raise ValueError("temperature must be finite")
        if abs(self.power_w - sum(d.watts for d in self.devices)) > 1e-6:
            raise ValueError("power_w must equal the sum of device watts")

    def device_states(self) -> dict[str, bool]:
        """Return a fresh dict ``{device: on}``; mutating it cannot affect this record."""
        return {d.device: d.on for d in self.devices}

    def to_dict(self) -> dict[str, Any]:
        return {"timestamp": self.timestamp, "tick": self.tick, "room": self.room,
                "temperature": self.temperature, "occupancy": self.occupancy,
                "power_w": self.power_w, "devices": [d.to_dict() for d in self.devices]}


@dataclass(frozen=True)
class PowerSample:
    """Whole-building electricity sample used for charts and analytics (immutable)."""

    timestamp: float
    tick: int
    total_w: float
    limit_w: float
    rooms: tuple[tuple[str, float], ...]
    devices: tuple[tuple[str, float], ...]
    occupancy: tuple[tuple[str, bool], ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "rooms", _pairs(self.rooms))
        object.__setattr__(self, "devices", _pairs(self.devices))
        object.__setattr__(self, "occupancy", _pairs(self.occupancy))
        if self.limit_w <= 0:
            raise ValueError("limit_w must be > 0")
        if not 0 <= self.total_w <= self.limit_w + 1e-6:
            raise ValueError("total_w must satisfy 0 <= total_w <= limit_w")

    @property
    def utilization(self) -> float:
        """Fraction (0..1) of the limit that is in use."""
        return self.total_w / self.limit_w

    def rooms_dict(self) -> dict[str, float]:
        return dict(self.rooms)

    def devices_dict(self) -> dict[str, float]:
        return dict(self.devices)

    def occupancy_dict(self) -> dict[str, bool]:
        return dict(self.occupancy)

    def to_dict(self) -> dict[str, Any]:
        return {"t": self.timestamp, "tick": self.tick, "total_w": self.total_w,
                "limit_w": self.limit_w, "utilization": self.utilization,
                "rooms": self.rooms_dict(), "devices": self.devices_dict(),
                "occupancy": self.occupancy_dict()}
