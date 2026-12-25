# Bug record

Real bugs found while building the project (nothing here is invented).

## BUG-1 — every agent cycle crashed: `unknown device 'DeviceType.LIGHTS'`
* **How it was found:** first live smoke test of `SystemState` (agents + simulator running). Two of three agents
  went to status `error`; the event log filled with "Agent … failed".
* **Reproduction:** `parse_device(DeviceType.LIGHTS)` raised `ValueError`.
* **Localisation:** `DeviceType` subclasses `str`, so `isinstance(x, str)` was true for enum members, and
  `str(DeviceType.LIGHTS)` is `"DeviceType.LIGHTS"` on Python 3.11+ (not `"lights"`). The traceback pointed at
  `PowerController.hold_remaining -> parse_device`.
* **Fix:** `parse_device` returns enum members unchanged; callers no longer branch on `isinstance(.., str)`.
  Regression test: `test_adts.py::test_parse_device_accepts_text_and_enum_member`.
* **Why the agent survived:** the per-cycle `try/except` in `RoomAgent._run` kept the thread alive and reported the error.

## BUG-2 — over-limit rejection was reported as a "non-essential device" refusal
* **How it was found:** unit test `test_reject_when_exceeding_limit_is_atomic` (critical threshold set to 100 %).
* **Reproduction:** limit 1500 W, AC already on, second AC requested -> reason said "non-essential device refused
  close to the limit" instead of "needs 1000 W but only 500 W available".
* **Localisation:** `PowerController.request_device` evaluated the *soft* cutoff (`limit * critical%`) before the
  *hard* budget check; when the cutoff equals the limit both conditions are the same, and the soft one won, so
  the wrong rule/message was logged (and the event details recorded the wrong reason).
* **Fix:** the soft-cutoff branch only applies when `cutoff < limit`; otherwise the hard budget check
  (`SharedPowerState.try_allocate`) decides and explains. The invariant itself was never at risk.

## BUG-3 (latent race, identified while diagnosing a hung test) — WebSocket messages could be dropped around connect
* **How it was found:** an API test that connects a WebSocket and waits for pushes hung intermittently. The hang
  itself was mostly a *test* bug (it waited for one more message than the backend sends). While diagnosing it with
  `pytest -o faulthandler_timeout` the code review showed a real gap; **the dropped-message race was not reproduced
  as a failing test**, so treat it as a fixed design defect rather than an observed failure.
* **Localisation:** `ConnectionHub.serve` sent the `hello` state first and added the client to the broadcast set
  afterwards, so anything published in between would be lost (stale UI until the next tick).
* **Fix:** register the client first and take the snapshot while holding the client's send-lock; the broadcast pump
  takes the same lock, so queued messages are delivered strictly after the hello.

## Note on "bugs found with runtime assertions"
None of the bugs above was *first* caught by a runtime assertion (BUG-1 by a live smoke test, BUG-2 by a unit test,
BUG-3 by a hanging test). The assertions (`checkRep`, controller consistency checks) are exercised by tests that
deliberately corrupt state (`test_*checkrep*`, `test_controller_invariant_check_detects_inconsistent_state`), but
those are demonstrations, not bug history. Add real entries here if assertions catch something during your own use.
