"""Validated, immutable system settings (Pydantic)."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.core.devices import DeviceRatings


class RoomConfig(BaseModel):
    """Per-room configuration used by the simulator and the controller."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str = Field(min_length=1, max_length=40)
    target_temperature_c: float = Field(24.0, ge=16, le=30)
    initial_temperature_c: float = Field(24.0, ge=10, le=45)
    initial_occupancy: bool = False
    occupancy_bias: float = Field(0.5, ge=0, le=1, description="long-run fraction of time occupied")
    heat_factor: float = Field(1.0, ge=0, le=3, description="how strongly people/equipment heat the room")


class DeviceRatingsConfig(BaseModel):
    """Power draw per device type in watts."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    lights_w: float = Field(20.0, gt=0, le=20000)
    fan_w: float = Field(60.0, gt=0, le=20000)
    ac_w: float = Field(1000.0, gt=0, le=20000)

    def to_ratings(self) -> DeviceRatings:
        return DeviceRatings(lights=self.lights_w, fan=self.fan_w, ac=self.ac_w)


class SystemSettings(BaseModel):
    """Every user-configurable value of the building, in one immutable object."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    power_limit_w: float = Field(3000.0, ge=100, le=100000)
    device_ratings: DeviceRatingsConfig = DeviceRatingsConfig()
    simulation_speed: float = Field(1.0, ge=0.25, le=10)
    ambient_min_c: float = Field(25.0, ge=0, le=50)
    ambient_max_c: float = Field(32.0, ge=0, le=50)
    occupancy_change_prob: float = Field(0.04, ge=0, le=0.5)
    warning_threshold_pct: float = Field(80.0, ge=10, le=99)
    critical_threshold_pct: float = Field(95.0, ge=11, le=100)
    retry_cooldown_ticks: int = Field(6, ge=1, le=120)
    manual_hold_seconds: float = Field(30.0, ge=0, le=600)
    rooms: tuple[RoomConfig, ...] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def _cross_field_checks(self) -> "SystemSettings":
        if self.ambient_min_c >= self.ambient_max_c:
            raise ValueError("ambient_min_c must be lower than ambient_max_c")
        if self.warning_threshold_pct >= self.critical_threshold_pct:
            raise ValueError("warning_threshold_pct must be lower than critical_threshold_pct")
        names = [r.name.strip().lower() for r in self.rooms]
        if len(set(names)) != len(names):
            raise ValueError("room names must be unique")
        return self

    def room(self, name: str) -> RoomConfig:
        for room in self.rooms:
            if room.name == name:
                return room
        raise KeyError(name)


def default_settings() -> SystemSettings:
    """The default three-room building from the project brief."""
    return SystemSettings(
        rooms=(
            RoomConfig(name="Office", target_temperature_c=24, initial_temperature_c=24.5,
                       initial_occupancy=True, occupancy_bias=0.75, heat_factor=1.0),
            RoomConfig(name="Laboratory", target_temperature_c=23, initial_temperature_c=27.0,
                       initial_occupancy=True, occupancy_bias=0.7, heat_factor=1.7),
            RoomConfig(name="Conference Room", target_temperature_c=24, initial_temperature_c=23.0,
                       initial_occupancy=False, occupancy_bias=0.35, heat_factor=1.3),
        )
    )
