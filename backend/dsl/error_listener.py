"""Collects ANTLR lexer/parser errors instead of printing them to stderr."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from antlr4.error.ErrorListener import ErrorListener


@dataclass(frozen=True)
class ParseIssue:
    """One problem found while parsing or analysing DSL text."""

    line: int
    column: int
    message: str
    stage: str  # "lexer" | "parser" | "semantic"
    length: int = 1
    severity: str = "error"

    def to_dict(self) -> dict[str, Any]:
        return {"line": self.line, "column": self.column, "message": self.message,
                "stage": self.stage, "length": self.length, "severity": self.severity}


class CollectingErrorListener(ErrorListener):
    """ANTLR error listener that stores :class:`ParseIssue` objects."""

    def __init__(self, stage: str) -> None:
        super().__init__()
        self.stage = stage
        self.issues: list[ParseIssue] = []

    def syntaxError(self, recognizer, offendingSymbol, line, column, msg, e):  # noqa: N802 (ANTLR API)
        length = 1
        if offendingSymbol is not None and getattr(offendingSymbol, "text", None):
            if offendingSymbol.text != "<EOF>":
                length = len(offendingSymbol.text)
        self.issues.append(ParseIssue(line, column, msg, self.stage, length))
