"""RoomState / BuildingGrid / SharedPowerState: AF, RI, checkRep, boundary values, rep exposure."""
import pytest

from backend.core.building import BuildingGrid
from backend.core.devices import DeviceRatings, DeviceType, parse_device
from backend.core.errors import UnknownRoomError
from backend.core.power_controller import SharedPowerState
from backend.core.room import MAX_TEMP_C, MIN_TEMP_C, RoomState

TOKEN = object()
RATINGS = DeviceRatings()


def room(name="R", temp=22.0, target=24.0, occ=False):
    return RoomState(name, temp, target, occ, TOKEN)


def test_parse_device_accepts_text_and_enum_member():
    assert parse_device(" AC ") is DeviceType.AC
    assert parse_device(DeviceType.LIGHTS) is DeviceType.LIGHTS      # regression: BUG-1


def test_parse_device_rejects_unknown():
    with pytest.raises(ValueError):
        parse_device("toaster")


@pytest.mark.parametrize("bad", [0, -5, float("inf"), "x", None])
def test_ratings_reject_invalid(bad):
    with pytest.raises(ValueError):
        DeviceRatings(ac=bad)


def test_room_initial_state_all_devices_off():
    r = room()
    assert r.devices_on() == () and r.power_w(RATINGS) == 0.0 and r.checkRep()


@pytest.mark.parametrize("t", [MIN_TEMP_C, MAX_TEMP_C, 0.0])     # boundaries + interior
def test_room_temperature_valid_partition(t):
    r = room()
    r.set_temperature(t)
    assert r.snapshot(RATINGS, 0).temperature == t


@pytest.mark.parametrize("t", [MIN_TEMP_C - 0.01, MAX_TEMP_C + 0.01, float("nan"), float("inf"), "hot", True])
def test_room_temperature_invalid_partition(t):
    r = room()
    with pytest.raises(ValueError):
        r.set_temperature(t)
    assert r.checkRep()


@pytest.mark.parametrize("name", ["", "   ", None, "x" * 41])
def test_room_rejects_bad_names(name):
    with pytest.raises(ValueError):
        RoomState(name, 20, 24, False, TOKEN)


def test_room_occupancy_must_be_bool():
    with pytest.raises(ValueError):
        room().set_occupancy(1)


def test_set_device_requires_authority_token():
    r = room()
    with pytest.raises(PermissionError):
        r.set_device(DeviceType.AC, True, authority=object())
    assert not r.is_on(DeviceType.AC)
    r.set_device(DeviceType.AC, True, authority=TOKEN)
    assert r.is_on(DeviceType.AC) and r.power_w(RATINGS) == 1000.0


def test_room_checkrep_detects_corruption():
    r = room()
    r._temperature = 999.0                      # simulate a bug that breaks the RI
    with pytest.raises(AssertionError):
        r.checkRep()
    r2 = room()
    del r2._devices[DeviceType.FAN]
    with pytest.raises(AssertionError):
        r2.checkRep()


def test_room_devices_on_is_a_copy_and_snapshot_is_detached():
    r = room()
    r.set_device(DeviceType.FAN, True, authority=TOKEN)
    on = r.devices_on()
    snap = r.snapshot(RATINGS, 0)
    r.set_device(DeviceType.FAN, False, authority=TOKEN)
    assert on == (DeviceType.FAN,) and snap.is_on("fan")    # old views unaffected
    assert isinstance(on, tuple)


def test_grid_rejects_empty_and_duplicates():
    with pytest.raises(ValueError):
        BuildingGrid([])
    with pytest.raises(ValueError):
        BuildingGrid([room("A"), room("A")])


def test_grid_unknown_room_and_no_representation_exposure():
    g = BuildingGrid([room("A"), room("B")])
    with pytest.raises(UnknownRoomError):
        g.is_on("Z", DeviceType.AC)
    names = g.room_names()
    assert names == ("A", "B") and isinstance(names, tuple)
    assert not hasattr(g, "room")                           # RoomState objects are never handed out


def test_grid_total_power_and_snapshot():
    g = BuildingGrid([room("A"), room("B")])
    g.set_device("A", DeviceType.AC, True, authority=TOKEN)
    g.set_device("B", DeviceType.LIGHTS, True, authority=TOKEN)
    assert g.total_power(RATINGS) == 1020.0
    snap = g.snapshot(RATINGS, 0.0, 3000.0)
    assert snap.total_w == 1020.0 and snap.available_w == 1980.0 and snap.active_devices == 2


def test_grid_checkrep_detects_renamed_key():
    g = BuildingGrid([room("A")])
    g._rooms["Wrong"] = g._rooms.pop("A")
    with pytest.raises(AssertionError):
        g.checkRep()


K1, K2 = ("A", DeviceType.AC), ("B", DeviceType.AC)


def test_shared_power_allocate_to_exact_limit_boundary():
    p = SharedPowerState(2000.0)
    assert p.try_allocate(K1, 1000.0) and p.try_allocate(K2, 1000.0)     # exactly at the limit
    assert p.total() == 2000.0 and p.available() == 0.0


def test_shared_power_rejects_one_watt_over_and_leaves_state_unchanged():
    p = SharedPowerState(1999.0)
    assert p.try_allocate(K1, 1000.0)
    assert p.try_allocate(K2, 1000.0) is False
    assert p.total() == 1000.0 and p.allocation(K2) == 0.0


def test_shared_power_release_and_double_allocate():
    p = SharedPowerState(2000.0)
    p.try_allocate(K1, 500.0)
    with pytest.raises(KeyError):
        p.try_allocate(K1, 1.0)
    assert p.release(K1) == 500.0 and p.release(K1) == 0.0 and p.total() == 0.0


@pytest.mark.parametrize("bad", [0, -1, float("nan"), "5"])
def test_shared_power_rejects_bad_watts(bad):
    with pytest.raises(ValueError):
        SharedPowerState(100.0).try_allocate(K1, bad)


@pytest.mark.parametrize("bad", [0, -10, float("inf")])
def test_shared_power_rejects_bad_limit(bad):
    with pytest.raises(ValueError):
        SharedPowerState(bad)


def test_shared_power_checkrep_catches_limit_violation():
    p = SharedPowerState(100.0)
    p._alloc[K1] = 150.0                      # what a buggy non-atomic update would produce
    with pytest.raises(AssertionError, match="RI VIOLATED"):
        p.checkRep()


def test_shared_power_allocations_is_defensive_copy():
    p = SharedPowerState(100.0)
    p.try_allocate(K1, 10.0)
    p.allocations()[K2] = 90.0
    assert p.total() == 10.0


def test_shared_power_replace_is_all_or_nothing():
    p = SharedPowerState(100.0)
    p.try_allocate(K1, 60.0)
    with pytest.raises(ValueError):
        p.replace(50.0, {K1: 60.0})
    assert p.limit == 100.0 and p.total() == 60.0
