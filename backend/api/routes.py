"""REST endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import ValidationError

from backend.api.schemas import (DeviceCommand, EnabledBody, EnvironmentBody, EvaluateBody, NewRuleBody,
                                 ReorderBody, SourceBody)
from backend.core.devices import parse_device
from backend.core.errors import DuplicateRuleError, RuleError, UnknownRoomError, UnknownRuleError
from backend.core.settings import SystemSettings
from backend.core.system_state import SystemState
from backend.dsl.rule_engine import EvalContext
from backend.models.events import EventLog
from backend.services.monitoring_service import RANGES

router = APIRouter(prefix="/api")


def system(request: Request) -> SystemState:
    return request.app.state.system


def _room_or_404(sys: SystemState, room: str) -> None:
    if room not in sys.controller.room_names():
        raise HTTPException(404, f"unknown room '{room}'")


def _issues(exc: RuleError) -> dict[str, Any]:
    return {"message": str(exc), "issues": [i.to_dict() for i in exc.issues]}


# ---------------------------------------------------------------- system
@router.get("/health")
def health(request: Request) -> dict[str, Any]:
    sys = system(request)
    return {"status": "ok", "power_invariant_ok": sys.controller.check_invariants(),
            "simulation": sys.simulation_status(), "ws_clients": request.app.state.hub.client_count}


@router.get("/state")
def state(request: Request) -> dict[str, Any]:
    return system(request).full_state()


# ------------------------------------------------------------ simulation
@router.post("/simulation/{action}")
def simulation(action: str, request: Request) -> dict[str, Any]:
    if action not in ("start", "pause", "resume", "reset"):
        raise HTTPException(400, f"unknown simulation action '{action}'")
    try:
        return system(request).set_simulation(action)
    except ValueError as exc:  # invalid state transition
        raise HTTPException(409, str(exc)) from exc


@router.get("/settings")
def get_settings(request: Request) -> dict[str, Any]:
    return system(request).settings.model_dump(mode="json")


@router.put("/settings")
def put_settings(body: dict[str, Any], request: Request) -> dict[str, Any]:
    try:
        new = SystemSettings.model_validate(body)
    except ValidationError as exc:
        raise HTTPException(422, [{"loc": [str(x) for x in e["loc"]], "msg": e["msg"]} for e in exc.errors()]) from exc
    try:
        system(request).update_settings(new)
    except ValueError as exc:
        raise HTTPException(422, [{"loc": ["rooms"], "msg": str(exc)}]) from exc
    return new.model_dump(mode="json")


# ----------------------------------------------------------------- rooms
@router.get("/rooms/{room}")
def get_room(room: str, request: Request) -> dict[str, Any]:
    sys = system(request)
    _room_or_404(sys, room)
    agent = sys.agents.agent_for(room)
    events = sys.events.query(room=room, limit=30)
    return {"room": sys.controller.room_snapshot(room).to_dict(), "agent": agent.status(),
            "events": [e.to_dict() for e in events], "holds": [h for h in sys.controller.active_holds() if h["room"] == room]}


@router.post("/rooms/{room}/devices/{device}")
def command_device(room: str, device: str, body: DeviceCommand, request: Request) -> dict[str, Any]:
    """Manual control.  Goes through PowerController.request_device exactly like an agent request."""
    sys = system(request)
    _room_or_404(sys, room)
    try:
        dev = parse_device(device)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    decision = sys.controller.request_device(room, dev, body.on, source="manual", reason="manual control")
    return decision.to_dict()


@router.post("/rooms/{room}/environment")
def set_environment(room: str, body: EnvironmentBody, request: Request) -> dict[str, Any]:
    """Sensor override for demonstrations (e.g. a heat spike).  Never touches device state."""
    sys = system(request)
    _room_or_404(sys, room)
    if body.temperature is None and body.occupancy is None:
        raise HTTPException(422, "give temperature and/or occupancy")
    try:
        sys.simulator.inject(room, temperature=body.temperature, occupancy=body.occupancy)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return sys.controller.room_snapshot(room).to_dict()


# ---------------------------------------------------------------- agents
@router.get("/agents")
def agents(request: Request) -> list[dict[str, Any]]:
    return system(request).agents.statuses()


@router.post("/scenarios/contention")
def contention(request: Request) -> dict[str, Any]:
    return system(request).agents.run_contention_scenario()


# ----------------------------------------------------------------- rules
@router.get("/rules")
def list_rules(request: Request) -> dict[str, Any]:
    sys = system(request)
    return {"version": sys.rules.version, "rules": [r.to_dict() for r in sys.rules.list_rules()]}


@router.post("/rules", status_code=201)
def add_rule(body: NewRuleBody, request: Request) -> dict[str, Any]:
    try:
        added = system(request).rules.add_from_source(body.source, body.enabled)
    except DuplicateRuleError as exc:
        raise HTTPException(409, _issues(exc)) from exc
    except RuleError as exc:
        raise HTTPException(422, _issues(exc)) from exc
    return {"rules": [r.to_dict() for r in added]}


@router.put("/rules/{rule_id}")
def update_rule(rule_id: str, body: SourceBody, request: Request) -> dict[str, Any]:
    try:
        return system(request).rules.update(rule_id, body.source).to_dict()
    except UnknownRuleError as exc:
        raise HTTPException(404, f"unknown rule '{rule_id}'") from exc
    except DuplicateRuleError as exc:
        raise HTTPException(409, _issues(exc)) from exc
    except RuleError as exc:
        raise HTTPException(422, _issues(exc)) from exc


@router.patch("/rules/{rule_id}")
def toggle_rule(rule_id: str, body: EnabledBody, request: Request) -> dict[str, Any]:
    try:
        return system(request).rules.set_enabled(rule_id, body.enabled).to_dict()
    except UnknownRuleError as exc:
        raise HTTPException(404, f"unknown rule '{rule_id}'") from exc


@router.delete("/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: str, request: Request) -> None:
    try:
        system(request).rules.delete(rule_id)
    except UnknownRuleError as exc:
        raise HTTPException(404, f"unknown rule '{rule_id}'") from exc


@router.post("/rules-order")
def reorder_rules(body: ReorderBody, request: Request) -> dict[str, Any]:
    try:
        system(request).rules.reorder(body.ids)
    except RuleError as exc:
        raise HTTPException(422, _issues(exc)) from exc
    return {"ok": True}


@router.post("/rules-defaults")
def restore_defaults(request: Request) -> dict[str, Any]:
    system(request).rules.restore_defaults()
    return {"ok": True}


@router.post("/dsl/validate")
def validate(body: SourceBody, request: Request) -> dict[str, Any]:
    """Run the real ANTLR parser and return grammar acceptance, issues and the AST built from the parse tree."""
    result = system(request).parser.parse(body.source)
    if not result.ok:
        return {"valid": False, "issues": [i.to_dict() for i in result.issues], "ast": None, "rules": []}
    return {"valid": True, "issues": [], "ast": result.program.to_tree(),
            "rules": [r.readable() | {"depth": r.condition.depth(), "nodes": r.condition.size()} for r in result.program.rules]}


@router.post("/dsl/evaluate")
def evaluate(body: EvaluateBody, request: Request) -> dict[str, Any]:
    """Dry-run: execute the AST of the given source against hypothetical sensor values (no devices are touched)."""
    sys = system(request)
    result = sys.parser.parse(body.source)
    if not result.ok:
        raise HTTPException(422, {"message": "source has errors", "issues": [i.to_dict() for i in result.issues]})
    ctx = EvalContext(body.occupancy, body.temperature, body.target, body.load, body.power)
    outcome = sys.engine.evaluate(result.program.rules, ctx)
    traces = [{"rule": r.name, "trace": sys.engine.trace_condition(r.condition, ctx)} for r in result.program.rules]
    return {"matched": list(outcome.matched),
            "desired": [{"device": d.value, "on": on, "rule": rule} for d, on, rule in outcome.desired],
            "conflicts": list(outcome.conflicts), "traces": traces}


# ----------------------------------------------------------------- events
@router.get("/events")
def events(request: Request, room: str | None = None, category: str | None = None,
           severity: str | None = None, agent: str | None = None,
           limit: int = Query(200, ge=1, le=2000)) -> list[dict[str, Any]]:
    found: tuple[EventLog, ...] = system(request).events.query(room=room, category=category, severity=severity,
                                                                agent=agent, limit=limit)
    return [e.to_dict() for e in found]


@router.get("/analytics")
def analytics(request: Request, range: str = "15m") -> dict[str, Any]:
    if range not in RANGES:
        raise HTTPException(422, f"range must be one of {list(RANGES)}")
    return system(request).monitor.analytics(range)
