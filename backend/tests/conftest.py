import pytest

from backend.core.power_controller import PowerController
from backend.core.settings import SystemSettings, default_settings
from backend.services.event_service import EventService


@pytest.fixture
def settings() -> SystemSettings:
    return default_settings()


@pytest.fixture
def events() -> EventService:
    return EventService()


@pytest.fixture
def controller(settings, events) -> PowerController:
    return PowerController(settings, events)


def make_settings(**overrides) -> SystemSettings:
    base = default_settings()
    data = base.model_dump()
    for k, v in overrides.items():
        if k == "device_ratings":
            data["device_ratings"] = {**data["device_ratings"], **v}
        else:
            data[k] = v
    return SystemSettings.model_validate(data)
