"""Usuarios del personal institucional."""

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import RolUsuario, pg_enum

if TYPE_CHECKING:
    from app.models.estudiante import Estudiante
    from app.models.intervencion import Intervencion


class Usuario(TimestampMixin, Base):
    """Persona que opera el sistema: administrador, tutor, psicologo, etc."""

    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    correo: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    # Solo el hash: la contrasena en claro nunca se almacena ni se expone.
    hash_contrasena: Mapped[str] = mapped_column(String(255), nullable=False)
    rol: Mapped[RolUsuario] = mapped_column(pg_enum(RolUsuario, "rol_usuario"), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    # Estudiantes de los que este usuario es tutor asignado.
    estudiantes_tutorados: Mapped[list["Estudiante"]] = relationship(
        back_populates="tutor",
        foreign_keys="Estudiante.tutor_id",
    )
    intervenciones_responsable: Mapped[list["Intervencion"]] = relationship(
        back_populates="responsable",
        foreign_keys="Intervencion.responsable_id",
    )

    def __repr__(self) -> str:  # pragma: no cover - ayuda de depuracion
        return f"<Usuario id={self.id} correo={self.correo!r} rol={self.rol}>"
