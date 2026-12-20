"""Agents, simulator, monitoring, settings validation and the full API."""
import time

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from backend.core.devices import DeviceType
from backend.core.settings import SystemSettings, default_settings
from backend.core.system_state import SystemState
from backend.main import create_app
from backend.simulation.control import SimState


@pytest.fixture
def system():
    s = SystemState(seed=7)
    yield s
    s.shutdown()


def run_ticks(s, n):
    for _ in range(n):
        s.simulator.step()


# ---------------------------------------------------------------- settings
@pytest.mark.parametrize("patch", [
    {"power_limit_w": 50}, {"power_limit_w": 1e9}, {"simulation_speed": 0}, {"simulation_speed": 11},
    {"ambient_min_c": 33, "ambient_max_c": 30}, {"warning_threshold_pct": 96, "critical_threshold_pct": 95},
    {"occupancy_change_prob": 0.9}, {"rooms": []},
])
def test_settings_validation_rejects(patch):
    data = default_settings().model_dump()
    data.update(patch)
    with pytest.raises(ValidationError):
        SystemSettings.model_validate(data)


def test_settings_boundaries_accepted_and_duplicate_rooms_rejected():
    data = default_settings().model_dump()
    data.update(power_limit_w=100, simulation_speed=0.25)
    SystemSettings.model_validate(data)
    data["rooms"][1]["name"] = data["rooms"][0]["name"]
    with pytest.raises(ValidationError):
        SystemSettings.model_validate(data)


# ------------------------------------------------------------------ agents
def test_agent_turns_lights_on_for_occupied_room_via_controller(system):
    agent = system.agents.agent_for("Office")
    decision = agent.step(1)
    assert any(o.device == "lights" and o.approved for o in decision.outcomes)
    assert system.controller.room_snapshot("Office").is_on("lights")
    assert agent.status()["successful_requests"] >= 1


def test_agent_requests_ac_for_hot_lab_and_rejected_requests_back_off(system):
    system.controller.update_environment("Laboratory", temperature=30.0)
    for other in ("Office", "Conference Room"):
        system.controller.request_device(other, DeviceType.AC, True, source="t")
    system.controller.request_device("Office", DeviceType.FAN, True, source="t")
    lab = system.agents.agent_for("Laboratory")
    lab.step(1)
    assert lab.status()["rejected_requests"] >= 1                     # AC refused near the limit
    n = lab.status()["rejected_requests"]
    lab.step(2)                                                       # cooldown: no repeated spam
    assert lab.status()["rejected_requests"] == n
    assert any("waiting" in s for s in lab.status()["steps"])


def test_agent_respects_manual_hold(system):
    system.controller.request_device("Office", DeviceType.LIGHTS, True, source="manual")
    system.controller.update_environment("Office", occupancy=False)
    system.agents.agent_for("Office").step(1)                         # rule says lights OFF, but held
    assert system.controller.room_snapshot("Office").is_on("lights")


def test_agent_follows_edited_rules_at_runtime(system):
    system.controller.update_environment("Conference Room", occupancy=True)
    for r in system.rules.list_rules():
        system.rules.set_enabled(r.id, False)
    system.rules.add_from_source("RULE OnlyFan { WHEN occupancy == true THEN fan ON; }")
    system.agents.agent_for("Conference Room").step(1)
    snap = system.controller.room_snapshot("Conference Room")
    assert snap.is_on("fan") and not snap.is_on("lights")


def test_agents_run_concurrently_in_threads_and_pause(system):
    system.start(autostart=False)
    system.control.set_state(SimState.RUNNING)
    run_ticks(system, 3)
    time.sleep(0.5)
    assert all(a["cycles"] >= 1 for a in system.agents.statuses())
    assert {a["worker_status"] for a in system.agents.statuses()} == {"running"}
    system.set_simulation("pause")
    assert {a["worker_status"] for a in system.agents.statuses()} == {"paused"}


def test_contention_scenario_respects_limit(system):
    result = system.agents.run_contention_scenario()
    assert result["limit_respected"] and result["rejected"] >= 1 and result["total_w"] <= result["limit_w"]


# --------------------------------------------------------------- simulator
def test_simulator_step_records_telemetry_and_is_bounded(system):
    run_ticks(system, 50)
    samples = system.monitor.recent(100)
    assert len(samples) == 50 and all(0 <= s.total_w <= s.limit_w for s in samples)
    for r in system.controller.snapshot().rooms:
        assert 10 <= r.temperature <= 45


def test_simulator_deterministic_with_seed():
    a, b = SystemState(seed=3), SystemState(seed=3)
    run_ticks(a, 20); run_ticks(b, 20)
    assert [r.temperature for r in a.controller.snapshot().rooms] == [r.temperature for r in b.controller.snapshot().rooms]


def test_inject_validates_and_goes_through_environment_only(system):
    system.simulator.inject("Office", temperature=35.0)
    assert system.controller.room_snapshot("Office").temperature == 35.0
    with pytest.raises(ValueError):
        system.simulator.inject("Office", temperature=500.0)


def test_simulation_state_machine_and_reset(system):
    with pytest.raises(ValueError):
        system.set_simulation("pause")
    system.set_simulation("start")
    with pytest.raises(ValueError):
        system.set_simulation("start")
    system.set_simulation("pause"); system.set_simulation("resume")
    system.controller.request_device("Office", DeviceType.AC, True, source="t")
    system.set_simulation("reset")
    assert system.control.state is SimState.STOPPED and system.controller.snapshot().total_w == 0
    assert system.monitor.recent() == ()


