"""Esquemas academicos: inscripciones, evaluaciones, calificaciones, asistencia."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import EstadoInscripcion, TipoAsistencia
from app.schemas.common import Calificacion, ORMModel, Ponderacion

__all__ = [
    "InscripcionCreate",
    "InscripcionUpdate",
    "InscripcionRead",
    "EvaluacionCreate",
    "EvaluacionUpdate",
    "EvaluacionRead",
    "CalificacionCreate",
    "CalificacionUpdate",
    "CalificacionRead",
    "AsistenciaCreate",
    "AsistenciaRead",
]


class InscripcionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    estudiante_id: int
    materia_id: int
    periodo_id: int
    estado: EstadoInscripcion = EstadoInscripcion.EN_CURSO
    calificacion_final: Calificacion | None = None


class InscripcionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    estado: EstadoInscripcion | None = None
    calificacion_final: Calificacion | None = None


class InscripcionRead(ORMModel):
    id: int
    estudiante_id: int
    materia_id: int
    periodo_id: int
    estado: EstadoInscripcion
    calificacion_final: Calificacion | None
    creado_en: datetime
    actualizado_en: datetime


class EvaluacionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    materia_id: int
    periodo_id: int
    nombre: str = Field(min_length=1, max_length=100)
    ponderacion: Ponderacion | None = None
    fecha: date | None = None


class EvaluacionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nombre: str | None = Field(default=None, min_length=1, max_length=100)
    ponderacion: Ponderacion | None = None
    fecha: date | None = None


class EvaluacionRead(ORMModel):
    id: int
    materia_id: int
    periodo_id: int
    nombre: str
    ponderacion: Ponderacion | None
    fecha: date | None


class CalificacionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    evaluacion_id: int
    inscripcion_id: int
    calificacion: Calificacion
    registrado_por_id: int | None = None


class CalificacionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    calificacion: Calificacion | None = None


class CalificacionRead(ORMModel):
    id: int
    evaluacion_id: int
    inscripcion_id: int
    calificacion: Calificacion
    registrado_por_id: int | None
    creado_en: datetime


class AsistenciaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    inscripcion_id: int
    fecha: date
    tipo: TipoAsistencia
    registrado_por_id: int | None = None


class AsistenciaRead(ORMModel):
    id: int
    inscripcion_id: int
    fecha: date
    tipo: TipoAsistencia
    registrado_por_id: int | None
    creado_en: datetime
