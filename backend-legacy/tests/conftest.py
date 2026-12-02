"""Fixtures compartidas de las pruebas."""

import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="session", autouse=True)
def _test_environment() -> None:
    """Fija un entorno de pruebas determinista y sin base de datos."""
    os.environ["ENVIRONMENT"] = "test"
    os.environ.pop("DATABASE_URL", None)

    from app.core.config import get_settings

    get_settings.cache_clear()


@pytest.fixture
def client() -> TestClient:
    """Cliente HTTP de pruebas sobre la aplicacion FastAPI."""
    from app.main import create_app

    return TestClient(create_app())