def test_analytics_uses_recorded_data(system):
    system.agents.agent_for("Office").step(1)
    run_ticks(system, 10)
    a = system.monitor.analytics("5m")
    assert a["samples"] == 10 and a["requests"]["approved"] >= 1 and a["series"]
    assert abs(a["energy_wh"]["total"] - sum(a["energy_wh"]["rooms"].values())) < 0.05
    with pytest.raises(ValueError):
        system.monitor.analytics("forever")


# --------------------------------------------------------------------- API
@pytest.fixture
def client():
    with TestClient(create_app(autostart=False, seed=1)) as c:
        yield c


def test_api_state_and_health(client):
    st = client.get("/api/state").json()
    assert len(st["building"]["rooms"]) == 3 and st["health"]["power_invariant_ok"]
    assert client.get("/api/health").json()["status"] == "ok"


def test_api_manual_control_goes_through_controller_and_cannot_exceed_limit(client):
    for room in ("Office", "Laboratory"):
        assert client.post(f"/api/rooms/{room}/devices/ac", json={"on": True}).json()["approved"]
    body = client.post("/api/rooms/Conference Room/devices/ac", json={"on": True}).json()
    assert body["approved"] is False and body["total_w"] <= body["limit_w"]
    assert client.get("/api/state").json()["building"]["total_w"] == 2000


def test_api_error_handling(client):
    assert client.post("/api/rooms/Attic/devices/ac", json={"on": True}).status_code == 404
    assert client.post("/api/rooms/Office/devices/toaster", json={"on": True}).status_code == 404
    assert client.post("/api/rooms/Office/devices/ac", json={"on": "yes"}).status_code == 422
    assert client.post("/api/simulation/explode").status_code == 400
    assert client.post("/api/simulation/pause").status_code == 409
    assert client.get("/api/analytics?range=bad").status_code == 422


def test_api_dsl_validate_returns_real_ast_and_errors(client):
    ok = client.post("/api/dsl/validate", json={"source": "RULE A { WHEN temperature > 28 THEN ac ON; }"}).json()
    assert ok["valid"] and ok["ast"]["children"][0]["label"] == "RULE A" and ok["rules"][0]["when"] == "temperature > 28"
    bad = client.post("/api/dsl/validate", json={"source": "RULE A { WHEN > THEN ac ON; }"}).json()
    assert not bad["valid"] and bad["issues"] and bad["ast"] is None


def test_api_dsl_evaluate_dry_run(client):
    r = client.post("/api/dsl/evaluate", json={"source": "RULE A { WHEN temperature > 28 AND occupancy == true THEN ac ON; }",
                                               "temperature": 30, "occupancy": True}).json()
    assert r["matched"] == ["A"] and r["desired"][0]["device"] == "ac" and r["traces"][0]["trace"]["result"] is True


def test_api_rule_crud(client):
    n = len(client.get("/api/rules").json()["rules"])
    created = client.post("/api/rules", json={"source": "RULE ApiRule { WHEN load > 10 THEN fan OFF; }"})
    assert created.status_code == 201
    rid = created.json()["rules"][0]["id"]
    assert client.post("/api/rules", json={"source": "RULE ApiRule { WHEN load > 11 THEN fan OFF; }"}).status_code == 409
    assert client.post("/api/rules", json={"source": "RULE Z { WHEN }"}).status_code == 422
    assert client.patch(f"/api/rules/{rid}", json={"enabled": False}).json()["enabled"] is False
    assert client.put(f"/api/rules/{rid}", json={"source": "RULE ApiRule { WHEN load > 12 THEN fan OFF; }"}).status_code == 200
    assert client.delete(f"/api/rules/{rid}").status_code == 204
    assert client.delete(f"/api/rules/{rid}").status_code == 404
    assert len(client.get("/api/rules").json()["rules"]) == n


def test_api_settings_validation_and_apply(client):
    cur = client.get("/api/settings").json()
    bad = {**cur, "power_limit_w": 5}
    assert client.put("/api/settings", json=bad).status_code == 422
    good = {**cur, "power_limit_w": 1500}
    assert client.put("/api/settings", json=good).status_code == 200
    assert client.get("/api/state").json()["building"]["limit_w"] == 1500


def test_api_events_filters_and_websocket_hello(client):
    client.post("/api/rooms/Office/devices/ac", json={"on": True})
    evs = client.get("/api/events", params={"room": "Office", "category": "device_on"}).json()
    assert evs and all(e["room"] == "Office" for e in evs)
    with client.websocket_connect("/ws") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "hello" and "building" in hello["data"]
        client.post("/api/rooms/Laboratory/devices/fan", json={"on": True})
        types = [ws.receive_json()["type"] for _ in range(2)]   # one event + one building snapshot
        assert sorted(types) == ["building", "event"]


def test_api_contention_and_environment(client):
    r = client.post("/api/scenarios/contention").json()
    assert r["limit_respected"] and r["total_w"] <= r["limit_w"]
    assert client.post("/api/rooms/Office/environment", json={"temperature": 31}).json()["temperature"] == 31
    assert client.post("/api/rooms/Office/environment", json={}).status_code == 422
