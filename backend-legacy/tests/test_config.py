"""Pruebas de la configuracion y del acceso diferido a la base de datos."""

import pytest

from app.core.config import Settings


def test_cors_origins_acepta_cadena_separada_por_comas() -> None:
    settings = Settings(cors_origins="http://localhost:4200, http://127.0.0.1:4200")

    assert settings.cors_origins == [
        "http://localhost:4200",
        "http://127.0.0.1:4200",
    ]


def test_sin_database_url_el_acceso_falla_con_mensaje_claro(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.core.config import get_settings
    from app.db import session as db_session

    monkeypatch.delenv("DATABASE_URL", raising=False)
    get_settings.cache_clear()
    db_session.get_engine.cache_clear()

    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        db_session.get_database_url()

    get_settings.cache_clear()
