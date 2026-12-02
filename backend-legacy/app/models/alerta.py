"""Alertas tempranas y su historial de cambios de estado."""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import EstadoAlerta, NivelRiesgo, pg_enum

if TYPE_CHECKING:
    from app.models.estudiante import Estudiante
    from app.models.intervencion import Intervencion
    from app.models.riesgo import EvaluacionRiesgo
    from app.models.usuario import Usuario


class Alerta(TimestampMixin, Base):
    """Alerta temprana sobre un estudiante.

    `estado` guarda el estado actual para que el listado no tenga que
    reconstruirlo; cada transicion queda registrada en
    `alerta_historial_estados`.

    `evaluacion_riesgo_id` es unico: una evaluacion de riesgo no puede generar
    dos alertas, lo que evita duplicados accidentales cuando el motor de reglas
    se ejecute mas de una vez. Es nulo en las alertas creadas manualmente.
    """

    __tablename__ = "alertas"
    __table_args__ = (
        Index("ix_alertas_estado_nivel", "estado", "nivel"),
        Index("ix_alertas_creado_en", "creado_en"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evaluacion_riesgo_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("evaluaciones_riesgo.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
    )
    nivel: Mapped[NivelRiesgo] = mapped_column(
        pg_enum(NivelRiesgo, "nivel_riesgo"), nullable=False
    )
    motivo: Mapped[str] = mapped_column(String(300), nullable=False)
    estado: Mapped[EstadoAlerta] = mapped_column(
        pg_enum(EstadoAlerta, "estado_alerta"),
        nullable=False,
        server_default=EstadoAlerta.NUEVA.value,
    )

    estudiante: Mapped["Estudiante"] = relationship(back_populates="alertas")
    evaluacion_riesgo: Mapped[Optional["EvaluacionRiesgo"]] = relationship(
        back_populates="alerta"
    )
    historial: Mapped[list["AlertaHistorialEstado"]] = relationship(
        back_populates="alerta",
        cascade="all, delete-orphan",
        order_by="AlertaHistorialEstado.cambiado_en",
    )
    intervenciones: Mapped[list["Intervencion"]] = relationship(back_populates="alerta")

    def __repr__(self) -> str:  # pragma: no cover - ayuda de depuracion
        return f"<Alerta id={self.id} estado={self.estado} nivel={self.nivel}>"


class AlertaHistorialEstado(Base):
    """Transicion de estado de una alerta.

    El primer registro de una alerta tiene `estado_anterior` nulo (creacion).
    """

    __tablename__ = "alerta_historial_estados"
    __table_args__ = (
        CheckConstraint(
            "estado_anterior IS NULL OR estado_anterior <> estado_nuevo",
            name="ck_alerta_historial_transicion",
        ),
        Index("ix_alerta_historial_alerta_fecha", "alerta_id", "cambiado_en"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    alerta_id: Mapped[int] = mapped_column(
        ForeignKey("alertas.id", ondelete="CASCADE"), nullable=False
    )
    estado_anterior: Mapped[Optional[EstadoAlerta]] = mapped_column(
        pg_enum(EstadoAlerta, "estado_alerta"), nullable=True
    )
    estado_nuevo: Mapped[EstadoAlerta] = mapped_column(
        pg_enum(EstadoAlerta, "estado_alerta"), nullable=False
    )
    nota: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cambiado_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    cambiado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    alerta: Mapped["Alerta"] = relationship(back_populates="historial")
    cambiado_por: Mapped[Optional["Usuario"]] = relationship()
