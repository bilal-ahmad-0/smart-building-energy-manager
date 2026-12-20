"""BuildingGrid -- abstract data type for the collection of rooms."""
from __future__ import annotations

from collections.abc import Iterable

from backend.core.devices import DeviceRatings, DeviceType
from backend.core.errors import UnknownRoomError
from backend.core.room import RoomState
from backend.models.snapshots import BuildingSnapshot, RoomSnapshot


class BuildingGrid:
    """The set of rooms of one building.

    AF(_rooms) = a building whose rooms are exactly the values of ``_rooms``, each
    reachable by its (unique) name.

    RI:
        * ``_rooms`` is non-empty
        * for every ``(key, room)`` in ``_rooms``: ``key == room.name``  (so names are unique)

    Rep exposure: ``RoomState`` objects never leave this class.  Callers get names
    (tuples of str), booleans or immutable snapshots.
    """

    def __init__(self, rooms: Iterable[RoomState]) -> None:
        """Build a grid from room states.

        Raises: ValueError if no rooms are given or two rooms share a name.
        Post: ``room_names()`` equals the names of ``rooms`` in order.
        """
        self._rooms: dict[str, RoomState] = {}
        for room in rooms:
            if room.name in self._rooms:
                raise ValueError(f"duplicate room name '{room.name}'")
            self._rooms[room.name] = room
        if not self._rooms:
            raise ValueError("a building needs at least one room")
        assert self.checkRep()

    def checkRep(self) -> bool:
        """Verify the representation invariant (internal)."""
        assert self._rooms, "RI: grid must contain at least one room"
        for key, room in self._rooms.items():
            assert key == room.name, f"RI: key '{key}' != room name '{room.name}'"
        return True

    def _get(self, name: str) -> RoomState:
        try:
            return self._rooms[name]
        except KeyError:
            raise UnknownRoomError(name) from None

    def room_names(self) -> tuple[str, ...]:
        """Names of all rooms (new tuple). Post: non-empty, no duplicates."""
        assert self.checkRep()
        result = tuple(self._rooms)
        assert self.checkRep() and len(set(result)) == len(result)
        return result

    def has_room(self, name: str) -> bool:
        """True iff a room with this name exists."""
        assert self.checkRep()
        return name in self._rooms

    def is_on(self, room: str, device: DeviceType) -> bool:
        """State of one device. Raises UnknownRoomError for an unknown room."""
        assert self.checkRep()
        result = self._get(room).is_on(device)
        assert self.checkRep()
        return result

    def set_device(self, room: str, device: DeviceType, on: bool, *, authority: object) -> None:
        """Switch a device (requires the controller's authority token; see RoomState.set_device)."""
        assert self.checkRep()
        self._get(room).set_device(device, on, authority=authority)
        assert self.checkRep() and self.is_on(room, device) is on

    def set_environment(self, room: str, *, temperature: float | None = None,
                        occupancy: bool | None = None, target: float | None = None) -> None:
        """Update sensor-side values of a room. ``None`` leaves a value unchanged.

        Raises: UnknownRoomError, ValueError (invalid values).
        """
        assert self.checkRep()
        state = self._get(room)
        if temperature is not None:
            state.set_temperature(temperature)
        if occupancy is not None:
            state.set_occupancy(occupancy)
        if target is not None:
            state.set_target_temperature(target)
        assert self.checkRep()

    def devices_on(self) -> tuple[tuple[str, DeviceType], ...]:
        """Every ``(room, device)`` pair that is currently on (new tuple)."""
        assert self.checkRep()
        result = tuple((name, d) for name, r in self._rooms.items() for d in r.devices_on())
        assert self.checkRep()
        return result

    def total_power(self, ratings: DeviceRatings) -> float:
        """Sum of the power drawn by all rooms. Post: ``>= 0``."""
        assert self.checkRep()
        total = sum(r.power_w(ratings) for r in self._rooms.values())
        assert total >= 0
        return total

    def room_snapshot(self, room: str, ratings: DeviceRatings, timestamp: float) -> RoomSnapshot:
        """Immutable snapshot of one room. Raises UnknownRoomError."""
        assert self.checkRep()
        snap = self._get(room).snapshot(ratings, timestamp)
        assert self.checkRep()
        return snap

    def snapshot(self, ratings: DeviceRatings, timestamp: float, limit_w: float) -> BuildingSnapshot:
        """Immutable snapshot of every room. Post: result.total_w == total_power(ratings)."""
        assert self.checkRep()
        snap = BuildingSnapshot(timestamp, limit_w, tuple(r.snapshot(ratings, timestamp) for r in self._rooms.values()))
        assert self.checkRep()
        return snap
