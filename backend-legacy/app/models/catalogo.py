"""Catalogos normalizados: carreras, grupos, periodos, materias y factores.

Los filtros de carrera y grupo aparecen en el listado de estudiantes, en las
alertas y en los reportes; normalizarlos evita las variantes de escritura que
hoy existen en los datos simulados del frontend ("Ingenieria electrica" frente
a "Ingenieria Electrica") y permite agrupar de forma fiable en el dashboard y
en el reporte "Desercion por carrera".
"""

from datetime import date
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import NivelImpacto, pg_enum

if TYPE_CHECKING:
    from app.models.academico import Inscripcion
    from app.models.estudiante import Estudiante


class Carrera(TimestampMixin, Base):
    """Programa educativo. Filtro "Carrera" y eje del reporte por carrera."""

    __tablename__ = "carreras"

    id: Mapped[int] = mapped_column(primary_key=True)
    clave: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    activa: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    estudiantes: Mapped[list["Estudiante"]] = relationship(back_populates="carrera")
    materias: Mapped[list["Materia"]] = relationship(back_populates="carrera")


class Grupo(TimestampMixin, Base):
    """Grupo escolar ("101", "102", "201").

    En el frontend el filtro de grupo es independiente del de carrera, por lo
    que el grupo no se modela como dependiente de una carrera.
    """

    __tablename__ = "grupos"

    id: Mapped[int] = mapped_column(primary_key=True)
    clave: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    estudiantes: Mapped[list["Estudiante"]] = relationship(back_populates="grupo")


class PeriodoAcademico(TimestampMixin, Base):
    """Periodo o semestre lectivo.

    Ordena la "Tendencia de desercion por semestres" y delimita las
    inscripciones, las evaluaciones y las evaluaciones de riesgo.
    """

    __tablename__ = "periodos_academicos"
    __table_args__ = (
        CheckConstraint("fecha_fin > fecha_inicio", name="ck_periodo_fechas"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    clave: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    fecha_inicio: Mapped[date] = mapped_column(Date, nullable=False)
    fecha_fin: Mapped[date] = mapped_column(Date, nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")

    inscripciones: Mapped[list["Inscripcion"]] = relationship(back_populates="periodo")


class Materia(TimestampMixin, Base):
    """Asignatura. Alimenta el bloque "Materias y notas" del perfil."""

    __tablename__ = "materias"

    id: Mapped[int] = mapped_column(primary_key=True)
    clave: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    # Nula cuando la materia es comun a varias carreras.
    carrera_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("carreras.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    activa: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    carrera: Mapped[Optional["Carrera"]] = relationship(back_populates="materias")
    inscripciones: Mapped[list["Inscripcion"]] = relationship(back_populates="materia")


class FactorRiesgo(TimestampMixin, Base):
    """Factor asociado a la desercion.

    Cubre el "Reporte de Factores Asociados" (Factor / Impacto / Observacion).
    El impacto y la observacion son contenido curado por la institucion: el
    mockup los muestra como texto fijo y no se derivan de los datos.
    """

    __tablename__ = "factores_riesgo"

    id: Mapped[int] = mapped_column(primary_key=True)
    clave: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    nombre: Mapped[str] = mapped_column(String(150), nullable=False)
    impacto: Mapped[NivelImpacto] = mapped_column(
        pg_enum(NivelImpacto, "nivel_impacto"), nullable=False
    )
    observacion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
