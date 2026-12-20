"""Immutability and defensive copying of DTOs."""
import dataclasses

import pytest

from backend.models.decisions import AgentDecision, RequestOutcome
from backend.models.events import EventLog
from backend.models.snapshots import BuildingSnapshot, RoomSnapshot
from backend.models.telemetry import DeviceReading, PowerSample, TelemetryRecord


def reading(on=True):
    return DeviceReading("ac", on, 1000.0 if on else 0.0)


def test_frozen_dataclasses_reject_assignment():
    ev = EventLog(1, 0.0, "device_on", "info", "x")
    for obj, attr in [(reading(), "on"), (ev, "description"),
                      (RoomSnapshot("A", 20, 24, True, (reading(),), 0.0), "temperature")]:
        with pytest.raises(dataclasses.FrozenInstanceError):
            setattr(obj, attr, 1)


def test_telemetry_copies_input_list():
    devices = [reading()]
    rec = TelemetryRecord(0.0, 1, "A", 22.0, True, 1000.0, devices)
    devices.append(reading())          # mutate the caller's list afterwards
    assert len(rec.devices) == 1 and isinstance(rec.devices, tuple)


def test_telemetry_returned_dict_is_a_copy():
    rec = TelemetryRecord(0.0, 1, "A", 22.0, True, 1000.0, [reading()])
    states = rec.device_states()
    states["ac"] = False
    assert rec.device_states()["ac"] is True


def test_event_details_defensive_copy_in_and_out():
    src = {"k": "v"}
    ev = EventLog(1, 0.0, "system", "info", "x", details=src)
    src["k"] = "changed"
    assert ev.details_dict() == {"k": "v"}
    out = ev.details_dict()
    out["new"] = "1"
    assert "new" not in ev.details_dict()
    assert isinstance(ev.details, tuple)


def test_power_sample_normalises_mappings_and_copies():
    rooms = {"A": 10.0}
    s = PowerSample(0.0, 1, 10.0, 100.0, rooms, {"ac": 10.0}, {"A": True})
    rooms["B"] = 5.0
    assert s.rooms_dict() == {"A": 10.0}
    s.rooms_dict()["Z"] = 1
    assert "Z" not in s.rooms_dict()


def test_building_snapshot_copies_rooms_list():
    rooms = [RoomSnapshot("A", 20, 24, True, (reading(False),), 0.0)]
    b = BuildingSnapshot(0.0, 100.0, rooms)
    rooms.clear()
    assert len(b.rooms) == 1


def test_agent_decision_copies_sequences():
    outs = [RequestOutcome("ac", True, True, "ok")]
    d = AgentDecision("a", "r", 0.0, 1, "obs", ["R1"], outs, "s", ["step"])
    outs.clear()
    assert len(d.outcomes) == 1 and d.matched_rules == ("R1",)


@pytest.mark.parametrize("kwargs", [
    dict(device="", on=True, watts=1.0),
    dict(device="ac", on=True, watts=-1.0),
    dict(device="ac", on=False, watts=5.0),            # OFF device must not draw power
    dict(device="ac", on=True, watts=float("nan")),
])
def test_device_reading_validation(kwargs):
    with pytest.raises(ValueError):
        DeviceReading(**kwargs)


def test_telemetry_power_must_match_devices():
    with pytest.raises(ValueError):
        TelemetryRecord(0.0, 1, "A", 22.0, True, 5.0, [reading()])


def test_power_sample_rejects_total_over_limit():
    with pytest.raises(ValueError):
        PowerSample(0.0, 1, 101.0, 100.0, (), (), ())


def test_event_rejects_bad_severity():
    with pytest.raises(ValueError):
        EventLog(1, 0.0, "x", "boom", "d")
