"""SharedPowerState (ADT) and the central PowerController.

The PowerController is the *only* component allowed to change device state.  Agents,
manual API commands and scenarios all go through :meth:`PowerController.request_device`.

Concurrency design
------------------
One re-entrant lock (``_lock``) guards the grid, the power state, holds and alert
state.  "check the budget" and "update the state" happen inside the same critical
section, so they are one atomic operation.  Only one lock is taken by the controller
itself; downstream locks (EventService, MessageBus) are always taken *after* it and
never call back into the controller => no lock cycle => no deadlock.
"""
from __future__ import annotations

import threading
import time
from collections.abc import Callable, Iterable

from backend.core.building import BuildingGrid
from backend.core.devices import DeviceRatings, DeviceType, parse_device
from backend.core.errors import UnknownRoomError
from backend.core.room import RoomState
from backend.core.settings import SystemSettings
from backend.models.decisions import PowerDecision
from backend.models.snapshots import BuildingSnapshot, RoomSnapshot
from backend.services.event_service import EventService
from backend.utils.validation import require_finite_number

EPS = 1e-9
Key = tuple[str, DeviceType]


class SharedPowerState:
    """The shared electricity budget of the building.

    AF(_limit, _alloc) = a budget of ``_limit`` watts from which every key ``(room, device)``
    in ``_alloc`` currently holds ``_alloc[key]`` watts.

    RI:
        * ``_limit > 0`` and finite
        * every allocation is finite and ``>= 0``
        * ``0 <= total() <= _limit``      <-- the critical invariant of the whole project

    Not thread-safe by itself; the PowerController serialises access with its lock.
    """

    def __init__(self, limit_w: float) -> None:
        """Create an empty budget. Raises ValueError if ``limit_w`` is not a finite number > 0."""
        self._limit = require_finite_number(limit_w, "power limit", minimum=EPS)
        self._alloc: dict[Key, float] = {}
        assert self.checkRep()

    def checkRep(self) -> bool:
        """Verify the representation invariant (internal)."""
        assert self._limit > 0, "RI: limit must be positive"
        total = 0.0
        for key, watts in self._alloc.items():
            assert watts >= 0 and watts == watts, f"RI: bad allocation {key}={watts}"
            total += watts
        assert total >= -EPS, "RI: total power must be >= 0"
        assert total <= self._limit + 1e-6, f"RI VIOLATED: total {total} W exceeds limit {self._limit} W"
        return True

    @property
    def limit(self) -> float:
        assert self.checkRep()
        return self._limit

    def total(self) -> float:
        """Watts currently allocated. Post: ``0 <= result <= limit``."""
        assert self.checkRep()
        result = sum(self._alloc.values())
        assert self.checkRep()
        return result

    def available(self) -> float:
        """Watts still free. Post: ``0 <= result <= limit``."""
        assert self.checkRep()
        result = max(0.0, self._limit - self.total())
        assert self.checkRep()
        return result

    def allocation(self, key: Key) -> float:
        """Watts held by ``key`` (0.0 if none)."""
        assert self.checkRep()
        return self._alloc.get(key, 0.0)

    def allocations(self) -> dict[Key, float]:
        """Copy of all allocations (defensive copy; mutating it cannot change the state)."""
        assert self.checkRep()
        return dict(self._alloc)

    def try_allocate(self, key: Key, watts: float) -> bool:
        """Reserve ``watts`` for ``key`` if (and only if) they fit under the limit.

        Raises: ValueError if ``watts`` is not finite or <= 0; KeyError if ``key`` already holds power.
        Pre: ``key`` holds no allocation.
        Post: True  -> ``allocation(key) == watts`` and ``total()`` grew by ``watts`` (still <= limit);
              False -> state unchanged.
        """
        assert self.checkRep()
        watts = require_finite_number(watts, "watts", minimum=EPS)
        if key in self._alloc:
            raise KeyError(f"{key} already holds an allocation")
        before = self.total()
        if before + watts > self._limit + EPS:
            assert self.checkRep() and abs(self.total() - before) < EPS
            return False
        self._alloc[key] = watts
        assert self.checkRep()
        assert abs(self.total() - (before + watts)) < 1e-6
        return True

    def release(self, key: Key) -> float:
        """Free the allocation of ``key``; returns the watts released (0.0 if it held none).

        Post: ``allocation(key) == 0`` and ``total()`` shrank by the returned amount.
        """
        assert self.checkRep()
        released = self._alloc.pop(key, 0.0)
        assert self.checkRep() and self.allocation(key) == 0.0
        return released

    def replace(self, limit_w: float, allocations: dict[Key, float]) -> None:
        """Atomically install a new limit and a complete new allocation table.

        Raises: ValueError if the new allocations would violate the RI (state is left unchanged).
        """
        assert self.checkRep()
        new_limit = require_finite_number(limit_w, "power limit", minimum=EPS)
        total = sum(allocations.values())
        if total > new_limit + EPS or any(w < 0 for w in allocations.values()):
            raise ValueError("allocations do not fit under the new limit")
        self._limit = new_limit
        self._alloc = dict(allocations)
        assert self.checkRep()


