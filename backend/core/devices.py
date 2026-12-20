"""Device types and their (immutable) power ratings."""
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

from backend.utils.validation import require_finite_number


class DeviceType(str, Enum):
    """The three controllable device kinds present in every room."""

    LIGHTS = "lights"
    FAN = "fan"
    AC = "ac"

    @property
    def essential(self) -> bool:
        """Lights are *essential*; fans and ACs are refused first when the building is near its limit."""
        return self is DeviceType.LIGHTS


def parse_device(value: str) -> DeviceType:
    """Convert text such as ``"AC"`` to a ``DeviceType``.

    Raises:
        ValueError: if the text is not a known device.
    """
    if isinstance(value, DeviceType):  # DeviceType is a str subclass: str(member) is "DeviceType.LIGHTS" on 3.11+
        return value
    try:
        return DeviceType(str(value).strip().lower())
    except ValueError as exc:
        raise ValueError(f"unknown device '{value}'") from exc


@dataclass(frozen=True)
class DeviceRatings:
    """Immutable power draw (watts) of each device type.

    RI: every rating is a finite number > 0.
    """

    lights: float = 20.0
    fan: float = 60.0
    ac: float = 1000.0

    def __post_init__(self) -> None:
        for name in ("lights", "fan", "ac"):
            value = require_finite_number(getattr(self, name), f"{name} rating", minimum=0.001)
            object.__setattr__(self, name, value)

    def watts(self, device: DeviceType) -> float:
        """Return the draw in watts of ``device`` when switched on."""
        return getattr(self, device.value)

    def as_dict(self) -> dict[str, float]:
        """Return a fresh ``{device: watts}`` dict (safe for the caller to mutate)."""
        return {"lights": self.lights, "fan": self.fan, "ac": self.ac}
