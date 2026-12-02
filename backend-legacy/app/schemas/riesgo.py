"""Esquemas de reglas versionadas y de evaluaciones historicas de riesgo."""

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import NivelRiesgo
from app.schemas.common import ORMModel, Porcentaje, Promedio

__all__ = [
    "VersionReglasRiesgoCreate",
    "VersionReglasRiesgoUpdate",
    "VersionReglasRiesgoRead",
    "EvaluacionRiesgoCreate",
    "EvaluacionRiesgoCorreccion",
    "EvaluacionRiesgoRead",
]


class VersionReglasRiesgoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: str = Field(min_length=1, max_length=20)
    descripcion: str | None = None
    definicion: dict[str, Any]
    vigente_desde: date
    vigente_hasta: date | None = None
    activa: bool = False
    creado_por_id: int | None = None


class VersionReglasRiesgoUpdate(BaseModel):
    """Solo metadatos de vigencia. `definicion` no se edita: un cambio de
    umbrales exige una version nueva para no alterar el significado de las
    evaluaciones ya registradas con esta version."""

    model_config = ConfigDict(extra="forbid")

    descripcion: str | None = None
    vigente_hasta: date | None = None
    activa: bool | None = None


class VersionReglasRiesgoRead(ORMModel):
    id: int
    version: str
    descripcion: str | None
    definicion: dict[str, Any]
    vigente_desde: date
    vigente_hasta: date | None
    activa: bool
    creado_por_id: int | None
    creado_en: datetime


class EvaluacionRiesgoCreate(BaseModel):
    """Alta de una evaluacion de riesgo. No existe esquema de actualizacion
    general: el registro es inmutable."""

    model_config = ConfigDict(extra="forbid")

    estudiante_id: int
    periodo_id: int | None = None
    version_reglas_id: int
    nivel_riesgo: NivelRiesgo
    promedio: Promedio
    materias_reprobadas: int = Field(ge=0)
    porcentaje_asistencia: Porcentaje
    recomendacion: str | None = None
    factores_ids: list[int] = Field(default_factory=list)


class EvaluacionRiesgoCorreccion(BaseModel):
    """Correccion controlada: exige quien corrige y por que."""

    model_config = ConfigDict(extra="forbid")

    corregida_por_id: int
    motivo_correccion: str = Field(min_length=10, max_length=500)
    nivel_riesgo: NivelRiesgo | None = None
    promedio: Promedio | None = None
    materias_reprobadas: int | None = Field(default=None, ge=0)
    porcentaje_asistencia: Porcentaje | None = None
    recomendacion: str | None = None


class EvaluacionRiesgoRead(ORMModel):
    id: int
    estudiante_id: int
    periodo_id: int | None
    version_reglas_id: int
    nivel_riesgo: NivelRiesgo
    promedio: Promedio
    materias_reprobadas: int
    porcentaje_asistencia: Porcentaje
    recomendacion: str | None
    evaluado_en: datetime
    corregida_en: datetime | None
    corregida_por_id: int | None
    motivo_correccion: str | None
