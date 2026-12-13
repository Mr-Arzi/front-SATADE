"""Esquemas de estudiantes.

El esquema de lectura incluye los indicadores derivados (`promedio`,
`porcentaje_asistencia`, `nivel_riesgo`) porque el listado y el perfil del
frontend los muestran. No son columnas de la tabla `estudiantes`: se calculan
o se leen de la ultima evaluacion de riesgo, y por eso son opcionales (un
estudiante recien registrado todavia no tiene evaluacion).
"""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import NivelRiesgo
from app.schemas.common import NombreRelacionado, ORMModel, Porcentaje, Promedio

__all__ = [
    "EstudianteCreate",
    "EstudianteUpdate",
    "EstudianteRead",
    "EstudianteListItem",
]


class _EstudianteBase(BaseModel):
    matricula: str = Field(min_length=4, max_length=20)
    nombre_completo: str = Field(min_length=3, max_length=200)
    carrera_id: int
    grupo_id: int
    tutor_id: int | None = None
    semestre: int | None = Field(default=None, ge=1, le=20)
    correo_institucional: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=30)
    fecha_nacimiento: date | None = None
    foto_url: str | None = Field(default=None, max_length=500)


class EstudianteCreate(_EstudianteBase):
    """Datos del formulario "Registro de Estudiante"."""

    model_config = ConfigDict(extra="forbid")

    activo: bool = True


class EstudianteUpdate(BaseModel):
    """Actualizacion parcial: el formulario de edicion del frontend envia
    PATCH con un subconjunto de los campos."""

    model_config = ConfigDict(extra="forbid")

    matricula: str | None = Field(default=None, min_length=4, max_length=20)
    nombre_completo: str | None = Field(default=None, min_length=3, max_length=200)
    carrera_id: int | None = None
    grupo_id: int | None = None
    tutor_id: int | None = None
    semestre: int | None = Field(default=None, ge=1, le=20)
    correo_institucional: EmailStr | None = None
    telefono: str | None = Field(default=None, max_length=30)
    fecha_nacimiento: date | None = None
    foto_url: str | None = Field(default=None, max_length=500)
    activo: bool | None = None


class EstudianteRead(ORMModel):
    """Perfil completo del estudiante."""

    id: int
    matricula: str
    nombre_completo: str
    carrera_id: int
    grupo_id: int
    tutor_id: int | None
    semestre: int | None
    correo_institucional: EmailStr | None
    telefono: str | None
    fecha_nacimiento: date | None
    foto_url: str | None
    activo: bool
    creado_en: datetime
    actualizado_en: datetime

    # Nombres resueltos de los catalogos, para que el frontend no deba
    # consultarlos por separado.
    carrera: NombreRelacionado = None
    grupo: NombreRelacionado = None
    tutor: NombreRelacionado = None

    # Indicadores derivados (no son columnas de `estudiantes`).
    promedio: Promedio | None = None
    porcentaje_asistencia: Porcentaje | None = None
    nivel_riesgo: NivelRiesgo | None = None
    edad: int | None = None


class EstudianteListItem(ORMModel):
    """Fila de la tabla "Estudiantes Registrados"."""

    id: int
    matricula: str
    nombre_completo: str
    carrera: NombreRelacionado = None
    grupo: NombreRelacionado = None
    promedio: Promedio | None = None
    porcentaje_asistencia: Porcentaje | None = None
    nivel_riesgo: NivelRiesgo | None = None
