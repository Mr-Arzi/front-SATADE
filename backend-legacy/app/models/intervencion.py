"""Intervenciones institucionales y su seguimiento."""

from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Date, DateTime, ForeignKey, Index, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import (
    EstadoIntervencion,
    ResultadoIntervencion,
    TipoIntervencion,
    pg_enum,
)

if TYPE_CHECKING:
    from app.models.alerta import Alerta
    from app.models.estudiante import Estudiante
    from app.models.usuario import Usuario


class Intervencion(TimestampMixin, Base):
    """Intervencion asignada a un estudiante.

    Siempre esta vinculada al estudiante. El vinculo con la alerta es opcional
    porque el frontend permite asignar una intervencion tanto desde una alerta
    concreta como eligiendo un estudiante sin alerta previa.

    `resultado` lo valora el responsable y alimenta el reporte "Efectividad de
    intervenciones"; no se deriva de los datos academicos.
    """

    __tablename__ = "intervenciones"
    __table_args__ = (
        Index("ix_intervenciones_estudiante_fecha", "estudiante_id", "fecha"),
        Index("ix_intervenciones_tipo_resultado", "tipo", "resultado"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    estudiante_id: Mapped[int] = mapped_column(
        ForeignKey("estudiantes.id", ondelete="CASCADE"), nullable=False
    )
    alerta_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("alertas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    tipo: Mapped[TipoIntervencion] = mapped_column(
        pg_enum(TipoIntervencion, "tipo_intervencion"), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    responsable_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    notas: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    estado: Mapped[EstadoIntervencion] = mapped_column(
        pg_enum(EstadoIntervencion, "estado_intervencion"),
        nullable=False,
        server_default=EstadoIntervencion.PROGRAMADA.value,
    )
    resultado: Mapped[ResultadoIntervencion] = mapped_column(
        pg_enum(ResultadoIntervencion, "resultado_intervencion"),
        nullable=False,
        server_default=ResultadoIntervencion.SIN_DETERMINAR.value,
    )

    estudiante: Mapped["Estudiante"] = relationship(back_populates="intervenciones")
    alerta: Mapped[Optional["Alerta"]] = relationship(back_populates="intervenciones")
    responsable: Mapped[Optional["Usuario"]] = relationship(
        back_populates="intervenciones_responsable", foreign_keys=[responsable_id]
    )
    seguimientos: Mapped[list["IntervencionSeguimiento"]] = relationship(
        back_populates="intervencion",
        cascade="all, delete-orphan",
        order_by="IntervencionSeguimiento.fecha",
    )

    def __repr__(self) -> str:  # pragma: no cover - ayuda de depuracion
        return f"<Intervencion id={self.id} tipo={self.tipo} fecha={self.fecha}>"


class IntervencionSeguimiento(Base):
    """Nota de seguimiento posterior a una intervencion.

    Corresponde a los "movimientos de seguimiento" que notifica el frontend.
    """

    __tablename__ = "intervencion_seguimientos"
    __table_args__ = (
        Index("ix_seguimientos_intervencion_fecha", "intervencion_id", "fecha"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    intervencion_id: Mapped[int] = mapped_column(
        ForeignKey("intervenciones.id", ondelete="CASCADE"), nullable=False
    )
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    nota: Mapped[str] = mapped_column(Text, nullable=False)
    registrado_por_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("usuarios.id", ondelete="SET NULL"), nullable=True
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    intervencion: Mapped["Intervencion"] = relationship(back_populates="seguimientos")
    registrado_por: Mapped[Optional["Usuario"]] = relationship()
