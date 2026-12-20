"""PowerController behaviour: approvals, rejections, release, thresholds, settings changes, holds."""
import pytest

from backend.core.devices import DeviceType
from backend.core.errors import UnknownRoomError
from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings
from backend.services.event_service import EventService
from backend.tests.conftest import make_settings

AC, FAN, LIGHTS = DeviceType.AC, DeviceType.FAN, DeviceType.LIGHTS


def test_initial_state_all_off_invariant_holds(controller):
    assert controller.snapshot().total_w == 0 and controller.check_invariants()


def test_approve_then_release(controller, events):
    d = controller.request_device("Office", AC, True, source="t")
    assert d.approved and d.changed and controller.snapshot().total_w == 1000
    d = controller.request_device("Office", AC, False, source="t")
    assert d.approved and controller.snapshot().total_w == 0
    cats = [e.category for e in events.query()]
    assert "device_on" in cats and "device_off" in cats


def test_idempotent_request_changes_nothing_and_logs_nothing(controller, events):
    controller.request_device("Office", FAN, True, source="t")
    n = len(events.query())
    d = controller.request_device("Office", FAN, True, source="t")
    assert d.approved and not d.changed and len(events.query()) == n


def test_reject_when_exceeding_limit_is_atomic():
    s = make_settings(power_limit_w=1500.0, critical_threshold_pct=100.0)
    c = PowerController(s, EventService())
    assert c.request_device("Office", AC, True, source="a").approved
    d = c.request_device("Laboratory", AC, True, source="b")
    assert not d.approved and "only 500 W available" in d.reason
    assert c.snapshot().total_w == 1000 and not c.snapshot().room("Laboratory").is_on("ac")


def test_exact_limit_boundary_is_approved_and_one_more_watt_is_not():
    s = make_settings(power_limit_w=2000.0, critical_threshold_pct=100.0)
    c = PowerController(s, EventService())
    assert c.request_device("Office", AC, True, source="a").approved
    assert c.request_device("Laboratory", AC, True, source="a").approved       # exactly 2000 / 2000
    assert c.snapshot().total_w == 2000
    assert not c.request_device("Conference Room", LIGHTS, True, source="a").approved


def test_non_essential_refused_close_to_limit_but_lights_allowed(controller):
    for room in ("Office", "Laboratory"):
        assert controller.request_device(room, AC, True, source="a").approved
        assert controller.request_device(room, FAN, True, source="a").approved
    d = controller.request_device("Conference Room", AC, True, source="a")   # 2120 + 1000 > 2850
    assert not d.approved and "non-essential" in d.reason
    assert controller.request_device("Conference Room", LIGHTS, True, source="a").approved


def test_rejection_event_recorded(controller, events):
    controller.request_device("Office", AC, True, source="x")
    controller.request_device("Laboratory", AC, True, source="x")
    controller.request_device("Conference Room", AC, True, source="agent-conf")
    rejected = events.query(category="request_rejected")
    assert len(rejected) == 1 and rejected[0].status == "rejected" and rejected[0].agent == "agent-conf"


def test_rejected_request_emits_no_extra_warning(controller, events):
    controller.request_device("Office", AC, True, source="a")
    controller.request_device("Laboratory", AC, True, source="a")
    controller.request_device("Office", FAN, True, source="a")
    n_before = len(events.query(category="warning"))
    controller.request_device("Conference Room", AC, True, source="a")      # rejected -> no state change
    assert len(events.query(category="warning")) == n_before


def test_high_load_warning_emitted_once_crossing_threshold():
    s = make_settings(power_limit_w=1250.0, critical_threshold_pct=100.0, warning_threshold_pct=80.0)
    ev = EventService()
    c = PowerController(s, ev)
    c.request_device("Office", AC, True, source="a")                        # 80% -> warning
    c.request_device("Office", FAN, True, source="a")                       # still >= 80%, no 2nd warning
    assert len(ev.query(category="warning")) == 1


def test_unknown_room_and_device_and_non_bool(controller):
    with pytest.raises(UnknownRoomError):
        controller.request_device("Attic", AC, True, source="t")
    with pytest.raises(ValueError):
        controller.request_device("Office", "toaster", True, source="t")
    with pytest.raises(ValueError):
        controller.request_device("Office", AC, "yes", source="t")


def test_manual_hold_is_reported_and_expires(controller):
    controller.request_device("Office", AC, True, source="manual")
    assert controller.hold_remaining("Office", AC) > 0
    assert controller.active_holds()[0]["device"] == "ac"
    controller.request_device("Office", FAN, True, source="agent-x")
    assert controller.hold_remaining("Office", FAN) == 0


def test_lowering_limit_sheds_devices_and_keeps_invariant(controller):
    for room in ("Office", "Laboratory", "Conference Room"):
        controller.request_device(room, LIGHTS, True, source="t")
    controller.request_device("Office", AC, True, source="t")
    controller.request_device("Laboratory", AC, True, source="t")
    assert controller.snapshot().total_w == 2060
    controller.apply_settings(make_settings(power_limit_w=1100.0))
    snap = controller.snapshot()
    assert snap.total_w <= 1100 and snap.limit_w == 1100
    assert snap.room("Office").is_on("lights")                              # essential devices are shed last
    assert controller.check_invariants()


def test_changing_ratings_reprices_running_devices(controller):
    controller.request_device("Office", AC, True, source="t")
    controller.apply_settings(make_settings(device_ratings={"ac_w": 1500.0}))
    assert controller.snapshot().total_w == 1500 and controller.check_invariants()


def test_apply_settings_rejects_changed_room_names(controller):
    data = make_settings().model_dump()
    data["rooms"][0]["name"] = "Attic"
    with pytest.raises(ValueError):
        controller.apply_settings(SystemSettings.model_validate(data))


def test_reset_clears_everything(controller, settings):
    controller.request_device("Office", AC, True, source="manual")
    controller.reset(settings)
    assert controller.snapshot().total_w == 0 and controller.active_holds() == []


def test_controller_invariant_check_detects_inconsistent_state(controller):
    controller.request_device("Office", AC, True, source="t")
    controller._power.release(("Office", AC))          # simulate a bug: allocation lost, device still ON
    with pytest.raises(AssertionError, match="disagrees"):
        controller.check_invariants()


def test_update_environment_never_touches_devices(controller):
    controller.request_device("Office", AC, True, source="t")
    controller.update_environment("Office", temperature=40.0, occupancy=False)
    snap = controller.room_snapshot("Office")
    assert snap.temperature == 40.0 and not snap.occupancy and snap.is_on("ac")
