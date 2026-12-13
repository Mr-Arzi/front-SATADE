"""Datos academicos: inscripciones, evaluaciones, calificaciones y asistencia.

De aqui salen los indicadores de las reglas de riesgo: promedio, numero de
materias reprobadas y porcentaje de asistencia.
"""

from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import EstadoInscripcion, TipoAsistencia, pg_enum

if TYPE_CHECKING:
    from app.models.catalogo import Materia, PeriodoAcademico
    from app.models.estudiante import Estudiante
    from app.models.usuario import Usuario


class Inscripcion(TimestampMixin, Base):
    """Estudiante cursando una materia en un periodo.

    `calificacion_final` es la calificacion oficial de la materia. Se conserva
    aunque pueda parecerse al promedio de las evaluaciones parciales porque es
    el dato institucional autorizado y el que muestra el perfil; la ponderacion
    de los parciales puede variar por materia.
    """

    __tablename__ = "inscripciones"
    __table_args__ = (
        UniqueConstraint(
            "estudiante_id", "materia_id", "periodo_id", name="uq_inscripcion_unica"
        ),
        CheckConstraint(
            "calificacion_final IS NULL OR (calificacion_final >= 0 AND calificacion_final <= 10)",
            name="ck_inscripcion_calificacion_rango",
        ),
        Index("ix_inscripciones_periodo_estudiante", "periodo_id", "estudiante_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    materia_id: Mapped[int] = mapped_column(
        ForeignKey("materias.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos_academicos.id", ondelete="RESTRICT"), nullable=False
    )
    estado: Mapped[EstadoInscripcion] = mapped_column(
        pg_enum(EstadoInscripcion, "estado_inscripcion"),
        nullable=False,
        server_default=EstadoInscripcion.EN_CURSO.value,
    )
    calificacion_final: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(4, 2), nullable=True
    )

    estudiante: Mapped["Estudiante"] = relationship(back_populates="inscripciones")
    materia: Mapped["Materia"] = relationship(back_populates="inscripciones")
    periodo: Mapped["PeriodoAcademico"] = relationship(back_populates="inscripciones")
    calificaciones: Mapped[list["Calificacion"]] = relationship(
        back_populates="inscripcion", cascade="all, delete-orphan"
    )
    asistencias: Mapped[list["Asistencia"]] = relationship(
        back_populates="inscripcion", cascade="all, delete-orphan"
    )


class Evaluacion(TimestampMixin, Base):
    """Evaluacion academica definida para una materia en un periodo.

    Se define una vez por materia y periodo (por ejemplo "Parcial 1") y se
    califica por estudiante en `calificaciones`, en lugar de repetir la
    definicion para cada inscripcion.
    """

    __tablename__ = "evaluaciones"
    __table_args__ = (
        UniqueConstraint(
            "materia_id", "periodo_id", "nombre", name="uq_evaluacion_materia_periodo"
        ),
        CheckConstraint(
            "ponderacion IS NULL OR (ponderacion > 0 AND ponderacion <= 100)",
            name="ck_evaluacion_ponderacion_rango",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    materia_id: Mapped[int] = mapped_column(
        ForeignKey("materias.id", ondelete="CASCADE"), nullable=False, index=True
    )
    periodo_id: Mapped[int] = mapped_column(
        ForeignKey("periodos_academicos.id", ondelete="CASCADE"), nullable=False
    )
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    # Porcentaje que aporta a la calificacion final de la materia.
    ponderacion: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    fecha: Mapped[Optional[date]] = mapped_column(Date, nullable=True)

    calificaciones: Mapped[list["Calificacion"]] = relationship(
        back_populates="evaluacion", cascade="all, delete-orphan"
    )


class Calificacion(TimestampMixin, Base):
    """Calificacion obtenida por un estudiante en una evaluacion."""

    __tablename__ = "calificaciones"
    __table_args__ = (
        UniqueConstraint(
            "evaluacion_id", "inscripcion_id", name="uq_calificacion_unica"
        ),
        CheckConstraint(
            "calificacion >= 0 AND calificacion <= 10",
            name="ck_calificacion_rango",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    evaluacion_id: Mapped[int] = mapped_column(
        ForeignKey("evaluaciones.id", ondelete="CASCADE"), nullable=False, index=True
    )
    inscripcion_id: Mapped[int] = mapped_column(
        ForeignKey("inscripciones.id", ondelete="CASCADE"), nullable=False, index=True
    )
    calificacion: Mapped[Decimal] = mapped_column(Numeric(4, 2), nullable=False)
    registrado_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )

    evaluacion: Mapped["Evaluacion"] = relationship(back_populates="calificaciones")
    inscripcion: Mapped["Inscripcion"] = relationship(back_populates="calificaciones")
    registrado_por: Mapped[Optional["Usuario"]] = relationship()


class Asistencia(Base):
    """Registro de asistencia de una sesion.

    Un registro por inscripcion y fecha. El porcentaje de asistencia que usan
    las reglas de riesgo se calcula sobre estos registros.
    """

    __tablename__ = "asistencias"
    __table_args__ = (
        UniqueConstraint("inscripcion_id", "fecha", name="uq_asistencia_por_dia"),
        Index("ix_asistencias_fecha", "fecha"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    inscripcion_id: Mapped[int] = mapped_column(
        ForeignKey("inscripciones.id", ondelete="CASCADE"), nullable=False, index=True
    )
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    tipo: Mapped[TipoAsistencia] = mapped_column(
        pg_enum(TipoAsistencia, "tipo_asistencia"), nullable=False
    )
    registrado_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    inscripcion: Mapped["Inscripcion"] = relationship(back_populates="asistencias")
    registrado_por: Mapped[Optional["Usuario"]] = relationship()
