"""Enumeraciones del dominio de SATADE.

Los valores se almacenan como tipos ENUM nativos de PostgreSQL. Cada conjunto
de valores proviene de las pantallas del frontend (`frontsatade/`) o de los
requisitos funcionales; no se inventan valores sin uso conocido.
"""

import enum
from typing import TypeVar

from sqlalchemy import Enum as SAEnum

_E = TypeVar("_E", bound=enum.Enum)


# Un unico objeto de tipo por nombre: varias tablas comparten el mismo ENUM
# de PostgreSQL (por ejemplo `nivel_riesgo` en evaluaciones y en alertas) y el
# tipo debe crearse una sola vez.
_TIPOS: dict[str, SAEnum] = {}


def pg_enum(enum_cls: type[_E], name: str) -> SAEnum:
    """Devuelve el ENUM de PostgreSQL que guarda los *valores* del Enum.

    Sin `values_callable`, SQLAlchemy almacenaria los nombres de los miembros
    (`ALTO`) en lugar de los valores (`alto`), que son los que consume el
    frontend.
    """
    tipo = _TIPOS.get(name)
    if tipo is None:
        tipo = SAEnum(
            enum_cls,
            name=name,
            values_callable=lambda cls: [member.value for member in cls],
            native_enum=True,
            create_constraint=False,
        )
        _TIPOS[name] = tipo
    return tipo


def nombres_de_tipos() -> list[str]:
    """Nombres de los tipos ENUM registrados (usado por las pruebas)."""
    return sorted(_TIPOS)


class RolUsuario(str, enum.Enum):
    """Roles del personal institucional.

    `administrador` aparece en la barra superior del frontend; `tutor`,
    `psicologo` y `coordinador` aparecen en el selector de responsables de
    intervencion; `trabajo_social` corresponde al tipo de intervencion
    "Canalizacion a trabajo social".
    """

    ADMINISTRADOR = "administrador"
    COORDINADOR = "coordinador"
    TUTOR = "tutor"
    PSICOLOGO = "psicologo"
    TRABAJO_SOCIAL = "trabajo_social"


class NivelRiesgo(str, enum.Enum):
    """Niveles de riesgo. Coinciden con el tipo `'bajo' | 'medio' | 'alto'`
    del frontend y con las reglas academicas provisionales."""

    BAJO = "bajo"
    MEDIO = "medio"
    ALTO = "alto"


class EstadoInscripcion(str, enum.Enum):
    """Estado de una materia cursada.

    `en_curso`, `aprobada` y `reprobada` corresponden a las insignias del
    historico academico del perfil. `baja` cubre el abandono de la materia,
    que no puede deducirse de una calificacion.
    """

    EN_CURSO = "en_curso"
    APROBADA = "aprobada"
    REPROBADA = "reprobada"
    BAJA = "baja"


class TipoAsistencia(str, enum.Enum):
    """Tipos de registro de asistencia usados para calcular el porcentaje."""

    PRESENTE = "presente"
    AUSENTE = "ausente"
    RETARDO = "retardo"
    JUSTIFICADA = "justificada"


class EstadoAlerta(str, enum.Enum):
    """Ciclo de vida de una alerta temprana.

    `intervencion_asignada` corresponde a la accion "Asignar intervencion" de
    la pantalla de alertas.
    """

    NUEVA = "nueva"
    EN_REVISION = "en_revision"
    INTERVENCION_ASIGNADA = "intervencion_asignada"
    ATENDIDA = "atendida"
    DESCARTADA = "descartada"


class TipoIntervencion(str, enum.Enum):
    """Tipos de intervencion del selector "Tipo de intervencion"."""

    TUTORIA_ACADEMICA = "tutoria_academica"
    SESION_PSICOLOGIA = "sesion_psicologia"
    APOYO_ECONOMICO = "apoyo_economico"
    COMUNICACION_TUTORES = "comunicacion_tutores"
    CANALIZACION_TRABAJO_SOCIAL = "canalizacion_trabajo_social"
    TALLER_HABITOS_ESTUDIO = "taller_habitos_estudio"


class EstadoIntervencion(str, enum.Enum):
    """Estado de una intervencion: se asigna con fecha futura (programada) y
    luego aparece en el historial como realizada o cancelada."""

    PROGRAMADA = "programada"
    REALIZADA = "realizada"
    CANCELADA = "cancelada"


class ResultadoIntervencion(str, enum.Enum):
    """Resultado valorado por el responsable.

    Alimenta el reporte "Efectividad de intervenciones" (columnas
    "Mejoraron" / "No mejoraron").
    """

    SIN_DETERMINAR = "sin_determinar"
    MEJORO = "mejoro"
    NO_MEJORO = "no_mejoro"


class NivelImpacto(str, enum.Enum):
    """Impacto cualitativo de un factor asociado a la desercion.

    Columna "Impacto" del reporte de factores asociados.
    """

    BAJO = "bajo"
    MEDIO = "medio"
    ALTO = "alto"
