"""Shared simulation clock/state used by the simulator thread and the agent threads."""
from __future__ import annotations

import threading
from enum import Enum


class SimState(str, Enum):
    STOPPED = "stopped"
    RUNNING = "running"
    PAUSED = "paused"


class SimulationControl:
    """Thread-safe simulation state + tick broadcast.

    * ``run_event`` is set while the simulation is RUNNING (the simulator thread blocks on it).
    * ``signal_tick`` wakes every agent thread waiting in :meth:`wait_for_tick`.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cond = threading.Condition()
        self.run_event = threading.Event()
        self._state = SimState.STOPPED
        self._tick = 0

    @property
    def state(self) -> SimState:
        with self._lock:
            return self._state

    @property
    def tick(self) -> int:
        with self._lock:
            return self._tick

    def set_state(self, state: SimState) -> None:
        """Move to ``state`` (RUNNING sets ``run_event``; others clear it)."""
        with self._lock:
            self._state = state
            if state is SimState.RUNNING:
                self.run_event.set()
            else:
                self.run_event.clear()
        with self._cond:
            self._cond.notify_all()

    def next_tick(self) -> int:
        """Advance and return the tick counter."""
        with self._lock:
            self._tick += 1
            return self._tick

    def reset_tick(self) -> None:
        with self._lock:
            self._tick = 0

    def signal_tick(self) -> None:
        """Wake all agents: a new tick (fresh telemetry) is available."""
        with self._cond:
            self._cond.notify_all()

    def wait_for_tick(self, last_seen: int, timeout: float) -> int | None:
        """Block until the tick differs from ``last_seen`` (returns it) or ``timeout`` seconds pass (None)."""
        with self._cond:
            self._cond.wait_for(lambda: self.tick != last_seen, timeout=timeout)
        current = self.tick
        return current if current != last_seen else None
