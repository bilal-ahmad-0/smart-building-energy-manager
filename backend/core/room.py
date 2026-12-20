"""RoomState -- abstract data type for the state of a single room."""
from __future__ import annotations

from backend.core.devices import DeviceRatings, DeviceType
from backend.models.snapshots import RoomSnapshot
from backend.models.telemetry import DeviceReading
from backend.utils.validation import require_bool, require_finite_number, require_name

MIN_TEMP_C = -20.0
MAX_TEMP_C = 60.0
MIN_TARGET_C = 10.0
MAX_TARGET_C = 35.0


class RoomState:
    """Mutable state of one room: environment readings plus on/off state of its devices.

    AF(_name, _temperature, _target, _occupancy, _devices) =
        the room called ``_name`` whose air is ``_temperature`` degrees Celsius, whose
        thermostat target is ``_target``, which is occupied iff ``_occupancy``, and in
        which device ``d`` is switched on iff ``_devices[d]``.

    RI:
        * ``_name`` is a non-empty string
        * ``MIN_TEMP_C <= _temperature <= MAX_TEMP_C`` and ``MIN_TARGET_C <= _target <= MAX_TARGET_C``
        * ``_occupancy`` is a bool
        * ``set(_devices) == set(DeviceType)`` and every value is a bool

    Rep exposure: nothing mutable is returned -- ``devices_on`` returns a new tuple and
    ``snapshot`` returns an immutable RoomSnapshot.

    Device state is *shared* state, so ``set_device`` demands the secret ``authority``
    token held only by the PowerController; no other component can change it.
    """

    def __init__(self, name: str, temperature: float, target_temperature: float,
                 occupancy: bool, authority: object) -> None:
        """Create a room with all devices OFF.

        Raises:
            ValueError: on an empty name, non-finite/out-of-range temperature or non-bool occupancy.
        Pre: ``authority`` is the token of the owning PowerController.
        Post: checkRep() holds; every device is off.
        """
        self._name = require_name(name, "room name")
        self._temperature = require_finite_number(temperature, "temperature", minimum=MIN_TEMP_C, maximum=MAX_TEMP_C)
        self._target = require_finite_number(target_temperature, "target temperature",
                                             minimum=MIN_TARGET_C, maximum=MAX_TARGET_C)
        self._occupancy = require_bool(occupancy, "occupancy")
        self._devices: dict[DeviceType, bool] = {d: False for d in DeviceType}
        self._authority = authority
        assert self.checkRep()

    def checkRep(self) -> bool:
        """Verify the representation invariant (internal). Returns True or raises AssertionError."""
        assert isinstance(self._name, str) and self._name.strip(), "RI: room name must be non-empty"
        assert MIN_TEMP_C <= self._temperature <= MAX_TEMP_C, f"RI: temperature {self._temperature} out of range"
        assert MIN_TARGET_C <= self._target <= MAX_TARGET_C, f"RI: target {self._target} out of range"
        assert isinstance(self._occupancy, bool), "RI: occupancy must be bool"
        assert set(self._devices) == set(DeviceType), "RI: device map must cover every DeviceType"
        assert all(isinstance(v, bool) for v in self._devices.values()), "RI: device states must be bool"
        return True

    @property
    def name(self) -> str:
        """Room name. Pre: none. Post: non-empty string."""
        assert self.checkRep()
        return self._name

    def set_temperature(self, value: float) -> None:
        """Set the air temperature.

        Raises: ValueError if not finite or outside [MIN_TEMP_C, MAX_TEMP_C].
        Post: ``snapshot().temperature == value``.
        """
        assert self.checkRep()
        self._temperature = require_finite_number(value, "temperature", minimum=MIN_TEMP_C, maximum=MAX_TEMP_C)
        assert self.checkRep()

    def set_target_temperature(self, value: float) -> None:
        """Set the thermostat target. Raises ValueError outside [MIN_TARGET_C, MAX_TARGET_C]."""
        assert self.checkRep()
        self._target = require_finite_number(value, "target temperature", minimum=MIN_TARGET_C, maximum=MAX_TARGET_C)
        assert self.checkRep()

    def set_occupancy(self, occupied: bool) -> None:
        """Mark the room occupied/empty. Raises ValueError if ``occupied`` is not a bool."""
        assert self.checkRep()
        self._occupancy = require_bool(occupied, "occupancy")
        assert self.checkRep()

    def set_device(self, device: DeviceType, on: bool, *, authority: object) -> None:
        """Switch a device on or off.

        Raises:
            PermissionError: if ``authority`` is not the owning controller's token.
            ValueError: if ``on`` is not a bool.
        Pre: caller is the PowerController (holds the token).
        Post: ``is_on(device) == on``.
        """
        assert self.checkRep()
        if authority is not self._authority:
            raise PermissionError("only the PowerController may change device state")
        self._devices[DeviceType(device)] = require_bool(on, "on")
        assert self.checkRep()
        assert self._devices[DeviceType(device)] is on

    def is_on(self, device: DeviceType) -> bool:
        """True iff the device is switched on."""
        assert self.checkRep()
        result = self._devices[DeviceType(device)]
        assert self.checkRep()
        return result

    def devices_on(self) -> tuple[DeviceType, ...]:
        """Devices currently on, as a new tuple (defensive copy)."""
        assert self.checkRep()
        result = tuple(d for d in DeviceType if self._devices[d])
        assert self.checkRep()
        return result

    def power_w(self, ratings: DeviceRatings) -> float:
        """Electricity drawn by this room: the sum of the ratings of the devices that are on."""
        assert self.checkRep()
        total = sum(ratings.watts(d) for d in self._devices if self._devices[d])
        assert self.checkRep() and total >= 0
        return total

    def snapshot(self, ratings: DeviceRatings, timestamp: float) -> RoomSnapshot:
        """Immutable view of the room. Post: later mutation of this room does not affect the snapshot."""
        assert self.checkRep()
        readings = tuple(DeviceReading(d.value, self._devices[d], ratings.watts(d) if self._devices[d] else 0.0)
                         for d in DeviceType)
        snap = RoomSnapshot(self._name, self._temperature, self._target, self._occupancy, readings, timestamp)
        assert self.checkRep()
        return snap
