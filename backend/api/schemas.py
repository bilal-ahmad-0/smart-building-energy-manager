"""Pydantic request bodies for the REST API."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, StrictBool


class DeviceCommand(BaseModel):
    model_config = ConfigDict(extra="forbid")
    on: StrictBool


class SourceBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(min_length=1, max_length=20000)


class NewRuleBody(SourceBody):
    enabled: StrictBool = True


class EnabledBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: StrictBool


class ReorderBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ids: list[str] = Field(min_length=1, max_length=200)


class EvaluateBody(SourceBody):
    occupancy: StrictBool = True
    temperature: float = Field(26.0, ge=-20, le=60)
    target: float = Field(24.0, ge=10, le=35)
    load: float = Field(0.0, ge=0, le=100)
    power: float = Field(0.0, ge=0, le=100000)


class EnvironmentBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    temperature: float | None = Field(None, ge=-20, le=60)
    occupancy: StrictBool | None = None
