"""Creates, starts and coordinates the room agents."""
from __future__ import annotations

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
import threading

from backend.agents.room_agent import RoomAgent
from backend.core.devices import DeviceType
from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings
from backend.dsl.rule_engine import RuleEngine
from backend.services.event_service import EventService
from backend.services.message_bus import MessageBus
from backend.services.rule_service import RuleService
from backend.simulation.control import SimulationControl


def _agent_id(room: str) -> str:
    return "agent-" + "".join(c.lower() if c.isalnum() else "-" for c in room).strip("-")


class AgentManager:
    """Owns one :class:`RoomAgent` per room."""

    def __init__(self, controller: PowerController, rules: RuleService, engine: RuleEngine,
                 control: SimulationControl, settings: Callable[[], SystemSettings], bus: MessageBus,
                 events: EventService) -> None:
        self._controller = controller
        self._events = events
        self._bus = bus
        self._agents = {room: RoomAgent(_agent_id(room), room, controller, rules, engine, control, settings, bus, events)
                        for room in controller.room_names()}

    def agents(self) -> tuple[RoomAgent, ...]:
        return tuple(self._agents.values())

    def agent_for(self, room: str) -> RoomAgent:
        return self._agents[room]

    def start(self) -> None:
        for a in self._agents.values():
            a.start()

    def stop(self) -> None:
        for a in self._agents.values():
            a.stop()

    def reset(self) -> None:
        for a in self._agents.values():
            a.reset_stats()

    def statuses(self) -> list[dict]:
        return [a.status() for a in self._agents.values()]

    def run_contention_scenario(self) -> dict:
        """All agents ask for *everything* at the same instant (barrier) while the building is empty.

        Total demand (3 x 1080 W by default) exceeds the limit, so the controller must reject some
        requests; the result reports the approved/rejected split and that the limit was never exceeded.
        """
        self._events.publish("scenario", "Contention scenario: every agent requests all devices simultaneously",
                             severity="warning", status="info")
        for room in self._controller.room_names():
            for device in DeviceType:
                self._controller.request_device(room, device, False, source="scenario", hold_seconds=0)
        agents = self.agents()
        barrier = threading.Barrier(len(agents))

        def work(agent: RoomAgent):
            barrier.wait(timeout=5)  # all agents fire at the same instant
            return agent.burst_request()

        with ThreadPoolExecutor(max_workers=len(agents), thread_name_prefix="burst") as pool:
            results = list(pool.map(work, agents))
        snap = self._controller.snapshot()
        flat = [o for r in results for o in r]
        approved = sum(o.approved for o in flat)
        rejected = len(flat) - approved
        ok = 0 <= snap.total_w <= snap.limit_w and self._controller.check_invariants()
        self._events.publish("scenario", f"Contention result: {approved} approved, {rejected} rejected; building at "
                             f"{snap.total_w:.0f}/{snap.limit_w:.0f} W - limit {'respected' if ok else 'VIOLATED'}",
                             severity="success" if ok else "critical", status="info")
        return {"approved": approved, "rejected": rejected, "total_w": snap.total_w, "limit_w": snap.limit_w,
                "limit_respected": ok,
                "per_agent": [{"agent": a.agent_id, "room": a.room, "outcomes": [o.to_dict() for o in r]}
                              for a, r in zip(agents, results)]}
