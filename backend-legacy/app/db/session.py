"""Preparacion de SQLAlchemy para PostgreSQL.

El motor se crea de forma diferida (lazy): importar este modulo no abre
ninguna conexion ni inicializa la base de datos. La conexion real solo se
intenta la primera vez que se pide una sesion.
"""

from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Clase base declarativa para los futuros modelos ORM."""


def get_database_url() -> str:
    """Devuelve la URL de conexion configurada o falla de forma explicita."""
    database_url = get_settings().database_url
    if not database_url:
        raise RuntimeError(
            "DATABASE_URL no esta configurada. Defina la variable de entorno "
            "DATABASE_URL (vea .env.example) antes de acceder a la base de datos."
        )
    return database_url


@lru_cache
def get_engine() -> Engine:
    """Crea (una sola vez) el motor de SQLAlchemy.

    `pool_pre_ping` evita reutilizar conexiones caidas. No se ejecuta ninguna
    consulta aqui: SQLAlchemy abre la conexion de forma perezosa.
    """
    return create_engine(get_database_url(), pool_pre_ping=True, future=True)


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    """Devuelve la factoria de sesiones asociada al motor."""
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """Dependencia de FastAPI que entrega una sesion y la cierra al terminar."""
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()
