"""Executes the AST against live telemetry (recursive condition evaluation)."""
from __future__ import annotations

import math
import operator
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from backend.core.devices import DeviceType
from backend.dsl.ast_nodes import (AndNode, BoolComparison, Condition, NotNode, NumComparison,
                                   OrNode, RuleNode)

_OPS = {"==": operator.eq, "!=": operator.ne, "<": operator.lt, "<=": operator.le,
        ">": operator.gt, ">=": operator.ge}


@dataclass(frozen=True)
class EvalContext:
    """Sensor values a rule is evaluated against (immutable).

    Attributes: occupancy; temperature (deg C); target (thermostat, deg C);
    load (building utilisation, 0..100 %); power (this room's draw in W).
    """

    occupancy: bool
    temperature: float
    target: float
    load: float
    power: float

    def __post_init__(self) -> None:
        for name in ("temperature", "target", "load", "power"):
            if not math.isfinite(getattr(self, name)):
                raise ValueError(f"{name} must be finite")

    def value_of(self, variable: str) -> float | bool:
        if variable == "occupancy":
            return self.occupancy
        return getattr(self, variable)


@dataclass(frozen=True)
class EvaluationResult:
    """What the rule set wants: ``desired`` is a tuple of ``(device, on, rule_name)``."""

    desired: tuple[tuple[DeviceType, bool, str], ...]
    matched: tuple[str, ...]
    evaluated: int
    conflicts: tuple[str, ...] = ()

    def desired_map(self) -> dict[DeviceType, bool]:
        return {d: on for d, on, _ in self.desired}

    def rule_for(self, device: DeviceType) -> str | None:
        for d, _, rule in self.desired:
            if d == device:
                return rule
        return None


class RuleEngine:
    """Evaluates rule ASTs.  Stateless and therefore thread-safe."""

    def evaluate_condition(self, node: Condition, ctx: EvalContext) -> bool:
        """Recursively evaluate a condition tree.

        Base cases:      ``BoolComparison`` / ``NumComparison`` -- compare one sensor value; no recursion.
        Recursive cases: ``NotNode`` (1 child), ``AndNode`` / ``OrNode`` (>= 2 children, short-circuit).
        Termination:     every recursive call receives a *strict sub-tree* of a finite, immutable tree, so the
                         depth strictly decreases and reaches a leaf after at most ``node.depth()`` calls.
        Raises: TypeError for an unknown node type.
        """
        if isinstance(node, BoolComparison):
            return _OPS[node.operator](ctx.occupancy, node.value)
        if isinstance(node, NumComparison):
            return _OPS[node.operator](ctx.value_of(node.variable), node.value)
        if isinstance(node, NotNode):
            return not self.evaluate_condition(node.operand, ctx)
        if isinstance(node, AndNode):
            return all(self.evaluate_condition(child, ctx) for child in node.operands)
        if isinstance(node, OrNode):
            return any(self.evaluate_condition(child, ctx) for child in node.operands)
        raise TypeError(f"unknown condition node: {type(node).__name__}")

    def trace_condition(self, node: Condition, ctx: EvalContext) -> dict[str, Any]:
        """Like :meth:`evaluate_condition` but evaluates *every* node (no short-circuit) and returns the
        tree annotated with each node's boolean ``result``.  Same base/recursive cases and termination argument."""
        tree = node.to_tree()
        if isinstance(node, (BoolComparison, NumComparison)):
            tree["result"] = self.evaluate_condition(node, ctx)
            tree["actual"] = ctx.value_of(node.variable)
            return tree
        if isinstance(node, NotNode):
            child = self.trace_condition(node.operand, ctx)
            tree["children"] = [child]
            tree["result"] = not child["result"]
            return tree
        if isinstance(node, (AndNode, OrNode)):
            children = [self.trace_condition(c, ctx) for c in node.operands]
            tree["children"] = children
            results = [c["result"] for c in children]
            tree["result"] = all(results) if isinstance(node, AndNode) else any(results)
            return tree
        raise TypeError(f"unknown condition node: {type(node).__name__}")

    def evaluate(self, rules: Sequence[RuleNode], ctx: EvalContext) -> EvaluationResult:
        """Run ordered rules against ``ctx``.  Earlier rules have higher priority: the first matching rule
        that mentions a device decides it; later contradictory actions are reported as conflicts.

        Pre: ``rules`` is already validated/parsed.
        Post: each device appears at most once in ``desired``.
        """
        decided: dict[DeviceType, tuple[bool, str]] = {}
        matched: list[str] = []
        conflicts: list[str] = []
        for rule in rules:
            if not self.evaluate_condition(rule.condition, ctx):
                continue
            matched.append(rule.name)
            for action in rule.actions:
                if action.device not in decided:
                    decided[action.device] = (action.on, rule.name)
                elif decided[action.device][0] != action.on:
                    conflicts.append(f"{rule.name} wanted {action.describe()} but "
                                     f"{decided[action.device][1]} (higher priority) decided otherwise")
        desired = tuple((d, on, name) for d, (on, name) in decided.items())
        return EvaluationResult(desired, tuple(matched), len(rules), tuple(conflicts))
