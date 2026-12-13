"""Piezas comunes de los esquemas Pydantic."""

from decimal import Decimal
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, PlainSerializer

__all__ = [
    "ORMModel",
    "Calificacion",
    "Promedio",
    "Porcentaje",
    "Ponderacion",
    "NombreRelacionado",
]


class ORMModel(BaseModel):
    """Base de los esquemas de lectura construidos desde objetos ORM."""

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


# Los campos numericos del dominio usan Decimal para no perder precision al
# venir de NUMERIC, pero se serializan como numero JSON (no como cadena), que
# es lo que espera el frontend Angular.
_a_float = PlainSerializer(float, return_type=float, when_used="json")

Calificacion = Annotated[Decimal, Field(ge=0, le=10, decimal_places=2), _a_float]
Promedio = Annotated[Decimal, Field(ge=0, le=10, decimal_places=2), _a_float]
Porcentaje = Annotated[Decimal, Field(ge=0, le=100, decimal_places=2), _a_float]
Ponderacion = Annotated[Decimal, Field(gt=0, le=100, decimal_places=2), _a_float]


def _texto_de_relacion(valor: Any) -> Any:
    """Reduce un objeto ORM relacionado a su texto mostrable.

    Las pantallas muestran el nombre de la carrera, la clave del grupo o el
    nombre del tutor, no el objeto completo. Esto permite construir el esquema
    directamente desde el objeto ORM sin cargar esquemas anidados.
    """
    if valor is None or isinstance(valor, str):
        return valor
    for atributo in ("nombre", "nombre_completo", "clave"):
        texto = getattr(valor, atributo, None)
        if isinstance(texto, str):
            return texto
    return valor


NombreRelacionado = Annotated[str | None, BeforeValidator(_texto_de_relacion)]
