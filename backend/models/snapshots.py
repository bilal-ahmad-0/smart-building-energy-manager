"""Immutable point-in-time views of rooms and the whole building."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from backend.models.telemetry import DeviceReading


@dataclass(frozen=True)
class RoomSnapshot:
    """Read-only view of one room.  Safe to hand to agents, the API and the UI."""

    name: str
    temperature: float
    target_temperature: float
    occupancy: bool
    devices: tuple[DeviceReading, ...]
    timestamp: float

    def __post_init__(self) -> None:
        object.__setattr__(self, "devices", tuple(self.devices))  # defensive copy
        if not self.name:
            raise ValueError("room name must not be empty")

    @property
    def power_w(self) -> float:
        return sum(d.watts for d in self.devices)

    def is_on(self, device: str) -> bool:
        """True if the named device is currently on (False for unknown names)."""
        return any(d.device == device and d.on for d in self.devices)

    def device_states(self) -> dict[str, bool]:
        """Fresh ``{device: on}`` dict (a copy)."""
        return {d.device: d.on for d in self.devices}

    def to_dict(self) -> dict[str, Any]:
        return {"name": self.name, "temperature": round(self.temperature, 2),
                "target_temperature": self.target_temperature, "occupancy": self.occupancy,
                "power_w": self.power_w, "devices": [d.to_dict() for d in self.devices]}


@dataclass(frozen=True)
class BuildingSnapshot:
    """Read-only view of the entire building at one instant."""

    timestamp: float
    limit_w: float
    rooms: tuple[RoomSnapshot, ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "rooms", tuple(self.rooms))
        if self.limit_w <= 0:
            raise ValueError("limit_w must be > 0")

    @property
    def total_w(self) -> float:
        return sum(r.power_w for r in self.rooms)

    @property
    def available_w(self) -> float:
        return self.limit_w - self.total_w

    @property
    def utilization(self) -> float:
        return self.total_w / self.limit_w

    @property
    def occupied_rooms(self) -> int:
        return sum(1 for r in self.rooms if r.occupancy)

    @property
    def active_devices(self) -> int:
        return sum(1 for r in self.rooms for d in r.devices if d.on)

    def room(self, name: str) -> RoomSnapshot:
        for r in self.rooms:
            if r.name == name:
                return r
        raise KeyError(name)

    def power_by_device(self) -> dict[str, float]:
        out: dict[str, float] = {}
        for r in self.rooms:
            for d in r.devices:
                out[d.device] = out.get(d.device, 0.0) + d.watts
        return out

    def to_dict(self) -> dict[str, Any]:
        return {"timestamp": self.timestamp, "limit_w": self.limit_w, "total_w": self.total_w,
                "available_w": self.available_w, "utilization": self.utilization,
                "occupied_rooms": self.occupied_rooms, "active_devices": self.active_devices,
                "power_by_device": self.power_by_device(),
                "rooms": [r.to_dict() for r in self.rooms]}
