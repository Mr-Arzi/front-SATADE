"""Esquemas de alertas tempranas y de su historial de estados."""

from datetime import datetime

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from app.models.enums import EstadoAlerta, NivelRiesgo
from app.schemas.common import NombreRelacionado, ORMModel

__all__ = [
    "AlertaCreate",
    "AlertaCambioEstado",
    "AlertaRead",
    "AlertaListItem",
    "AlertaHistorialEstadoRead",
]


class AlertaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    estudiante_id: int
    evaluacion_riesgo_id: int | None = None
    nivel: NivelRiesgo
    motivo: str = Field(min_length=3, max_length=300)


class AlertaCambioEstado(BaseModel):
    """Transicion de estado. El historial se escribe en la capa de servicio a
    partir de este cambio."""

    model_config = ConfigDict(extra="forbid")

    estado: EstadoAlerta
    nota: str | None = Field(default=None, max_length=500)
    cambiado_por_id: int | None = None


class AlertaHistorialEstadoRead(ORMModel):
    id: int
    alerta_id: int
    estado_anterior: EstadoAlerta | None
    estado_nuevo: EstadoAlerta
    nota: str | None
    cambiado_por_id: int | None
    cambiado_en: datetime


class AlertaRead(ORMModel):
    id: int
    estudiante_id: int
    evaluacion_riesgo_id: int | None
    nivel: NivelRiesgo
    motivo: str
    estado: EstadoAlerta
    creado_en: datetime
    actualizado_en: datetime
    historial: list[AlertaHistorialEstadoRead] = Field(default_factory=list)


class AlertaListItem(ORMModel):
    """Fila de la tabla "Alertas Tempranas" (Nombre / Motivo / Nivel)."""

    id: int
    estudiante_id: int
    nombre_estudiante: NombreRelacionado = Field(
        default=None,
        validation_alias=AliasChoices("nombre_estudiante", "estudiante"),
    )
    motivo: str
    nivel: NivelRiesgo
    estado: EstadoAlerta
    creado_en: datetime
