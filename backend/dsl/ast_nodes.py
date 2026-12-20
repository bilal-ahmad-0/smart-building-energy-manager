"""Custom, immutable AST for the SmartBuilding DSL.

Grammar-level view::

    Program  := RuleNode*
    RuleNode := name, Condition, ActionNode+
    Condition:= OrNode | AndNode | NotNode | BoolComparison | NumComparison

``AndNode`` / ``OrNode`` are n-ary (``a AND b AND c`` is one node with three operands).
All nodes are frozen dataclasses, so a parsed program can be shared between threads safely.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Union

from backend.core.devices import DeviceType

NUMERIC_VARIABLES = ("temperature", "target", "load", "power")
NUMERIC_OPERATORS = ("==", "!=", "<", "<=", ">", ">=")
BOOL_OPERATORS = ("==", "!=")


def _fmt(number: float) -> str:
    return str(int(number)) if float(number).is_integer() else str(number)


@dataclass(frozen=True)
class BoolComparison:
    """``occupancy == true`` -- leaf node (base case of the recursion)."""

    variable: str
    operator: str
    value: bool

    def __post_init__(self) -> None:
        if self.variable != "occupancy":
            raise ValueError("only 'occupancy' is a boolean variable")
        if self.operator not in BOOL_OPERATORS:
            raise ValueError("boolean comparisons support only == and !=")

    def describe(self) -> str:
        return f"{self.variable} {self.operator} {str(self.value).lower()}"

    def depth(self) -> int:
        return 1

    def size(self) -> int:
        return 1

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Comparison", "label": self.describe(),
                "props": {"variable": self.variable, "operator": self.operator, "value": self.value}, "children": []}


@dataclass(frozen=True)
class NumComparison:
    """``temperature > 28`` -- leaf node (base case of the recursion)."""

    variable: str
    operator: str
    value: float

    def __post_init__(self) -> None:
        if self.variable not in NUMERIC_VARIABLES:
            raise ValueError(f"unknown numeric variable '{self.variable}'")
        if self.operator not in NUMERIC_OPERATORS:
            raise ValueError(f"unknown operator '{self.operator}'")

    def describe(self) -> str:
        return f"{self.variable} {self.operator} {_fmt(self.value)}"

    def depth(self) -> int:
        return 1

    def size(self) -> int:
        return 1

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Comparison", "label": self.describe(),
                "props": {"variable": self.variable, "operator": self.operator, "value": self.value}, "children": []}


@dataclass(frozen=True)
class NotNode:
    """``NOT c`` -- recursive case with one child."""

    operand: "Condition"

    def describe(self) -> str:
        return f"NOT ({self.operand.describe()})"

    def depth(self) -> int:
        return 1 + self.operand.depth()

    def size(self) -> int:
        return 1 + self.operand.size()

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Not", "label": "NOT", "children": [self.operand.to_tree()]}


@dataclass(frozen=True)
class AndNode:
    """``a AND b [AND c ...]`` -- recursive case with >= 2 children."""

    operands: tuple["Condition", ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "operands", tuple(self.operands))
        if len(self.operands) < 2:
            raise ValueError("AND needs at least two operands")

    def describe(self) -> str:
        return "(" + " AND ".join(o.describe() for o in self.operands) + ")"

    def depth(self) -> int:
        return 1 + max(o.depth() for o in self.operands)

    def size(self) -> int:
        return 1 + sum(o.size() for o in self.operands)

    def to_tree(self) -> dict[str, Any]:
        return {"type": "And", "label": "AND", "children": [o.to_tree() for o in self.operands]}


@dataclass(frozen=True)
class OrNode:
    """``a OR b [OR c ...]`` -- recursive case with >= 2 children."""

    operands: tuple["Condition", ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "operands", tuple(self.operands))
        if len(self.operands) < 2:
            raise ValueError("OR needs at least two operands")

    def describe(self) -> str:
        return "(" + " OR ".join(o.describe() for o in self.operands) + ")"

    def depth(self) -> int:
        return 1 + max(o.depth() for o in self.operands)

    def size(self) -> int:
        return 1 + sum(o.size() for o in self.operands)

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Or", "label": "OR", "children": [o.to_tree() for o in self.operands]}


Condition = Union[BoolComparison, NumComparison, NotNode, AndNode, OrNode]


@dataclass(frozen=True)
class ActionNode:
    """``ac ON`` -- an instruction to switch one device."""

    device: DeviceType
    on: bool

    def describe(self) -> str:
        return f"{self.device.value} {'ON' if self.on else 'OFF'}"

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Action", "label": self.describe(),
                "props": {"device": self.device.value, "state": "ON" if self.on else "OFF"}, "children": []}


@dataclass(frozen=True)
class RuleNode:
    """One automation rule: ``RULE name { WHEN condition THEN actions; }``."""

    name: str
    condition: Condition
    actions: tuple[ActionNode, ...]
    line: int = 0

    def __post_init__(self) -> None:
        object.__setattr__(self, "actions", tuple(self.actions))
        if not self.name:
            raise ValueError("rule name must not be empty")
        if not self.actions:
            raise ValueError("a rule needs at least one action")

    def readable(self) -> dict[str, Any]:
        """Human-readable form: ``{name, when, then[], sentence}``."""
        when = self.condition.describe()
        if when.startswith("(") and when.endswith(")") and isinstance(self.condition, (AndNode, OrNode)):
            when = when[1:-1]
        then = [a.describe() for a in self.actions]
        return {"name": self.name, "when": when, "then": then,
                "sentence": f"When {when}, switch: {', '.join(then)}."}

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Rule", "label": f"RULE {self.name}", "props": {"name": self.name, "line": self.line},
                "children": [
                    {"type": "When", "label": "WHEN", "children": [self.condition.to_tree()]},
                    {"type": "Then", "label": "THEN", "children": [a.to_tree() for a in self.actions]},
                ]}


@dataclass(frozen=True)
class Program:
    """A parsed DSL file: an ordered tuple of rules (order = priority)."""

    rules: tuple[RuleNode, ...] = ()

    def __post_init__(self) -> None:
        object.__setattr__(self, "rules", tuple(self.rules))

    def to_tree(self) -> dict[str, Any]:
        return {"type": "Program", "label": "Program", "children": [r.to_tree() for r in self.rules]}
