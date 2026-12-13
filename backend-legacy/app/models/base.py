"""Piezas comunes a todos los modelos ORM.

`Base` no se redefine aqui: se reutiliza la declarada en `app/db/session.py`
por la infraestructura existente.
"""

from datetime import datetime

from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base

__all__ = ["Base", "TimestampMixin"]


class TimestampMixin:
    """Fechas de creacion y actualizacion gestionadas por la base de datos."""

    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
