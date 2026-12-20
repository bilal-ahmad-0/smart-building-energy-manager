"""Domain-specific exceptions."""


class UnknownRoomError(KeyError):
    """Raised when a room name does not exist in the building."""


class RuleError(ValueError):
    """Raised when a DSL rule cannot be stored (syntax/semantic problems or conflicts)."""

    def __init__(self, message: str, issues: tuple = ()):  # issues: tuple[ParseIssue, ...]
        super().__init__(message)
        self.issues = tuple(issues)


class DuplicateRuleError(RuleError):
    """Raised when a rule name already exists."""


class UnknownRuleError(KeyError):
    """Raised when a rule id does not exist."""
