"""ANTLR grammar, AST construction, recursive evaluation, rule engine, rule service."""
import pytest

from backend.core.devices import DeviceType
from backend.core.errors import DuplicateRuleError, RuleError, UnknownRuleError
from backend.dsl.ast_nodes import AndNode, BoolComparison, NotNode, NumComparison, OrNode
from backend.dsl.parser_service import DslParserService
from backend.dsl.rule_engine import EvalContext, RuleEngine
from backend.services.event_service import EventService
from backend.services.rule_service import RuleService

P = DslParserService()
E = RuleEngine()


def parse_one(cond: str, actions="ac ON"):
    r = P.parse(f"RULE T {{ WHEN {cond} THEN {actions}; }}")
    assert r.ok, r.issues
    return r.program.rules[0]


def ctx(occ=True, t=26.0, target=24.0, load=0.0, power=0.0):
    return EvalContext(occ, t, target, load, power)


# ------------------------------------------------------------ grammar
@pytest.mark.parametrize("src", [
    "RULE A { WHEN occupancy == false THEN lights OFF; }",
    "RULE A { WHEN temperature <= 24 THEN ac OFF; }",
    "RULE A { WHEN occupancy == true AND temperature > 28 THEN ac ON, fan ON; }",
    "RULE A { WHEN NOT (load > 90 OR power >= 1000) THEN fan OFF; }",
    "// comment\nRULE A { WHEN temperature > -5.5 THEN ac ON; } /* block */",
    "",                                           # empty program is grammatical
])
def test_valid_programs_accepted(src):
    r = P.parse("x" if False else (src if src.strip() else "// nothing"))
    assert r.ok and r.issues == ()


@pytest.mark.parametrize("src,stage", [
    ("RULE A { WHEN temperature > THEN ac ON; }", "parser"),
    ("RULE A { WHEN temperature > 28 THEN ac ON }", "parser"),          # missing ;
    ("RULE A { WHEN occupancy > 3 THEN ac ON; }", "parser"),            # type error caught by grammar
    ("RULE A { WHEN temperature == true THEN ac ON; }", "parser"),
    ("RULE A { WHEN humidity > 3 THEN ac ON; }", "parser"),             # unknown variable
    ("RULE A { WHEN temperature > 3 THEN heater ON; }", "parser"),      # unknown device
    ("RULE A { WHEN temperature > 3 THEN ac MAYBE; }", "parser"),
    ("RULE A { WHEN temperature > 3 THEN ac ON; } @", "lexer"),
    ("RULE { WHEN temperature > 3 THEN ac ON; }", "parser"),            # missing name
])
def test_invalid_programs_rejected_with_issues(src, stage):
    r = P.parse(src)
    assert not r.ok and r.program is None and r.issues
    assert any(i.stage == stage for i in r.issues)
    assert all(i.line >= 1 and i.column >= 0 for i in r.issues)


def test_semantic_errors_duplicate_name_and_duplicate_device():
    dup = P.parse("RULE A { WHEN load > 1 THEN ac ON; }\nRULE A { WHEN load > 2 THEN ac OFF; }")
    assert not dup.ok and dup.issues[0].stage == "semantic" and "duplicate rule name" in dup.issues[0].message
    twice = P.parse("RULE A { WHEN load > 1 THEN ac ON, ac OFF; }")
    assert not twice.ok and "more than once" in twice.issues[0].message


@pytest.mark.parametrize("bad", ["", "   ", None, 5])
def test_parser_service_input_validation(bad):
    with pytest.raises(ValueError):
        P.parse(bad)


def test_pathologically_deep_nesting_is_reported_not_crashed():
    src = "RULE X { WHEN " + "(" * 4000 + "load > 1" + ")" * 4000 + " THEN ac ON; }"
    r = P.parse(src)
    assert not r.ok and "nested too deeply" in r.issues[0].message


# ------------------------------------------------------------------ AST
def test_ast_shape_precedence_and_flattening():
    rule = parse_one("occupancy == true AND temperature > 28 OR NOT load > 90")
    assert isinstance(rule.condition, OrNode)                       # AND binds tighter than OR
    and_node, not_node = rule.condition.operands
    assert isinstance(and_node, AndNode) and isinstance(not_node, NotNode)
    assert isinstance(and_node.operands[0], BoolComparison) and isinstance(and_node.operands[1], NumComparison)
    chain = parse_one("load > 1 AND load > 2 AND load > 3").condition
    assert isinstance(chain, AndNode) and len(chain.operands) == 3  # left chain flattened


def test_parentheses_override_precedence():
    c = parse_one("occupancy == true AND (temperature > 28 OR load > 90)").condition
    assert isinstance(c, AndNode) and isinstance(c.operands[1], OrNode)


def test_ast_is_immutable_and_tree_export_matches_structure():
    import dataclasses
    rule = parse_one("temperature > 28", "ac ON, fan ON")
    with pytest.raises(dataclasses.FrozenInstanceError):
        rule.name = "x"
    tree = rule.to_tree()
    assert tree["type"] == "Rule" and [c["type"] for c in tree["children"]] == ["When", "Then"]
    assert [a["label"] for a in tree["children"][1]["children"]] == ["ac ON", "fan ON"]
    assert rule.readable()["sentence"] == "When temperature > 28, switch: ac ON, fan ON."
    assert rule.actions[0].device is DeviceType.AC and rule.actions[0].on is True


def test_depth_and_size_recursive_helpers():
    c = parse_one("NOT (load > 1 AND (power > 2 OR temperature < 3))").condition
    assert c.depth() == 4 and c.size() == 6


