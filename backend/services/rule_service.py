"""Thread-safe storage of the automation rules (the "rule base")."""
from __future__ import annotations

import threading
from dataclasses import dataclass
from typing import Any

from backend.core.errors import DuplicateRuleError, RuleError, UnknownRuleError
from backend.dsl.ast_nodes import RuleNode
from backend.dsl.parser_service import DslParserService
from backend.services.event_service import EventService
from backend.services.message_bus import MessageBus

DEFAULT_RULES: tuple[tuple[str, bool, str], ...] = (
    ("LoadShedding", False, """RULE LoadShedding {
  WHEN load > 75 AND temperature <= 28
  THEN ac OFF;
}"""),
    ("EmptyRoom", True, """RULE EmptyRoom {
  WHEN occupancy == false
  THEN lights OFF;
}"""),
    ("EmptyRoomClimateOff", True, """RULE EmptyRoomClimateOff {
  WHEN occupancy == false
  THEN fan OFF, ac OFF;
}"""),
    ("OccupiedRoomLights", True, """RULE OccupiedRoomLights {
  WHEN occupancy == true
  THEN lights ON;
}"""),
    ("WarmRoomFan", True, """RULE WarmRoomFan {
  WHEN occupancy == true AND temperature > 25
  THEN fan ON;
}"""),
    ("HotOccupiedRoom", True, """RULE HotOccupiedRoom {
  WHEN occupancy == true AND temperature > 28
  THEN ac ON;
}"""),
    ("ComfortableRoom", True, """RULE ComfortableRoom {
  WHEN temperature <= 24
  THEN ac OFF;
}"""),
    ("CoolRoomFanOff", True, """RULE CoolRoomFanOff {
  WHEN temperature <= 25
  THEN fan OFF;
}"""),
)


@dataclass(frozen=True)
class StoredRule:
    """An immutable stored rule: its DSL text, enabled flag and parsed AST."""

    id: str
    name: str
    source: str
    enabled: bool
    ast: RuleNode

    def to_dict(self) -> dict[str, Any]:
        return {"id": self.id, "name": self.name, "source": self.source, "enabled": self.enabled,
                "readable": self.ast.readable(), "ast": self.ast.to_tree()}


class RuleService:
    """Owns the ordered list of rules; agents read :meth:`active_rules` every cycle.

    Every mutation replaces the immutable tuple under a lock, so agents always see a complete,
    consistent rule set (never a half-edited one) -- rules can be edited while the system runs.
    """

    def __init__(self, parser: DslParserService, events: EventService, bus: MessageBus | None = None) -> None:
        self._parser = parser
        self._events = events
        self._bus = bus
        self._lock = threading.Lock()
        self._rules: tuple[StoredRule, ...] = ()
        self._counter = 0
        self._version = 0

    # ------------------------------------------------------------ queries
    def list_rules(self) -> tuple[StoredRule, ...]:
        """All rules in priority order (new tuple)."""
        with self._lock:
            return self._rules

    def active_rules(self) -> tuple[RuleNode, ...]:
        """ASTs of the enabled rules in priority order."""
        with self._lock:
            return tuple(r.ast for r in self._rules if r.enabled)

    @property
    def version(self) -> int:
        with self._lock:
            return self._version

    # ----------------------------------------------------------- mutations
    def _parse(self, source: str):
        result = self._parser.parse(source)
        if not result.ok:
            raise RuleError("rule has syntax errors", result.issues)
        return result.program

    def _publish(self, what: str, announce: bool = True) -> None:
        self._version += 1
        if self._bus is not None:
            self._bus.publish("rules", {"version": self._version, "rules": [r.to_dict() for r in self._rules]})
        if announce:
            self._events.publish("rules", what, severity="info", status="info")

    def add_from_source(self, source: str, enabled: bool = True, announce: bool = True) -> tuple[StoredRule, ...]:
        """Parse ``source`` (one or more RULE blocks) and append each rule.

        Raises: ValueError (bad text), RuleError (syntax/semantic issues), DuplicateRuleError (name exists).
        Post: on success all rules are stored; on failure nothing is stored.
        """
        program = self._parse(source)
        if not program.rules:
            raise RuleError("no RULE block found")
        with self._lock:
            names = {r.name for r in self._rules}
            for node in program.rules:
                if node.name in names:
                    raise DuplicateRuleError(f"a rule named '{node.name}' already exists")
            added = []
            for node in program.rules:
                self._counter += 1
                chunk = self._source_of(source, node, program)
                added.append(StoredRule(f"r{self._counter}", node.name, chunk, enabled, node))
            self._rules = self._rules + tuple(added)
            self._publish("Rule(s) added: " + ", ".join(r.name for r in added), announce)
            return tuple(added)

    @staticmethod
    def _source_of(source: str, node: RuleNode, program) -> str:
        """Text of one rule block inside a multi-rule source (falls back to the whole text for single rules)."""
        if len(program.rules) == 1:
            return source.strip()
        lines = source.splitlines()
        starts = [r.line for r in program.rules]
        idx = starts.index(node.line)
        end = starts[idx + 1] - 1 if idx + 1 < len(starts) else len(lines)
        return "\n".join(lines[node.line - 1:end]).strip()

    def update(self, rule_id: str, source: str) -> StoredRule:
        """Replace the source of an existing rule (must contain exactly one RULE block)."""
        program = self._parse(source)
        if len(program.rules) != 1:
            raise RuleError("exactly one RULE block is required when editing a rule")
        node = program.rules[0]
        with self._lock:
            idx = self._index(rule_id)
            for r in self._rules:
                if r.id != rule_id and r.name == node.name:
                    raise DuplicateRuleError(f"a rule named '{node.name}' already exists")
            old = self._rules[idx]
            new = StoredRule(old.id, node.name, source.strip(), old.enabled, node)
            self._rules = self._rules[:idx] + (new,) + self._rules[idx + 1:]
            self._publish(f"Rule '{new.name}' updated")
            return new

    def delete(self, rule_id: str) -> None:
        with self._lock:
            idx = self._index(rule_id)
            name = self._rules[idx].name
            self._rules = self._rules[:idx] + self._rules[idx + 1:]
            self._publish(f"Rule '{name}' deleted")

    def set_enabled(self, rule_id: str, enabled: bool) -> StoredRule:
        with self._lock:
            idx = self._index(rule_id)
            old = self._rules[idx]
            new = StoredRule(old.id, old.name, old.source, bool(enabled), old.ast)
            self._rules = self._rules[:idx] + (new,) + self._rules[idx + 1:]
            self._publish(f"Rule '{new.name}' {'enabled' if enabled else 'disabled'}")
            return new

    def reorder(self, ids: list[str]) -> None:
        """Set the priority order. ``ids`` must be a permutation of the existing ids."""
        with self._lock:
            by_id = {r.id: r for r in self._rules}
            if sorted(ids) != sorted(by_id):
                raise RuleError("reorder must list every rule id exactly once")
            self._rules = tuple(by_id[i] for i in ids)
            self._publish("Rule priority order changed")

    def restore_defaults(self) -> None:
        """Replace the rule base by the built-in example rules."""
        with self._lock:
            self._rules = ()
        for _, enabled, source in DEFAULT_RULES:
            self.add_from_source(source, enabled, announce=False)
        self._events.publish("rules", "Default example rules restored", status="info")

    def _index(self, rule_id: str) -> int:
        for i, r in enumerate(self._rules):
            if r.id == rule_id:
                return i
        raise UnknownRuleError(rule_id)
