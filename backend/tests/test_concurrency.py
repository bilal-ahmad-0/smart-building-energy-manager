"""Concurrency: the power invariant must hold under heavy simultaneous requests."""
import random
import threading
from concurrent.futures import ThreadPoolExecutor

from backend.core.devices import DeviceType
from backend.core.power_controller import PowerController
from backend.services.event_service import EventService
from backend.tests.conftest import make_settings

ROOMS = ("Office", "Laboratory", "Conference Room")


def test_simultaneous_ac_requests_exactly_fit_the_budget():
    c = PowerController(make_settings(power_limit_w=2000.0, critical_threshold_pct=100.0), EventService())
    barrier = threading.Barrier(3)

    def ask(room):
        barrier.wait(timeout=5)
        return c.request_device(room, DeviceType.AC, True, source=room).approved

    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(ask, ROOMS))
    assert sorted(results) == [False, True, True]          # exactly two of three fit, never three
    assert c.snapshot().total_w == 2000 and c.check_invariants()


def test_essential_lights_contention():
    c = PowerController(make_settings(power_limit_w=100.0, device_ratings={"lights_w": 40.0}), EventService())
    barrier = threading.Barrier(3)

    def ask(room):
        barrier.wait(timeout=5)
        return c.request_device(room, DeviceType.LIGHTS, True, source=room).approved

    with ThreadPoolExecutor(3) as pool:
        assert sum(pool.map(ask, ROOMS)) == 2              # 80 W fit, 120 W would not
    assert c.snapshot().total_w == 80


def test_hammering_never_breaks_invariant_and_watcher_never_sees_violation():
    limit = 2500.0
    c = PowerController(make_settings(power_limit_w=limit, critical_threshold_pct=100.0), EventService())
    stop = threading.Event()
    violations: list[float] = []

    def watcher():
        while not stop.is_set():
            total = c.snapshot().total_w
            if not 0 <= total <= limit:
                violations.append(total)

    def worker(seed):
        rnd = random.Random(seed)
        for _ in range(800):
            c.request_device(rnd.choice(ROOMS), rnd.choice(list(DeviceType)), rnd.random() < 0.6, source=f"w{seed}")
            if rnd.random() < 0.02:
                c.check_invariants()

    w = threading.Thread(target=watcher)
    w.start()
    threads = [threading.Thread(target=worker, args=(i,)) for i in range(16)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
        assert not t.is_alive(), "worker hung: possible deadlock"
    stop.set()
    w.join(timeout=5)
    assert violations == [] and c.check_invariants()


def test_concurrent_settings_changes_and_requests_stay_consistent():
    c = PowerController(make_settings(), EventService())
    stop = threading.Event()

    def churn():
        i = 0
        while not stop.is_set():
            i += 1
            c.apply_settings(make_settings(power_limit_w=1200.0 if i % 2 else 3000.0))

    t = threading.Thread(target=churn)
    t.start()
    def worker(seed):
        rnd = random.Random(seed)
        for _ in range(500):
            c.request_device(rnd.choice(ROOMS), rnd.choice(list(DeviceType)), rnd.random() < 0.7, source="w")
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(worker, range(8)))
    stop.set()
    t.join(timeout=5)
    assert c.check_invariants()


def test_event_ids_unique_under_concurrency():
    ev = EventService()
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda _: [ev.publish("system", "x") for _ in range(200)], range(8)))
    ids = [e.id for e in ev.query(limit=2000)]
    assert len(ids) == len(set(ids)) == 1600
