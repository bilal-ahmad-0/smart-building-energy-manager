# Smart Building Energy Manager

Full-stack simulation of a smart building: one autonomous **agent per room** observes simulated sensors, evaluates
editable **DSL rules** (ANTLR 4) and *requests* devices from a **central power controller** that enforces one shared
power budget — `0 ≤ total_power ≤ limit` at every instant, even with concurrent agents.

* Backend: Python 3.11+, FastAPI, Pydantic, `threading` / `concurrent.futures`, ANTLR 4 (Python target), pytest
* Frontend: React + TypeScript + Vite + Tailwind + Recharts + Lucide + Monaco editor
* Transport: REST for commands/config, WebSocket (`/ws`) for live telemetry, agent status and events
* Storage: in memory only (restarting the server restarts the building; the rules reset to the defaults)

## Windows PowerShell quick start

Prerequisites: Python 3.11+ and Node.js 18+ (no Java needed — the generated parser is committed).

```powershell
# 1. one-time setup (creates .venv, installs backend + frontend dependencies)
.\scripts\setup.ps1

# 2. terminal 1 – backend  (http://127.0.0.1:8000, API docs at /docs)
.\scripts\run-backend.ps1

# 3. terminal 2 – frontend (http://localhost:5173)
.\scripts\run-frontend.ps1

# 4. tests
.\scripts\run-tests.ps1
```

Manual equivalents:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
cd frontend; npm install; cd ..
python -m uvicorn backend.main:app --port 8000      # terminal 1
cd frontend; npm run dev                            # terminal 2
python -m pytest                                    # backend tests (run from the project root)
```
If PowerShell blocks scripts: `Set-ExecutionPolicy -Scope Process Bypass`.
The simulation starts automatically (`SBEM_AUTOSTART=0` starts it stopped; see `.env.example`).

## What to demonstrate (viva walk-through)

1. **Overview** – watch the live chart; shortly after start the Laboratory heats up, its agent requests the AC and the
   controller approves; the event appears in the activity feed.
2. **Agent Control** → *Run contention scenario*: all three agents request every device at the same instant
   (barrier + `ThreadPoolExecutor`); the controller approves what fits and rejects the rest; the toast confirms the limit held.
3. **Building Monitor** – toggle devices manually (goes through the same controller; turning ON can be rejected),
   use *Heat spike* to force an agent reaction.
4. **Automation Studio** – edit a rule; the parser output shows grammar acceptance, ANTLR errors (with squiggles),
   the real AST built by the visitor, a readable form and a *dry run* with an evaluation trace.
5. **Settings** – lower the power limit below the current load and see devices shed while the invariant holds.

## Where each course concept lives

| Requirement | Code |
|---|---|
| Immutability / DTOs | `backend/models/*.py` (frozen dataclasses: `TelemetryRecord`, `EventLog`, `RoomSnapshot`, `AgentDecision`, …), AST nodes in `dsl/ast_nodes.py` |
| Defensive copying / rep exposure | tuple normalisation in `__post_init__`; `*_dict()` accessors return copies; `BuildingGrid` never returns `RoomState`; tests in `test_models_immutability.py`, `test_adts.py` |
| Pre/postconditions, assertions | docstrings (`Pre:` / `Post:` / `Raises:`) on public methods; runtime `assert`s; `check_invariants()` |
| ADTs with AF / RI / `checkRep()` | `core/room.py` (`RoomState`), `core/building.py` (`BuildingGrid`), `core/power_controller.py` (`SharedPowerState`) |
| Recursion | `RuleEngine.evaluate_condition` / `trace_condition` (`dsl/rule_engine.py`), `depth()` / `size()` / `to_tree()` on the AST |
| ANTLR + DSL | `dsl/SmartBuilding.g4`, `dsl/generated/`, `error_listener.py`, `parser_service.py` |
| AST construction / traversal | `dsl/ast_builder.py` (ANTLR *visitor*) → `ast_nodes.py` → `rule_engine.py` |
| Concurrency | one thread per agent (`agents/room_agent.py`), simulator thread, `PowerController` re-entrant lock making check-and-update atomic; lock hierarchy documented in `power_controller.py`; `tests/test_concurrency.py` |
| Testing | `backend/tests` (pytest, 150+ tests, equivalence classes + boundary values), `frontend/src/test` (vitest) |
| Bug fixing | `BUGS.md` |

## DSL

```
RULE HotOccupiedRoom {
  WHEN occupancy == true AND temperature > 28
  THEN ac ON, fan ON;
}
```
Sensors: `occupancy` (`== / !=` `true|false`), `temperature`, `target`, `load` (building %), `power` (room W) with
`== != < <= > >=`. Combine with `NOT`, `AND`, `OR`, parentheses (precedence NOT > AND > OR). Devices: `lights fan ac`.
Rule **order is priority**: the first matching rule that mentions a device decides it. OFF requests are sent before ON requests.

## Design notes / honest limitations

* One tick = one simulated minute; the tick interval is `1 / speed` seconds. Energy (Wh) uses that convention.
* Manual commands are protected from the room agent for `manual_hold_seconds` (default 30 s); otherwise the agent
  would revert them on the next tick.
* Fans and ACs are *non-essential*: they are refused once the load would exceed the critical threshold (default 95 %).
* Rooms are fixed to the configured set (names cannot be changed at runtime); no database is used.
* The agents are autonomous rule-driven agents, not LLM agents (the brief asks you to confirm this with your instructor).
