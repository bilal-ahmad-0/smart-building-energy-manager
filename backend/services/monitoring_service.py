"""Records history (power samples) and computes analytics from real recorded data."""
from __future__ import annotations

import math
import threading
import time
from collections import deque
from collections.abc import Sequence
from typing import Any

from backend.models.snapshots import BuildingSnapshot
from backend.models.telemetry import PowerSample, TelemetryRecord
from backend.services.event_service import EventService

WH_PER_WATT_TICK = 1.0 / 60.0  # one tick = one simulated minute
RANGES = {"5m": 300.0, "15m": 900.0, "1h": 3600.0, "all": None}


class MonitoringService:
    """Bounded, thread-safe history of :class:`PowerSample` objects."""

    def __init__(self, events: EventService, max_samples: int = 7200) -> None:
        self._events = events
        self._lock = threading.Lock()
        self._samples: deque[PowerSample] = deque(maxlen=max_samples)
        self._latest: tuple[TelemetryRecord, ...] = ()

    def record(self, building: BuildingSnapshot, tick: int, telemetry: Sequence[TelemetryRecord]) -> PowerSample:
        """Store one sample for ``building`` and return it."""
        sample = PowerSample(
            timestamp=building.timestamp, tick=tick, total_w=building.total_w, limit_w=building.limit_w,
            rooms=tuple((r.name, r.power_w) for r in building.rooms),
            devices=tuple(sorted(building.power_by_device().items())),
            occupancy=tuple((r.name, r.occupancy) for r in building.rooms))
        with self._lock:
            self._samples.append(sample)
            self._latest = tuple(telemetry)
        return sample

    def recent(self, n: int = 180) -> tuple[PowerSample, ...]:
        with self._lock:
            return tuple(self._samples)[-n:]

    def clear(self) -> None:
        with self._lock:
            self._samples.clear()
            self._latest = ()

    def analytics(self, range_key: str = "15m", max_points: int = 240) -> dict[str, Any]:
        """Aggregate recorded data for the Energy Analytics page.

        Raises: ValueError for an unknown range key.
        """
        if range_key not in RANGES:
            raise ValueError(f"range must be one of {tuple(RANGES)}")
        span = RANGES[range_key]
        since = None if span is None else time.time() - span
        with self._lock:
            samples = [s for s in self._samples if since is None or s.timestamp >= since]
        events = self._events.all_since(since)

        series: list[dict[str, Any]] = []
        step = max(1, math.ceil(len(samples) / max_points)) if samples else 1
        for i in range(0, len(samples), step):
            chunk = samples[i:i + step]
            n = len(chunk)
            rooms: dict[str, float] = {}
            devices: dict[str, float] = {}
            occupancy: dict[str, float] = {}
            for s in chunk:
                for k, v in s.rooms:
                    rooms[k] = rooms.get(k, 0.0) + v / n
                for k, v in s.devices:
                    devices[k] = devices.get(k, 0.0) + v / n
                for k, v in s.occupancy:
                    occupancy[k] = occupancy.get(k, 0.0) + (1.0 if v else 0.0) / n
            total = sum(s.total_w for s in chunk) / n
            limit = chunk[-1].limit_w
            series.append({"t": chunk[-1].timestamp, "tick": chunk[-1].tick, "total_w": round(total, 1),
                           "limit_w": limit, "utilization": round(total / limit * 100, 1),
                           "rooms": {k: round(v, 1) for k, v in rooms.items()},
                           "devices": {k: round(v, 1) for k, v in devices.items()},
                           "occupancy": {k: round(v * 100, 0) for k, v in occupancy.items()}})

        energy_rooms: dict[str, float] = {}
        energy_devices: dict[str, float] = {}
        occ_sum: dict[str, int] = {}
        for s in samples:
            for k, v in s.rooms:
                energy_rooms[k] = energy_rooms.get(k, 0.0) + v * WH_PER_WATT_TICK
            for k, v in s.devices:
                energy_devices[k] = energy_devices.get(k, 0.0) + v * WH_PER_WATT_TICK
            for k, v in s.occupancy:
                occ_sum[k] = occ_sum.get(k, 0) + (1 if v else 0)
        n_samples = len(samples)

        approved = [e for e in events if e.category == "device_on" and e.status == "approved"]
        rejected = [e for e in events if e.category == "request_rejected"]
        by_device: dict[str, int] = {}
        by_room: dict[str, dict[str, int]] = {}
        for e in approved:
            dev = e.details_dict().get("device", "?")
            by_device[dev] = by_device.get(dev, 0) + 1
            if e.room:
                by_room.setdefault(e.room, {})
                by_room[e.room][dev] = by_room[e.room].get(dev, 0) + 1
        buckets: list[dict[str, Any]] = []
        if samples:
            t0, t1 = samples[0].timestamp, max(samples[-1].timestamp, samples[0].timestamp + 1)
            nb = min(24, max(1, len(samples)))
            width = (t1 - t0) / nb
            buckets = [{"t": t0 + (i + 1) * width, "approved": 0, "rejected": 0} for i in range(nb)]
            for e in approved:
                if t0 <= e.timestamp <= t1:
                    buckets[min(nb - 1, int((e.timestamp - t0) / width))]["approved"] += 1
            for e in rejected:
                if t0 <= e.timestamp <= t1:
                    buckets[min(nb - 1, int((e.timestamp - t0) / width))]["rejected"] += 1

        peak = max((s.total_w for s in samples), default=0.0)
        avg = sum(s.total_w for s in samples) / n_samples if n_samples else 0.0
        return {
            "range": range_key, "samples": n_samples, "series": series,
            "energy_wh": {"total": round(sum(energy_rooms.values()), 2),
                          "rooms": {k: round(v, 2) for k, v in energy_rooms.items()},
                          "devices": {k: round(v, 2) for k, v in energy_devices.items()}},
            "requests": {"approved": len(approved), "rejected": len(rejected), "buckets": buckets},
            "activations": {"by_device": by_device, "by_room": by_room},
            "occupancy_pct": {k: round(v / n_samples * 100, 1) for k, v in occ_sum.items()} if n_samples else {},
            "peak_w": round(peak, 1), "average_w": round(avg, 1),
        }
