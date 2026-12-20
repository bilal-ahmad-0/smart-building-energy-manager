"""Sensor simulator: occupancy, temperature and telemetry production (runs in its own thread)."""
from __future__ import annotations

import math
import random
import threading
import time
from collections.abc import Callable

from backend.core.devices import DeviceType
from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings
from backend.models.telemetry import TelemetryRecord
from backend.services.event_service import EventService
from backend.services.message_bus import MessageBus
from backend.services.monitoring_service import MonitoringService
from backend.simulation.control import SimulationControl

AMBIENT_PERIOD_TICKS = 180
MIN_ROOM_TEMP, MAX_ROOM_TEMP = 10.0, 45.0
LEAK = 0.03            # pull of the room temperature towards ambient per tick
OCCUPANT_HEAT = 0.18   # degrees per tick added by an occupied room (x room heat_factor)
AC_COOLING = 0.55
FAN_COOLING = 0.10


class SensorSimulator:
    """Produces simulated sensor data.  One *tick* = one simulated minute.

    The simulation runs in a daemon thread owned by the application (not by any browser
    session), so it keeps running while pages are closed, reloaded or navigated.
    """

    def __init__(self, controller: PowerController, control: SimulationControl, monitor: MonitoringService,
                 bus: MessageBus, events: EventService, settings_provider: Callable[[], SystemSettings],
                 seed: int | None = None) -> None:
        self._controller = controller
        self._control = control
        self._monitor = monitor
        self._bus = bus
        self._events = events
        self._settings = settings_provider
        self._rng = random.Random(seed)
        self._step_lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    # ----------------------------------------------------------------- one tick
    def step(self) -> int:
        """Advance the simulation by one tick and publish the result.

        Post: every room's temperature/occupancy were updated through the controller, one
        TelemetryRecord per room and one PowerSample were recorded, a ``tick`` message was
        published and the agents were woken.  Returns the new tick number.
        """
        with self._step_lock:
            tick = self._control.next_tick()
            s = self._settings()
            mid = (s.ambient_min_c + s.ambient_max_c) / 2
            amp = (s.ambient_max_c - s.ambient_min_c) / 2
            ambient = mid + amp * math.sin(2 * math.pi * tick / AMBIENT_PERIOD_TICKS)
            for cfg in s.rooms:
                snap = self._controller.room_snapshot(cfg.name)
                occupied = snap.occupancy
                p_in = s.occupancy_change_prob * cfg.occupancy_bias
                p_out = s.occupancy_change_prob * (1 - cfg.occupancy_bias)
                if occupied and self._rng.random() < p_out:
                    occupied = False
                elif not occupied and self._rng.random() < p_in:
                    occupied = True
                if occupied != snap.occupancy:
                    self._events.publish("occupancy", f"{cfg.name} is now {'occupied' if occupied else 'empty'}",
                                         room=cfg.name, status="info", details={"occupancy": occupied})
                delta = LEAK * (ambient - snap.temperature)
                delta += OCCUPANT_HEAT * cfg.heat_factor if occupied else 0.0
                delta -= AC_COOLING if snap.is_on(DeviceType.AC.value) else 0.0
                delta -= FAN_COOLING if snap.is_on(DeviceType.FAN.value) else 0.0
                delta += self._rng.uniform(-0.04, 0.04)
                temperature = min(MAX_ROOM_TEMP, max(MIN_ROOM_TEMP, snap.temperature + delta))
                self._controller.update_environment(cfg.name, temperature=temperature, occupancy=occupied)
            building = self._controller.snapshot()
            now = time.time()
            records = tuple(TelemetryRecord(now, tick, r.name, r.temperature, r.occupancy, r.power_w, r.devices)
                            for r in building.rooms)
            sample = self._monitor.record(building, tick, records)
            self._bus.publish("tick", {"tick": tick, "building": building.to_dict(), "sample": sample.to_dict(),
                                       "holds": self._controller.active_holds(),
                                       "ambient_c": round(ambient, 2)})
            self._control.signal_tick()
            return tick

    def inject(self, room: str, *, temperature: float | None = None, occupancy: bool | None = None) -> None:
        """Override a sensor reading (e.g. to demonstrate a heat spike).  Goes through the controller's
        environment API, so it can never touch device state.

        Raises: UnknownRoomError, ValueError.
        """
        self._controller.update_environment(room, temperature=temperature, occupancy=occupancy)
        bits = []
        if temperature is not None:
            bits.append(f"temperature set to {temperature:.1f} C")
        if occupancy is not None:
            bits.append("occupied" if occupancy else "empty")
        self._events.publish("scenario", f"Sensor override in {room}: {', '.join(bits)}", severity="info",
                             room=room, status="info")
        self._bus.publish("building", self._controller.snapshot().to_dict())

    # ------------------------------------------------------------------ thread
    def start_thread(self) -> None:
        """Start the background simulation thread (idempotent)."""
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="sensor-simulator", daemon=True)
        self._thread.start()

    def stop_thread(self) -> None:
        """Ask the thread to finish and wait for it (max 3 s)."""
        self._stop.set()
        self._control.run_event.set()  # unblock a waiting thread
        if self._thread:
            self._thread.join(timeout=3)

    def wait_idle(self) -> None:
        """Block until no step is in flight (used by reset)."""
        with self._step_lock:
            pass

    def _run(self) -> None:
        while not self._stop.is_set():
            if not self._control.run_event.wait(timeout=0.2):
                continue
            if self._stop.is_set():
                break
            started = time.monotonic()
            try:
                self.step()
            except Exception:  # keep the simulation alive
                import logging
                logging.getLogger(__name__).exception("simulation step failed")
            interval = 1.0 / max(0.05, self._settings().simulation_speed)
            remaining = interval - (time.monotonic() - started)
            if remaining > 0:
                self._stop.wait(remaining)
