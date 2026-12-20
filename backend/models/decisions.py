"""Immutable decision records produced by agents and the power controller."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class PowerDecision:
    """The power controller's answer to one device request."""

    approved: bool
    changed: bool
    room: str
    device: str
    requested_on: bool
    source: str
    reason: str
    total_w: float
    limit_w: float
    timestamp: float

    def to_dict(self) -> dict[str, Any]:
        return {"approved": self.approved, "changed": self.changed, "room": self.room,
                "device": self.device, "requested_on": self.requested_on, "source": self.source,
                "reason": self.reason, "total_w": self.total_w, "limit_w": self.limit_w,
                "timestamp": self.timestamp}


@dataclass(frozen=True)
class RequestOutcome:
    """A request an agent made and how the controller answered."""

    device: str
    requested_on: bool
    approved: bool
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {"device": self.device, "requested_on": self.requested_on,
                "approved": self.approved, "reason": self.reason}


@dataclass(frozen=True)
class AgentDecision:
    """Everything one agent observed, decided and did in one cycle."""

    agent_id: str
    room: str
    timestamp: float
    tick: int
    observation: str
    matched_rules: tuple[str, ...]
    outcomes: tuple[RequestOutcome, ...]
    summary: str
    steps: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, "matched_rules", tuple(self.matched_rules))
        object.__setattr__(self, "outcomes", tuple(self.outcomes))
        object.__setattr__(self, "steps", tuple(self.steps))

    def to_dict(self) -> dict[str, Any]:
        return {"agent_id": self.agent_id, "room": self.room, "timestamp": self.timestamp,
                "tick": self.tick, "observation": self.observation,
                "matched_rules": list(self.matched_rules),
                "outcomes": [o.to_dict() for o in self.outcomes],
                "summary": self.summary, "steps": list(self.steps)}
