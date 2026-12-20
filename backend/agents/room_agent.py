"""RoomAgent -- an autonomous worker (thread) that looks after one room."""
from __future__ import annotations

import logging
import threading
import time
from collections import deque
from collections.abc import Callable
from typing import Any

from backend.core.devices import DeviceType
from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings
from backend.dsl.rule_engine import EvalContext, RuleEngine
from backend.models.decisions import AgentDecision, RequestOutcome
from backend.services.event_service import EventService
from backend.services.message_bus import MessageBus
from backend.services.rule_service import RuleService
from backend.simulation.control import SimState, SimulationControl

log = logging.getLogger(__name__)
_DEVICE_LABEL = {"lights": "lights", "fan": "fan", "ac": "AC"}


class RoomAgent:
    """Observe -> evaluate rules -> request devices -> record, once per simulation tick.

    The agent never touches device state itself: every change is a request to the
    :class:`PowerController`, which may reject it.  Each agent owns one thread; the
    three agents wake up on the same tick and therefore genuinely compete for power.
    """

    def __init__(self, agent_id: str, room: str, controller: PowerController, rules: RuleService,
                 engine: RuleEngine, control: SimulationControl, settings: Callable[[], SystemSettings],
                 bus: MessageBus, events: EventService) -> None:
        self.agent_id = agent_id
        self.room = room
        self._controller = controller
        self._rules = rules
        self._engine = engine
        self._control = control
        self._settings = settings
        self._bus = bus
        self._events = events
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._cooldown: dict[DeviceType, int] = {}
        self._activity: deque[dict[str, Any]] = deque(maxlen=40)
        self._last_matched: tuple[str, ...] | None = None
        self.reset_stats()

    # -------------------------------------------------------------- statistics
    def reset_stats(self) -> None:
        """Clear counters, activity and cooldowns (used on simulation reset)."""
        with self._lock:
            self._approved = 0
            self._rejected = 0
            self._cycles = 0
            self._phase = "idle"
            self._observation = "No observation yet"
            self._decision = "Waiting for the first cycle"
            self._last_action = "None yet"
            self._last_action_at: float | None = None
            self._steps: tuple[str, ...] = ()
            self._matched: tuple[str, ...] = ()
            self._error: str | None = None
            self._activity.clear()
            self._cooldown.clear()
            self._last_matched = None

    def _log(self, tick: int, kind: str, text: str) -> None:
        self._activity.appendleft({"t": time.time(), "tick": tick, "kind": kind, "text": text})

    def status(self) -> dict[str, Any]:
        """JSON-ready status for the Agent Control Center."""
        alive = self._thread is not None and self._thread.is_alive()
        state = self._control.state
        with self._lock:
            if self._error:
                worker = "error"
            elif not alive or state is SimState.STOPPED:
                worker = "stopped"
            elif state is SimState.PAUSED:
                worker = "paused"
            else:
                worker = "running"
            return {"agent_id": self.agent_id, "room": self.room, "worker_status": worker, "phase": self._phase,
                    "latest_observation": self._observation, "latest_decision": self._decision,
                    "last_action": self._last_action, "last_action_at": self._last_action_at,
                    "successful_requests": self._approved, "rejected_requests": self._rejected,
                    "cycles": self._cycles, "matched_rules": list(self._matched),
                    "steps": list(self._steps), "recent_activity": list(self._activity)[:20]}

    # --------------------------------------------------------------- one cycle
    def step(self, tick: int) -> AgentDecision:
        """Run one observe/decide/act cycle.

        Pre: the controller knows this agent's room.
        Post: every device whose rule-desired state differs from its actual state (and is neither on
        hold nor cooling down after a rejection) was *requested* from the controller (OFF requests
        first so that released power is available to ON requests); a decision was recorded.
        """
        settings = self._settings()
        steps: list[str] = []
        with self._lock:
            self._phase = "observing"
        snap = self._controller.room_snapshot(self.room)
        building = self._controller.snapshot()
        load = building.utilization * 100
        observation = (f"{'Occupied' if snap.occupancy else 'Empty'}, {snap.temperature:.1f} \u00b0C "
                       f"(target {snap.target_temperature:.0f} \u00b0C), room draws {snap.power_w:.0f} W, "
                       f"building load {load:.0f}%")
        steps.append(f"Observing room: {observation}")
        if snap.occupancy:
            steps.append("Occupancy detected")
        if snap.temperature > snap.target_temperature + 4:
            steps.append(f"Temperature {snap.temperature:.1f} \u00b0C is above the comfort band")

        with self._lock:
            self._phase = "evaluating"
        program = self._rules.active_rules()
        ctx = EvalContext(snap.occupancy, snap.temperature, snap.target_temperature, load, snap.power_w)
        result = self._engine.evaluate(program, ctx)
        steps.append(f"Evaluating {result.evaluated} enabled rule(s) \u2192 matched: "
                     f"{', '.join(result.matched) if result.matched else 'none'}")
        for conflict in result.conflicts:
            steps.append(f"Conflict resolved by priority: {conflict}")

        with self._lock:
            self._phase = "requesting"
        wanted = sorted(result.desired, key=lambda d: d[1])  # OFF (False) before ON (True)
        outcomes: list[RequestOutcome] = []
        for device, want_on, rule in wanted:
            label = _DEVICE_LABEL[device.value]
            if snap.is_on(device.value) == want_on:
                continue
            hold = self._controller.hold_remaining(self.room, device)
            if hold > 0:
                steps.append(f"{label} {'ON' if want_on else 'OFF'} wanted by {rule}, but held by manual override ({hold:.0f}s left)")
                continue
            if want_on and self._cooldown.get(device, 0) > tick:
                steps.append(f"{label} ON wanted by {rule}, waiting {self._cooldown[device] - tick} tick(s) before retrying after a rejection")
                continue
            steps.append(f"Requesting {label} {'ON' if want_on else 'OFF'} (rule {rule})")
            decision = self._controller.request_device(self.room, device, want_on, source=self.agent_id,
                                                       reason=f"rule {rule}")
            outcomes.append(RequestOutcome(device.value, want_on, decision.approved, decision.reason))
            if decision.approved:
                steps.append(f"Power controller approved: {decision.reason}")
                self._cooldown.pop(device, None)
            else:
                steps.append(f"Power controller rejected: {decision.reason}")
                self._cooldown[device] = tick + settings.retry_cooldown_ticks
        if not outcomes and not any("held" in s or "waiting" in s for s in steps):
            steps.append("No device changes required")

        approved = [o for o in outcomes if o.approved]
        rejected = [o for o in outcomes if not o.approved]
        if outcomes:
            summary = "; ".join(f"{_DEVICE_LABEL[o.device]} {'ON' if o.requested_on else 'OFF'} "
                                f"{'approved' if o.approved else 'REJECTED'}" for o in outcomes)
        else:
            summary = "No device changes required"
        decision_rec = AgentDecision(self.agent_id, self.room, time.time(), tick, observation,
                                     result.matched, tuple(outcomes), summary, tuple(steps))
        with self._lock:
            self._cycles += 1
            self._phase = "idle"
            self._observation = observation
            self._decision = summary
            self._steps = decision_rec.steps
            self._matched = result.matched
            self._approved += len(approved)
            self._rejected += len(rejected)
            if outcomes:
                last = outcomes[-1]
                self._last_action = (f"{_DEVICE_LABEL[last.device]} {'ON' if last.requested_on else 'OFF'} "
                                     f"{'approved' if last.approved else 'rejected'}")
                self._last_action_at = decision_rec.timestamp
            if result.matched != self._last_matched:
                self._log(tick, "info", f"Rules matched: {', '.join(result.matched) if result.matched else 'none'}")
                self._last_matched = result.matched
            for o in outcomes:
                self._log(tick, "ok" if o.approved else "warn", o.reason)
            self._error = None
        self._bus.publish("agent", self.status())
        return decision_rec

    def burst_request(self, hold_seconds: float = 20.0) -> list[RequestOutcome]:
        """Demonstration helper: request AC, fan and lights ON right now (used by the contention scenario)."""
        outcomes: list[RequestOutcome] = []
        for device in (DeviceType.AC, DeviceType.FAN, DeviceType.LIGHTS):
            d = self._controller.request_device(self.room, device, True, source=self.agent_id,
                                                reason="contention scenario", hold_seconds=hold_seconds)
            outcomes.append(RequestOutcome(device.value, True, d.approved, d.reason))
        with self._lock:
            self._approved += sum(o.approved for o in outcomes)
            self._rejected += sum(not o.approved for o in outcomes)
            for o in outcomes:
                self._log(self._control.tick, "ok" if o.approved else "warn", o.reason)
            self._last_action = f"Burst: {sum(o.approved for o in outcomes)}/3 requests approved"
            self._last_action_at = time.time()
        self._bus.publish("agent", self.status())
        return outcomes

    # ------------------------------------------------------------------ thread
    def start(self) -> None:
        """Start the agent's worker thread (idempotent)."""
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name=f"agent-{self.agent_id}", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        """Stop the worker thread and wait for it (max 3 s)."""
        self._stop.set()
        self._control.signal_tick()
        if self._thread:
            self._thread.join(timeout=3)

    def _run(self) -> None:
        last_seen = -1
        while not self._stop.is_set():
            tick = self._control.wait_for_tick(last_seen, timeout=0.25)
            if tick is None:
                continue
            last_seen = tick
            if self._control.state is not SimState.RUNNING:
                continue
            try:
                self.step(tick)
            except Exception as exc:  # the agent must survive any single failed cycle
                log.exception("agent %s failed", self.agent_id)
                with self._lock:
                    self._error = f"{type(exc).__name__}: {exc}"
                    self._phase = "error"
                    self._log(tick, "error", self._error)
                self._events.publish("system", f"Agent {self.agent_id} failed: {exc}", severity="warning",
                                     room=self.room, agent=self.agent_id, status="error")
