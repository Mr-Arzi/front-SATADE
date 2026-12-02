"""Esquemas de los catalogos: carreras, grupos, periodos, materias, factores."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import NivelImpacto
from app.schemas.common import ORMModel

__all__ = [
    "CarreraCreate",
    "CarreraUpdate",
    "CarreraRead",
    "GrupoCreate",
    "GrupoUpdate",
    "GrupoRead",
    "PeriodoAcademicoCreate",
    "PeriodoAcademicoUpdate",
    "PeriodoAcademicoRead",
    "MateriaCreate",
    "MateriaUpdate",
    "MateriaRead",
    "FactorRiesgoCreate",
    "FactorRiesgoUpdate",
    "FactorRiesgoRead",
]


class CarreraCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str = Field(min_length=1, max_length=20)
    nombre: str = Field(min_length=3, max_length=150)
    activa: bool = True


class CarreraUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str | None = Field(default=None, min_length=1, max_length=20)
    nombre: str | None = Field(default=None, min_length=3, max_length=150)
    activa: bool | None = None


class CarreraRead(ORMModel):
    id: int
    clave: str
    nombre: str
    activa: bool


class GrupoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str = Field(min_length=1, max_length=20)
    activo: bool = True


class GrupoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str | None = Field(default=None, min_length=1, max_length=20)
    activo: bool | None = None


class GrupoRead(ORMModel):
    id: int
    clave: str
    activo: bool


class PeriodoAcademicoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str = Field(min_length=1, max_length=20)
    nombre: str = Field(min_length=1, max_length=100)
    fecha_inicio: date
    fecha_fin: date
    activo: bool = False

    @model_validator(mode="after")
    def _validar_fechas(self) -> "PeriodoAcademicoCreate":
        if self.fecha_fin <= self.fecha_inicio:
            raise ValueError("fecha_fin debe ser posterior a fecha_inicio")
        return self


class PeriodoAcademicoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str | None = Field(default=None, min_length=1, max_length=20)
    nombre: str | None = Field(default=None, min_length=1, max_length=100)
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    activo: bool | None = None


class PeriodoAcademicoRead(ORMModel):
    id: int
    clave: str
    nombre: str
    fecha_inicio: date
    fecha_fin: date
    activo: bool


class MateriaCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str = Field(min_length=1, max_length=20)
    nombre: str = Field(min_length=3, max_length=150)
    carrera_id: int | None = None
    activa: bool = True


class MateriaUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str | None = Field(default=None, min_length=1, max_length=20)
    nombre: str | None = Field(default=None, min_length=3, max_length=150)
    carrera_id: int | None = None
    activa: bool | None = None


class MateriaRead(ORMModel):
    id: int
    clave: str
    nombre: str
    carrera_id: int | None
    activa: bool


class FactorRiesgoCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str = Field(min_length=1, max_length=50)
    nombre: str = Field(min_length=3, max_length=150)
    impacto: NivelImpacto
    observacion: str | None = None
    activo: bool = True


class FactorRiesgoUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clave: str | None = Field(default=None, min_length=1, max_length=50)
    nombre: str | None = Field(default=None, min_length=3, max_length=150)
    impacto: NivelImpacto | None = None
    observacion: str | None = None
    activo: bool | None = None


class FactorRiesgoRead(ORMModel):
    id: int
    clave: str
    nombre: str
    impacto: NivelImpacto
    observacion: str | None
    activo: bool
