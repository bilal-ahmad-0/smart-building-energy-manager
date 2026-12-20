"""SystemState: wires every component together and owns their lifecycle."""
from __future__ import annotations

import threading
import time
from typing import Any

from backend.agents.agent_manager import AgentManager
from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings, default_settings
from backend.dsl.parser_service import DslParserService
from backend.dsl.rule_engine import RuleEngine
from backend.services.event_service import EventService
from backend.services.message_bus import MessageBus
from backend.services.monitoring_service import MonitoringService
from backend.services.rule_service import RuleService
from backend.simulation.control import SimState, SimulationControl
from backend.simulation.sensor_simulator import SensorSimulator


class SystemState:
    """The running application: controller, rules, simulator thread and agent threads.

    Everything here lives for as long as the server process lives -- completely independent of
    browser sessions, page navigation or reloads.
    """

    def __init__(self, settings: SystemSettings | None = None, seed: int | None = None) -> None:
        self._admin = threading.RLock()
        self._settings = settings or default_settings()
        self.bus = MessageBus()
        self.events = EventService(self.bus)
        self.parser = DslParserService()
        self.engine = RuleEngine()
        self.rules = RuleService(self.parser, self.events, self.bus)
        self.rules.restore_defaults()
        self.events.clear()
        self.control = SimulationControl()
        self.controller = PowerController(self._settings, self.events,
                                          on_change=lambda snap: self.bus.publish("building", snap.to_dict()))
        self.monitor = MonitoringService(self.events)
        self.simulator = SensorSimulator(self.controller, self.control, self.monitor, self.bus, self.events,
                                         lambda: self._settings, seed=seed)
        self.agents = AgentManager(self.controller, self.rules, self.engine, self.control,
                                   lambda: self._settings, self.bus, self.events)
        self._started = False

    # --------------------------------------------------------------- lifecycle
    @property
    def settings(self) -> SystemSettings:
        return self._settings

    def start(self, autostart: bool = True) -> None:
        """Start the simulator and agent threads (threads idle until the simulation runs)."""
        with self._admin:
            if self._started:
                return
            self._started = True
            self.simulator.start_thread()
            self.agents.start()
            self.events.publish("system", "System started: 3 room agents and the power controller are online",
                                severity="info", status="info")
            if autostart:
                self.set_simulation("start")

    def shutdown(self) -> None:
        """Stop all threads cleanly."""
        with self._admin:
            self.control.set_state(SimState.STOPPED)
            self.simulator.stop_thread()
            self.agents.stop()
            self._started = False

    # -------------------------------------------------------------- simulation
    def set_simulation(self, action: str) -> dict[str, Any]:
        """``start`` | ``pause`` | ``resume`` | ``reset``.  Raises ValueError for an invalid action/transition."""
        with self._admin:
            state = self.control.state
            if action == "start":
                if state is SimState.RUNNING:
                    raise ValueError("simulation is already running")
                self.control.set_state(SimState.RUNNING)
            elif action == "pause":
                if state is not SimState.RUNNING:
                    raise ValueError("simulation is not running")
                self.control.set_state(SimState.PAUSED)
            elif action == "resume":
                if state is not SimState.PAUSED:
                    raise ValueError("simulation is not paused")
                self.control.set_state(SimState.RUNNING)
            elif action == "reset":
                self.control.set_state(SimState.STOPPED)
                self.simulator.wait_idle()
                self.controller.reset(self._settings)
                self.monitor.clear()
                self.events.clear()
                self.agents.reset()
                self.control.reset_tick()
            else:
                raise ValueError(f"unknown simulation action '{action}'")
            self.events.publish("simulation", {"start": "Simulation started", "pause": "Simulation paused",
                                               "resume": "Simulation resumed",
                                               "reset": "Simulation reset to the initial scenario"}[action],
                                severity="info", status="info")
            status = self.simulation_status()
            self.bus.publish("simulation", status)
            if action == "reset":
                self.bus.publish("reset", self.full_state())
            return status

    def simulation_status(self) -> dict[str, Any]:
        return {"state": self.control.state.value, "tick": self.control.tick,
                "speed": self._settings.simulation_speed}

    def update_settings(self, new: SystemSettings) -> SystemSettings:
        """Validate-and-apply new settings atomically.

        Raises: ValueError if the room set differs from the existing one.
        """
        with self._admin:
            self.controller.apply_settings(new)  # raises before anything else changes
            self._settings = new
            self.events.publish("config", f"Settings updated (limit {new.power_limit_w:.0f} W, speed x{new.simulation_speed:g})",
                                severity="info", status="info")
            self.bus.publish("settings", new.model_dump(mode="json"))
            self.bus.publish("simulation", self.simulation_status())
            return new

    # ---------------------------------------------------------------- snapshots
    def full_state(self) -> dict[str, Any]:
        """Everything a freshly connected frontend needs."""
        building = self.controller.snapshot()
        return {
            "server_time": time.time(),
            "simulation": self.simulation_status(),
            "settings": self._settings.model_dump(mode="json"),
            "building": building.to_dict(),
            "holds": self.controller.active_holds(),
            "agents": self.agents.statuses(),
            "rules": {"version": self.rules.version, "rules": [r.to_dict() for r in self.rules.list_rules()]},
            "events": [e.to_dict() for e in reversed(self.events.query(limit=80))],
            "history": [s.to_dict() for s in self.monitor.recent(180)],
            "health": {"power_invariant_ok": self.controller.check_invariants()},
        }
