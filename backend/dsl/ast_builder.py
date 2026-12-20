"""Builds the custom AST from the ANTLR parse tree using the generated *visitor*."""
from __future__ import annotations

from backend.core.devices import DeviceType
from backend.dsl.ast_nodes import (ActionNode, AndNode, BoolComparison, NotNode, NumComparison,
                                   OrNode, Program, RuleNode)
from backend.dsl.error_listener import ParseIssue
from backend.dsl.generated.SmartBuildingParser import SmartBuildingParser
from backend.dsl.generated.SmartBuildingVisitor import SmartBuildingVisitor


class AstBuilder(SmartBuildingVisitor):
    """Visitor turning a ``program`` parse tree into a :class:`Program`.

    Besides building nodes it performs *semantic* checks that the grammar cannot express
    (duplicate rule names; the same device switched twice inside one rule) and records them
    in ``issues``.
    """

    def __init__(self) -> None:
        self.issues: list[ParseIssue] = []

    def visitProgram(self, ctx: SmartBuildingParser.ProgramContext) -> Program:  # noqa: N802
        rules = [self.visit(r) for r in ctx.ruleDecl()]
        seen: dict[str, int] = {}
        for rule in rules:
            if rule.name in seen:
                self.issues.append(ParseIssue(rule.line, 0, f"duplicate rule name '{rule.name}' "
                                              f"(first defined on line {seen[rule.name]})", "semantic", len(rule.name)))
            seen.setdefault(rule.name, rule.line)
        return Program(tuple(rules))

    def visitRuleDecl(self, ctx: SmartBuildingParser.RuleDeclContext) -> RuleNode:  # noqa: N802
        name = ctx.ruleName.text
        line = ctx.start.line
        condition = self.visit(ctx.condition())
        actions = self.visit(ctx.actionList())
        devices = [a.device for a in actions]
        for device in set(devices):
            if devices.count(device) > 1:
                self.issues.append(ParseIssue(line, 0, f"rule '{name}' switches '{device.value}' more than once",
                                              "semantic", len(name)))
        return RuleNode(name, condition, actions, line)

    def visitActionList(self, ctx: SmartBuildingParser.ActionListContext):  # noqa: N802
        return tuple(self.visit(a) for a in ctx.action())

    def visitAction(self, ctx: SmartBuildingParser.ActionContext) -> ActionNode:  # noqa: N802
        device = DeviceType(ctx.deviceName().getText())
        return ActionNode(device, ctx.state.type == SmartBuildingParser.ON)

    # --- conditions (labelled alternatives) ---
    def visitNotCond(self, ctx):  # noqa: N802
        return NotNode(self.visit(ctx.condition()))

    def visitAndCond(self, ctx):  # noqa: N802
        left, right = self.visit(ctx.condition(0)), self.visit(ctx.condition(1))
        # `a AND b AND c` parses left-associatively; flatten the left chain into one n-ary node.
        operands = (*left.operands, right) if isinstance(left, AndNode) else (left, right)
        return AndNode(operands)

    def visitOrCond(self, ctx):  # noqa: N802
        left, right = self.visit(ctx.condition(0)), self.visit(ctx.condition(1))
        operands = (*left.operands, right) if isinstance(left, OrNode) else (left, right)
        return OrNode(operands)

    def visitParenCond(self, ctx):  # noqa: N802
        return self.visit(ctx.condition())

    def visitCompareCond(self, ctx):  # noqa: N802
        return self.visit(ctx.comparison())

    def visitBoolCompare(self, ctx):  # noqa: N802
        return BoolComparison("occupancy", ctx.op.text, ctx.value.type == SmartBuildingParser.TRUE)

    def visitNumCompare(self, ctx):  # noqa: N802
        return NumComparison(ctx.var.getText(), ctx.op.getText(), float(ctx.value.text))