class PowerController:
    """Central authority over device states and the shared power budget (thread-safe)."""

    def __init__(self, settings: SystemSettings, events: EventService,
                 on_change: Callable[[BuildingSnapshot], None] | None = None) -> None:
        """Create the controller with every device OFF.

        Args:
            settings: validated system settings.
            events: event log used to record approvals, rejections and warnings.
            on_change: optional callback invoked (under the lock) after a device state changes.
        Post: ``0 <= total <= limit`` and all devices are off.
        """
        self._lock = threading.RLock()
        self._events = events
        self._on_change = on_change
        self._authority = object()
        self._holds: dict[Key, float] = {}
        self._alert_level = 0
        self._settings = settings
        self._ratings = settings.device_ratings.to_ratings()
        self._grid = self._build_grid(settings)
        self._power = SharedPowerState(settings.power_limit_w)
        self._check_invariants_locked()

    # ------------------------------------------------------------------ helpers
    def _build_grid(self, settings: SystemSettings) -> BuildingGrid:
        return BuildingGrid(RoomState(r.name, r.initial_temperature_c, r.target_temperature_c,
                                      r.initial_occupancy, self._authority) for r in settings.rooms)

    def _check_invariants_locked(self) -> None:
        """Runtime assertions tying the three representations together (caller holds the lock)."""
        total = self._power.total()
        assert 0 <= total <= self._power.limit + 1e-6, f"POWER INVARIANT BROKEN: {total} W / {self._power.limit} W"
        on_keys = set(self._grid.devices_on())
        alloc = self._power.allocations()
        assert set(alloc) == on_keys, f"allocation table {set(alloc)} disagrees with device states {on_keys}"
        for (room, device), watts in alloc.items():
            assert abs(watts - self._ratings.watts(device)) < 1e-6, f"stale allocation for {room}/{device.value}"
        assert abs(total - self._grid.total_power(self._ratings)) < 1e-6, "grid power != allocated power"

    def check_invariants(self) -> bool:
        """Public, thread-safe invariant check (used by tests and the health endpoint).

        Raises: AssertionError if any invariant is broken.  Returns True otherwise.
        """
        with self._lock:
            self._check_invariants_locked()
            return True

    def _emit(self, category: str, description: str, **kw) -> None:
        self._events.publish(category, description, **kw)

    def _notify_change(self) -> None:
        if self._on_change is not None:
            self._on_change(self._snapshot_locked())

    def _snapshot_locked(self) -> BuildingSnapshot:
        return self._grid.snapshot(self._ratings, time.time(), self._power.limit)

    @staticmethod
    def _label(room: str, device: DeviceType) -> str:
        return f"{room} {'AC' if device is DeviceType.AC else device.value.capitalize()}"

    # -------------------------------------------------------------- public API
    def request_device(self, room: str, device: DeviceType | str, on: bool, *, source: str,
                       reason: str = "", hold_seconds: float | None = None) -> PowerDecision:
        """Ask to switch a device on or off.  The single entry point for ALL device changes.

        Args:
            room: room name.
            device: ``DeviceType`` or its name.
            on: desired state.
            source: who asks (agent id, ``"manual"``, ``"scenario"``).
            reason: free-text justification stored in the event.
            hold_seconds: if given (or for ``source == "manual"`` the configured value) the
                device is protected from agent changes for that long after an approved change.
        Returns:
            PowerDecision (approved / rejected + explanation).
        Raises:
            UnknownRoomError, ValueError (unknown device / non-bool ``on``).
        Pre: none beyond argument validity.
        Post: ``0 <= total <= limit``; if approved and ON the device holds exactly its rating;
              if OFF its allocation is released; rejected requests change nothing.
        """
        device = parse_device(device)
        if not isinstance(on, bool):
            raise ValueError("on must be a boolean")
        with self._lock:
            if not self._grid.has_room(room):
                raise UnknownRoomError(room)
            key = (room, device)
            now = time.time()
            label = self._label(room, device)
            agent = source if source not in ("manual", "scenario") else None
            if self._grid.is_on(room, device) == on:
                return self._decision(True, False, room, device, on, source,
                                      f"{label} already {'ON' if on else 'OFF'}", now)
            if on:
                watts = self._ratings.watts(device)
                limit = self._power.limit
                total = self._power.total()
                cutoff = limit * self._settings.critical_threshold_pct / 100.0
                if not device.essential and cutoff < limit - EPS and total + watts > cutoff + EPS:
                    msg = (f"{label} ON rejected: non-essential device refused close to the limit "
                           f"({total + watts:.0f} W > {cutoff:.0f} W cutoff)")
                    self._emit("request_rejected", msg, severity="warning", room=room, agent=agent, status="rejected",
                               details={"device": device.value, "watts": watts, "source": source,
                                        "total_w": total, "limit_w": limit, "reason": reason})
                    return self._decision(False, False, room, device, on, source, msg, now)
                if not self._power.try_allocate(key, watts):
                    msg = f"{label} ON rejected: needs {watts:.0f} W but only {self._power.available():.0f} W available"
                    self._emit("request_rejected", msg, severity="warning", room=room, agent=agent, status="rejected",
                               details={"device": device.value, "watts": watts, "source": source,
                                        "total_w": total, "limit_w": limit, "reason": reason})
                    return self._decision(False, False, room, device, on, source, msg, now)
                try:
                    self._grid.set_device(room, device, True, authority=self._authority)
                except Exception:
                    self._power.release(key)  # keep both representations consistent
                    raise
                msg = (f"{label} ON approved ({watts:.0f} W) -> building {self._power.total():.0f}/{limit:.0f} W")
                self._emit("device_on", msg, severity="success", room=room, agent=agent, status="approved",
                           details={"device": device.value, "watts": watts, "source": source,
                                    "total_w": self._power.total(), "limit_w": limit, "reason": reason})
            else:
                released = self._power.release(key)
                self._grid.set_device(room, device, False, authority=self._authority)
                msg = f"{label} OFF ({released:.0f} W released) -> building {self._power.total():.0f}/{self._power.limit:.0f} W"
                self._emit("device_off", msg, severity="info", room=room, agent=agent, status="approved",
                           details={"device": device.value, "watts": released, "source": source,
                                    "total_w": self._power.total(), "limit_w": self._power.limit, "reason": reason})
            hold = hold_seconds if hold_seconds is not None else (self._settings.manual_hold_seconds if source == "manual" else 0)
            if hold and hold > 0:
                self._holds[key] = now + hold
            elif source == "manual":
                self._holds.pop(key, None)
            self._check_invariants_locked()
            self._check_alerts_locked()
            decision = self._decision(True, True, room, device, on, source, msg, now)
            self._notify_change()
            return decision

    def _decision(self, approved: bool, changed: bool, room: str, device: DeviceType, on: bool,
                  source: str, reason: str, now: float) -> PowerDecision:
        return PowerDecision(approved, changed, room, device.value, on, source, reason,
                             self._power.total(), self._power.limit, now)

    def _check_alerts_locked(self) -> None:
        """Edge-triggered load warnings with 3-point hysteresis (caller holds the lock)."""
        util = self._power.total() / self._power.limit * 100.0
        warn, crit = self._settings.warning_threshold_pct, self._settings.critical_threshold_pct
        level = 2 if util >= crit else 1 if util >= warn else 0
        if level > self._alert_level:
            self._alert_level = level
            if level == 2:
                self._emit("warning", f"CRITICAL load: building at {util:.0f}% of its power limit",
                           severity="critical", status="warning", details={"utilization_pct": round(util, 1)})
            else:
                self._emit("warning", f"High load: building at {util:.0f}% of its power limit",
                           severity="warning", status="warning", details={"utilization_pct": round(util, 1)})
        elif level < self._alert_level:
            threshold = crit if self._alert_level == 2 else warn
            if util <= threshold - 3.0:
                self._alert_level = level
                if level == 0:
                    self._emit("warning", f"Load back to normal ({util:.0f}% of limit)", severity="info",
                               status="recovered", details={"utilization_pct": round(util, 1)})

    def hold_remaining(self, room: str, device: DeviceType | str) -> float:
        """Seconds a manual/scenario hold still protects the device from agents (0 if none)."""
        device = parse_device(device)
        with self._lock:
            return max(0.0, self._holds.get((room, device), 0.0) - time.time())

    def active_holds(self) -> list[dict]:
        """List of ``{room, device, remaining_s}`` for protected devices (fresh list)."""
        now = time.time()
        with self._lock:
            self._holds = {k: v for k, v in self._holds.items() if v > now}
            return [{"room": r, "device": d.value, "remaining_s": round(v - now, 1)}
                    for (r, d), v in self._holds.items()]

    def update_environment(self, room: str, *, temperature: float | None = None,
                           occupancy: bool | None = None) -> None:
        """Apply simulated sensor values to a room (sensor side only; never touches devices).

        Raises: UnknownRoomError, ValueError for invalid values.
        """
        with self._lock:
            self._grid.set_environment(room, temperature=temperature, occupancy=occupancy)

    def snapshot(self) -> BuildingSnapshot:
        """Consistent immutable snapshot of the whole building."""
        with self._lock:
            return self._snapshot_locked()

    def room_snapshot(self, room: str) -> RoomSnapshot:
        """Immutable snapshot of one room. Raises UnknownRoomError."""
        with self._lock:
            return self._grid.room_snapshot(room, self._ratings, time.time())

    def room_names(self) -> tuple[str, ...]:
        with self._lock:
            return self._grid.room_names()

    @property
    def limit_w(self) -> float:
        with self._lock:
            return self._power.limit

    @property
    def ratings(self) -> DeviceRatings:
        with self._lock:
            return self._ratings

    def apply_settings(self, settings: SystemSettings) -> None:
        """Apply new limit, ratings, thresholds and targets without losing consistency.

        If the new configuration cannot hold the devices that are currently on, devices are shed
        (non-essential and biggest first) *before* the new numbers are installed, so the invariant
        holds at every instant.

        Raises: ValueError if the room names differ from the existing rooms.
        """
        with self._lock:
            if set(r.name for r in settings.rooms) != set(self._grid.room_names()):
                raise ValueError("room names cannot be changed; they must match the existing rooms")
            new_ratings = settings.device_ratings.to_ratings()
            limit = settings.power_limit_w
            on_keys = list(self._grid.devices_on())
            on_keys.sort(key=lambda k: (k[1].essential, -new_ratings.watts(k[1])))
            allocs = {k: new_ratings.watts(k[1]) for k in on_keys}
            shed: list[Key] = []
            for key in on_keys:
                if sum(allocs.values()) <= limit + EPS:
                    break
                shed.append(key)
                del allocs[key]
            for room, device in shed:
                self._grid.set_device(room, device, False, authority=self._authority)
                self._emit("device_off", f"{self._label(room, device)} shed: settings changed (limit {limit:.0f} W)",
                           severity="warning", room=room, status="approved", details={"device": device.value, "source": "settings"})
            self._power.replace(limit, allocs)
            self._ratings = new_ratings
            self._settings = settings
            for r in settings.rooms:
                self._grid.set_environment(r.name, target=r.target_temperature_c)
            self._alert_level = 0
            self._check_invariants_locked()
            self._check_alerts_locked()
            self._notify_change()

    def reset(self, settings: SystemSettings) -> None:
        """Return to the initial state of ``settings``: all devices off, initial environment, holds cleared."""
        with self._lock:
            self._settings = settings
            self._ratings = settings.device_ratings.to_ratings()
            self._grid = self._build_grid(settings)
            self._power = SharedPowerState(settings.power_limit_w)
            self._holds.clear()
            self._alert_level = 0
            self._check_invariants_locked()
            self._notify_change()
