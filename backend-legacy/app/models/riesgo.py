"""Reglas de riesgo versionadas y evaluaciones historicas de riesgo."""

from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import NivelRiesgo, pg_enum

if TYPE_CHECKING:
    from app.models.alerta import Alerta
    from app.models.catalogo import FactorRiesgo, PeriodoAcademico
    from app.models.estudiante import Estudiante
    from app.models.usuario import Usuario


class VersionReglasRiesgo(TimestampMixin, Base):
    """Version de las reglas con que se determina el nivel de riesgo.

    `definicion` guarda los umbrales en JSONB: son configuracion versionada,
    no datos consultados relacionalmente. Las reglas provisionales vigentes
    (promedio, materias reprobadas y asistencia, con prioridad del nivel alto)
    se documentan en `backend/README.md`. Este bloque no implementa el motor
    que las evalua.
    """

    __tablename__ = "versiones_reglas_riesgo"
    __table_args__ = (
        CheckConstraint(
            "vigente_hasta IS NULL OR vigente_hasta >= vigente_desde",
            name="ck_version_reglas_vigencia",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    descripcion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    definicion: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    vigente_desde: Mapped[date] = mapped_column(Date, nullable=False)
    vigente_hasta: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    activa: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    creado_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )

    evaluaciones: Mapped[list["EvaluacionRiesgo"]] = relationship(
        back_populates="version_reglas"
    )
    creado_por: Mapped[Optional["Usuario"]] = relationship()


class EvaluacionRiesgo(Base):
    """Fotografia historica del riesgo de un estudiante en un momento dado.

    Es un registro inmutable: conserva los indicadores con que se calculo y la
    version de reglas aplicada, de modo que el resultado siga siendo
    reproducible aunque los datos academicos o las reglas cambien despues.

    Las correcciones son excepcionales y quedan auditadas: `corregida_en`,
    `corregida_por_id` y `motivo_correccion` deben informarse los tres juntos
    o ninguno (restriccion `ck_evaluacion_riesgo_correccion`). La prohibicion
    de reescribir el resto de los campos se aplica en la capa de servicio.
    """

    __tablename__ = "evaluaciones_riesgo"
    __table_args__ = (
        # Evita registrar dos veces la misma evaluacion para el mismo
        # estudiante, periodo, version de reglas e instante.
        UniqueConstraint(
            "estudiante_id",
            "periodo_id",
            "version_reglas_id",
            "evaluado_en",
            name="uq_evaluacion_riesgo_unica",
        ),
        CheckConstraint(
            "promedio >= 0 AND promedio <= 10", name="ck_evaluacion_riesgo_promedio"
        ),
        CheckConstraint(
            "porcentaje_asistencia >= 0 AND porcentaje_asistencia <= 100",
            name="ck_evaluacion_riesgo_asistencia",
        ),
        CheckConstraint(
            "materias_reprobadas >= 0", name="ck_evaluacion_riesgo_reprobadas"
        ),
        CheckConstraint(
            "(corregida_en IS NULL AND corregida_por_id IS NULL AND motivo_correccion IS NULL)"
            " OR (corregida_en IS NOT NULL AND corregida_por_id IS NOT NULL"
            " AND motivo_correccion IS NOT NULL)",
            name="ck_evaluacion_riesgo_correccion",
        ),
        # Consulta clave del listado, del perfil y del dashboard: la ultima
        # evaluacion de cada estudiante.
        Index("ix_evaluaciones_riesgo_estudiante_fecha", "estudiante_id", "evaluado_en"),
        Index("ix_evaluaciones_riesgo_nivel", "nivel_riesgo"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    # Nulo si la evaluacion es acumulada y no corresponde a un periodo concreto.
    periodo_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("periodos_academicos.id", ondelete="RESTRICT"), nullable=True
    )
    version_reglas_id: Mapped[int] = mapped_column(
        ForeignKey("versiones_reglas_riesgo.id", ondelete="RESTRICT"), nullable=False
    )

    nivel_riesgo: Mapped[NivelRiesgo] = mapped_column(
        pg_enum(NivelRiesgo, "nivel_riesgo"), nullable=False
    )
    # Indicadores usados en el calculo, congelados en este registro.
    promedio: Mapped[Decimal] = mapped_column(Numeric(4, 2), nullable=False)
    materias_reprobadas: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    porcentaje_asistencia: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    # Texto mostrado en el bloque "Recomendaciones" del perfil.
    recomendacion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    evaluado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    corregida_en: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    corregida_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    motivo_correccion: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    estudiante: Mapped["Estudiante"] = relationship(back_populates="evaluaciones_riesgo")
    periodo: Mapped[Optional["PeriodoAcademico"]] = relationship()
    version_reglas: Mapped["VersionReglasRiesgo"] = relationship(
        back_populates="evaluaciones"
    )
    corregida_por: Mapped[Optional["Usuario"]] = relationship(
        foreign_keys=[corregida_por_id]
    )
    factores: Mapped[list["EvaluacionRiesgoFactor"]] = relationship(
        back_populates="evaluacion", cascade="all, delete-orphan"
    )
    alerta: Mapped[Optional["Alerta"]] = relationship(
        back_populates="evaluacion_riesgo", uselist=False
    )

    def __repr__(self) -> str:  # pragma: no cover - ayuda de depuracion
        return (
            f"<EvaluacionRiesgo id={self.id} estudiante_id={self.estudiante_id} "
            f"nivel={self.nivel_riesgo}>"
        )


class EvaluacionRiesgoFactor(Base):
    """Factores detectados en una evaluacion de riesgo.

    Permite que el "Reporte de Factores Asociados" pase de contenido curado a
    datos observados cuando exista el motor de reglas.
    """

    __tablename__ = "evaluacion_riesgo_factores"
    __table_args__ = (
        UniqueConstraint(
            "evaluacion_riesgo_id", "factor_id", name="uq_evaluacion_riesgo_factor"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    evaluacion_riesgo_id: Mapped[int] = mapped_column(
        ForeignKey("evaluaciones_riesgo.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    factor_id: Mapped[int] = mapped_column(
        ForeignKey("factores_riesgo.id", ondelete="RESTRICT"), nullable=False, index=True
    )

    evaluacion: Mapped["EvaluacionRiesgo"] = relationship(back_populates="factores")
    factor: Mapped["FactorRiesgo"] = relationship()
