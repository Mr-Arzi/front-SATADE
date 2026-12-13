"""Modelos ORM de SATADE.

Importar este paquete registra todas las tablas en `Base.metadata`, que es lo
que usa Alembic para autogenerar y comparar migraciones.
"""

from app.models.academico import Asistencia, Calificacion, Evaluacion, Inscripcion
from app.models.alerta import Alerta, AlertaHistorialEstado
from app.models.base import Base, TimestampMixin
from app.models.catalogo import (
    Carrera,
    FactorRiesgo,
    Grupo,
    Materia,
    PeriodoAcademico,
)
from app.models.enums import (
    EstadoAlerta,
    EstadoInscripcion,
    EstadoIntervencion,
    NivelImpacto,
    NivelRiesgo,
    ResultadoIntervencion,
    RolUsuario,
    TipoAsistencia,
    TipoIntervencion,
)
from app.models.estudiante import Estudiante
from app.models.intervencion import Intervencion, IntervencionSeguimiento
from app.models.riesgo import (
    EvaluacionRiesgo,
    EvaluacionRiesgoFactor,
    VersionReglasRiesgo,
)
from app.models.usuario import Usuario

__all__ = [
    "Base",
    "TimestampMixin",
    # Usuarios y estudiantes
    "Usuario",
    "Estudiante",
    # Catalogos
    "Carrera",
    "Grupo",
    "PeriodoAcademico",
    "Materia",
    "FactorRiesgo",
    # Academico
    "Inscripcion",
    "Evaluacion",
    "Calificacion",
    "Asistencia",
    # Riesgo
    "VersionReglasRiesgo",
    "EvaluacionRiesgo",
    "EvaluacionRiesgoFactor",
    # Alertas e intervenciones
    "Alerta",
    "AlertaHistorialEstado",
    "Intervencion",
    "IntervencionSeguimiento",
    # Enumeraciones
    "RolUsuario",
    "NivelRiesgo",
    "EstadoInscripcion",
    "TipoAsistencia",
    "EstadoAlerta",
    "TipoIntervencion",
    "EstadoIntervencion",
    "ResultadoIntervencion",
    "NivelImpacto",
]
