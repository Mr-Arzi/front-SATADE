"""Esquemas de usuarios.

Regla invariable: ningun esquema de lectura expone la contrasena ni su hash.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import RolUsuario
from app.schemas.common import ORMModel

__all__ = ["UsuarioBase", "UsuarioCreate", "UsuarioUpdate", "UsuarioRead"]


class UsuarioBase(BaseModel):
    nombre: str = Field(min_length=3, max_length=150)
    correo: EmailStr
    rol: RolUsuario
    activo: bool = True


class UsuarioCreate(UsuarioBase):
    """Entrada de creacion: recibe la contrasena en claro, que se hashea en la
    capa de servicio. Este esquema nunca se usa para responder."""

    model_config = ConfigDict(extra="forbid")

    contrasena: str = Field(min_length=8, max_length=128)


class UsuarioUpdate(BaseModel):
    """Actualizacion parcial. No incluye la contrasena: cambiarla es una
    operacion aparte con sus propias validaciones."""

    model_config = ConfigDict(extra="forbid")

    nombre: str | None = Field(default=None, min_length=3, max_length=150)
    correo: EmailStr | None = None
    rol: RolUsuario | None = None
    activo: bool | None = None


class UsuarioRead(ORMModel):
    """Esquema publico de lectura. No declara `contrasena` ni
    `hash_contrasena`, por lo que esos campos no pueden filtrarse aunque el
    objeto ORM de origen los contenga."""

    id: int
    nombre: str
    correo: EmailStr
    rol: RolUsuario
    activo: bool
    creado_en: datetime
    actualizado_en: datetime
