"""Parsing service: DSL text -> ANTLR parse tree -> custom AST (or a list of issues)."""
from __future__ import annotations

from dataclasses import dataclass

from antlr4 import CommonTokenStream, InputStream

from backend.dsl.ast_builder import AstBuilder
from backend.dsl.ast_nodes import Program
from backend.dsl.error_listener import CollectingErrorListener, ParseIssue
from backend.dsl.generated.SmartBuildingLexer import SmartBuildingLexer
from backend.dsl.generated.SmartBuildingParser import SmartBuildingParser
from backend.utils.validation import require_dsl_source


@dataclass(frozen=True)
class ParseResult:
    """Outcome of parsing: ``ok`` iff there are no issues; then ``program`` is set."""

    ok: bool
    issues: tuple[ParseIssue, ...]
    program: Program | None


class DslParserService:
    """Stateless facade over the generated ANTLR lexer/parser (safe to share between threads)."""

    def parse(self, source: str) -> ParseResult:
        """Parse ``source`` as a DSL program.

        Raises: ValueError if ``source`` is not a non-empty string of reasonable size.
        Pre: none.
        Post: ``ok`` => ``program`` is a valid AST and ``issues == ()``;
              otherwise ``program is None`` and ``issues`` is non-empty.  Never raises on bad DSL text.
        """
        require_dsl_source(source)
        lexer_errors = CollectingErrorListener("lexer")
        parser_errors = CollectingErrorListener("parser")
        try:
            lexer = SmartBuildingLexer(InputStream(source))
            lexer.removeErrorListeners()
            lexer.addErrorListener(lexer_errors)
            parser = SmartBuildingParser(CommonTokenStream(lexer))
            parser.removeErrorListeners()
            parser.addErrorListener(parser_errors)
            tree = parser.program()
            issues = lexer_errors.issues + parser_errors.issues
            if issues:
                return ParseResult(False, tuple(sorted(issues, key=lambda i: (i.line, i.column))), None)
            builder = AstBuilder()
            program = builder.visit(tree)
            if builder.issues:
                return ParseResult(False, tuple(builder.issues), None)
            return ParseResult(True, (), program)
        except RecursionError:
            issue = ParseIssue(1, 0, "expression is nested too deeply to parse", "parser")
            return ParseResult(False, (issue,), None)
