"""Small, reusable input-validation helpers (equivalence-partition friendly).

Every helper either returns a cleaned value or raises ``ValueError`` -- they never
silently coerce garbage.  They are used by the domain ADTs, the settings model and
the API layer so that validation rules live in exactly one place.
"""
from __future__ import annotations

import math
from typing import Any

MAX_DSL_SOURCE_CHARS = 20_000


def require_finite_number(value: Any, name: str, *, minimum: float | None = None,
                          maximum: float | None = None) -> float:
    """Validate that ``value`` is a finite real number inside optional bounds.

    Args:
        value: candidate value (``bool`` is rejected on purpose).
        name: human readable field name used in the error message.
        minimum: inclusive lower bound, or ``None``.
        maximum: inclusive upper bound, or ``None``.

    Returns:
        The value as ``float``.

    Raises:
        ValueError: if the value is not a finite number or lies outside the bounds.

    Pre: none.
    Post: ``minimum <= result <= maximum`` for every bound that was supplied.
    """
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a number, got {type(value).__name__}")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{name} must be finite")
    if minimum is not None and number < minimum:
        raise ValueError(f"{name} must be >= {minimum}, got {number}")
    if maximum is not None and number > maximum:
        raise ValueError(f"{name} must be <= {maximum}, got {number}")
    return number


def require_name(value: Any, name: str, *, max_len: int = 40) -> str:
    """Validate a non-empty, trimmed identifier-like string.

    Raises:
        ValueError: if not a string, empty after trimming, or longer than ``max_len``.

    Post: result is non-empty, has no leading/trailing whitespace, ``len <= max_len``.
    """
    if not isinstance(value, str):
        raise ValueError(f"{name} must be a string")
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{name} must not be empty")
    if len(cleaned) > max_len:
        raise ValueError(f"{name} must be at most {max_len} characters")
    return cleaned


def require_bool(value: Any, name: str) -> bool:
    """Validate a strict boolean (``0``/``1`` and strings are rejected)."""
    if not isinstance(value, bool):
        raise ValueError(f"{name} must be a boolean")
    return value


def require_dsl_source(source: Any) -> str:
    """Validate raw DSL text before it reaches the parser.

    Raises:
        ValueError: if not a string, blank, or longer than ``MAX_DSL_SOURCE_CHARS``.
    """
    if not isinstance(source, str):
        raise ValueError("source must be a string")
    if not source.strip():
        raise ValueError("source must not be empty")
    if len(source) > MAX_DSL_SOURCE_CHARS:
        raise ValueError(f"source must be at most {MAX_DSL_SOURCE_CHARS} characters")
    return source
