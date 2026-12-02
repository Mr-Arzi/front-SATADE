"""Esquemas de intervenciones y de su seguimiento."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import EstadoIntervencion, ResultadoIntervencion, TipoIntervencion
from app.schemas.common import NombreRelacionado, ORMModel

__all__ = [
    "IntervencionCreate",
    "IntervencionUpdate",
    "IntervencionRead",
    "IntervencionSeguimientoCreate",
    "IntervencionSeguimientoRead",
]


class IntervencionCreate(BaseModel):
    """Datos del modal "Asignar intervencion"."""

    model_config = ConfigDict(extra="forbid")

    estudiante_id: int
    alerta_id: int | None = None
    tipo: TipoIntervencion
    fecha: date
    responsable_id: int | None = None
    notas: str | None = None
    estado: EstadoIntervencion = EstadoIntervencion.PROGRAMADA


class IntervencionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tipo: TipoIntervencion | None = None
    fecha: date | None = None
    responsable_id: int | None = None
    notas: str | None = None
    estado: EstadoIntervencion | None = None
    resultado: ResultadoIntervencion | None = None


class IntervencionSeguimientoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fecha: date
    nota: str = Field(min_length=3)
    registrado_por_id: int | None = None


class IntervencionSeguimientoRead(ORMModel):
    id: int
    intervencion_id: int
    fecha: date
    nota: str
    registrado_por_id: int | None
    creado_en: datetime


class IntervencionRead(ORMModel):
    """Fila del "Historial de intervenciones"."""

    id: int
    estudiante_id: int
    alerta_id: int | None
    tipo: TipoIntervencion
    fecha: date
    responsable_id: int | None
    responsable: NombreRelacionado = None
    notas: str | None
    estado: EstadoIntervencion
    resultado: ResultadoIntervencion
    creado_en: datetime
    actualizado_en: datetime
    seguimientos: list[IntervencionSeguimientoRead] = Field(default_factory=list)