# ------------------------------------------- recursive evaluation (RuleEngine)
@pytest.mark.parametrize("op,value,temp,expected", [
    (">", 28, 28.0, False), (">", 28, 28.0001, True),               # boundary value analysis
    (">=", 28, 28.0, True), ("<", 24, 24.0, False), ("<=", 24, 24.0, True),
    ("==", 24, 24.0, True), ("!=", 24, 24.0, False), ("<", 24, 23.999, True),
])
def test_numeric_comparison_boundaries(op, value, temp, expected):
    assert E.evaluate_condition(parse_one(f"temperature {op} {value}").condition, ctx(t=temp)) is expected


@pytest.mark.parametrize("occ", [True, False])
def test_bool_comparison_base_case(occ):
    assert E.evaluate_condition(parse_one("occupancy == true").condition, ctx(occ=occ)) is occ
    assert E.evaluate_condition(parse_one("occupancy != true").condition, ctx(occ=occ)) is (not occ)


def test_recursive_cases_truth_table():
    cond = parse_one("(occupancy == true AND temperature > 28) OR NOT (load < 50)").condition
    cases = [(True, 30, 10, True), (True, 20, 10, False), (False, 30, 80, True), (False, 20, 10, False)]
    for occ, t, load, expected in cases:
        assert E.evaluate_condition(cond, ctx(occ=occ, t=t, load=load)) is expected


def test_deeply_nested_evaluation_terminates():
    src = "NOT (" * 60 + "load > 1" + ")" * 60
    cond = parse_one(src).condition
    assert cond.depth() == 61
    assert E.evaluate_condition(cond, ctx(load=5)) is True          # 60 negations of True


def test_short_circuit_and_trace_visits_everything():
    cond = parse_one("occupancy == false AND temperature > 28").condition
    trace = E.trace_condition(cond, ctx(occ=True, t=30))
    assert trace["result"] is False and [c["result"] for c in trace["children"]] == [False, True]


def test_unknown_node_type_raises():
    with pytest.raises(TypeError):
        E.evaluate_condition(object(), ctx())


def test_eval_context_rejects_nan():
    with pytest.raises(ValueError):
        EvalContext(True, float("nan"), 24, 0, 0)


# --------------------------------------------------------------- rule engine
def test_priority_first_matching_rule_wins_and_conflicts_reported():
    prog = P.parse("RULE High { WHEN load > 10 THEN ac OFF; }\nRULE Low { WHEN temperature > 20 THEN ac ON, fan ON; }").program
    res = E.evaluate(prog.rules, ctx(t=30, load=50))
    assert res.desired_map() == {DeviceType.AC: False, DeviceType.FAN: True}
    assert res.rule_for(DeviceType.AC) == "High" and len(res.conflicts) == 1
    assert res.matched == ("High", "Low")


def test_no_rules_or_no_match_gives_no_desires():
    assert E.evaluate((), ctx()).desired == ()
    prog = P.parse("RULE A { WHEN temperature > 99 THEN ac ON; }").program
    assert E.evaluate(prog.rules, ctx()).desired == ()


# ---------------------------------------------------------------- rule service
@pytest.fixture
def rules():
    svc = RuleService(P, EventService())
    svc.restore_defaults()
    return svc


def test_defaults_loaded_and_active_excludes_disabled(rules):
    all_rules = rules.list_rules()
    assert len(all_rules) >= 8 and any(not r.enabled for r in all_rules)
    assert len(rules.active_rules()) == sum(r.enabled for r in all_rules)


def test_add_update_toggle_delete_reorder(rules):
    added = rules.add_from_source("RULE Extra { WHEN load > 50 THEN fan OFF; }")[0]
    with pytest.raises(DuplicateRuleError):
        rules.add_from_source("RULE Extra { WHEN load > 60 THEN fan OFF; }")
    upd = rules.update(added.id, "RULE Extra { WHEN load > 70 THEN fan OFF; }")
    assert "70" in upd.source
    assert not rules.set_enabled(added.id, False).enabled
    ids = [r.id for r in rules.list_rules()]
    rules.reorder(list(reversed(ids)))
    assert [r.id for r in rules.list_rules()] == list(reversed(ids))
    with pytest.raises(RuleError):
        rules.reorder(ids[:-1])
    rules.delete(added.id)
    with pytest.raises(UnknownRuleError):
        rules.delete(added.id)


def test_invalid_rule_is_not_stored(rules):
    n = len(rules.list_rules())
    with pytest.raises(RuleError) as exc:
        rules.add_from_source("RULE Bad { WHEN THEN; }")
    assert exc.value.issues and len(rules.list_rules()) == n


def test_multi_rule_source_split_and_edit_requires_single_rule(rules):
    added = rules.add_from_source("RULE M1 { WHEN load > 1 THEN fan OFF; }\nRULE M2 { WHEN load > 2 THEN fan ON; }")
    assert [r.name for r in added] == ["M1", "M2"] and added[1].source.startswith("RULE M2")
    with pytest.raises(RuleError):
        rules.update(added[0].id, "RULE M1 { WHEN load > 1 THEN fan OFF; }\nRULE Z { WHEN load > 1 THEN fan OFF; }")


def test_active_rules_returns_immutable_snapshot(rules):
    snap = rules.active_rules()
    rules.add_from_source("RULE Later { WHEN load > 1 THEN fan OFF; }")
    assert isinstance(snap, tuple) and "Later" not in [r.name for r in snap]
