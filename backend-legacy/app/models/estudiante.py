"""Estudiantes."""

from datetime import date
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, ForeignKey, Index, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.academico import Inscripcion
    from app.models.alerta import Alerta
    from app.models.catalogo import Carrera, Grupo
    from app.models.intervencion import Intervencion
    from app.models.riesgo import EvaluacionRiesgo
    from app.models.usuario import Usuario


class Estudiante(TimestampMixin, Base):
    """Estudiante bajo seguimiento.

    No almacena promedio, porcentaje de asistencia ni nivel de riesgo: son
    valores derivados. El promedio y la asistencia se calculan desde
    `inscripciones`, `calificaciones` y `asistencias`; el nivel de riesgo se
    lee de la evaluacion de riesgo mas reciente (`evaluaciones_riesgo`), que si
    conserva su propia fotografia historica.
    """

    __tablename__ = "estudiantes"
    __table_args__ = (
        # Filtros combinados del listado de estudiantes, de las alertas y de
        # los reportes.
        Index("ix_estudiantes_carrera_grupo", "carrera_id", "grupo_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    matricula: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    nombre_completo: Mapped[str] = mapped_column(String(200), nullable=False, index=True)

    carrera_id: Mapped[int] = mapped_column(
        ForeignKey("carreras.id", ondelete="RESTRICT"), nullable=False
    )
    grupo_id: Mapped[int] = mapped_column(
        ForeignKey("grupos.id", ondelete="RESTRICT"), nullable=False
    )
    # El tutor puede quedar sin asignar o liberarse al dar de baja al usuario.
    tutor_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True, index=True
    )

    # Campos visibles en la tarjeta "Estudiante" del perfil. Se guarda la fecha
    # de nacimiento, no la edad, porque la edad es derivable.
    semestre: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    correo_institucional: Mapped[Optional[str]] = mapped_column(
        String(255), nullable=True, unique=True
    )
    telefono: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    fecha_nacimiento: Mapped[Optional[date]] = mapped_column(nullable=True)
    foto_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    carrera: Mapped["Carrera"] = relationship(back_populates="estudiantes")
    grupo: Mapped["Grupo"] = relationship(back_populates="estudiantes")
    tutor: Mapped[Optional["Usuario"]] = relationship(
        back_populates="estudiantes_tutorados", foreign_keys=[tutor_id]
    )
    inscripciones: Mapped[list["Inscripcion"]] = relationship(
        back_populates="estudiante", cascade="all, delete-orphan"
    )
    evaluaciones_riesgo: Mapped[list["EvaluacionRiesgo"]] = relationship(
        back_populates="estudiante", cascade="all, delete-orphan"
    )
    alertas: Mapped[list["Alerta"]] = relationship(
        back_populates="estudiante", cascade="all, delete-orphan"
    )
    intervenciones: Mapped[list["Intervencion"]] = relationship(
        back_populates="estudiante", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:  # pragma: no cover - ayuda de depuracion
        return f"<Estudiante id={self.id} matricula={self.matricula!r}>"
