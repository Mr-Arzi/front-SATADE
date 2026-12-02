"""Esquemas Pydantic de SATADE (validacion de entrada y serializacion)."""

from app.schemas.academico import (
    AsistenciaCreate,
    AsistenciaRead,
    CalificacionCreate,
    CalificacionRead,
    CalificacionUpdate,
    EvaluacionCreate,
    EvaluacionRead,
    EvaluacionUpdate,
    InscripcionCreate,
    InscripcionRead,
    InscripcionUpdate,
)
from app.schemas.alerta import (
    AlertaCambioEstado,
    AlertaCreate,
    AlertaHistorialEstadoRead,
    AlertaListItem,
    AlertaRead,
)
from app.schemas.catalogo import (
    CarreraCreate,
    CarreraRead,
    CarreraUpdate,
    FactorRiesgoCreate,
    FactorRiesgoRead,
    FactorRiesgoUpdate,
    GrupoCreate,
    GrupoRead,
    GrupoUpdate,
    MateriaCreate,
    MateriaRead,
    MateriaUpdate,
    PeriodoAcademicoCreate,
    PeriodoAcademicoRead,
    PeriodoAcademicoUpdate,
)
from app.schemas.common import ORMModel
from app.schemas.estudiante import (
    EstudianteCreate,
    EstudianteListItem,
    EstudianteRead,
    EstudianteUpdate,
)
from app.schemas.intervencion import (
    IntervencionCreate,
    IntervencionRead,
    IntervencionSeguimientoCreate,
    IntervencionSeguimientoRead,
    IntervencionUpdate,
)
from app.schemas.riesgo import (
    EvaluacionRiesgoCorreccion,
    EvaluacionRiesgoCreate,
    EvaluacionRiesgoRead,
    VersionReglasRiesgoCreate,
    VersionReglasRiesgoRead,
    VersionReglasRiesgoUpdate,
)
from app.schemas.usuario import (
    UsuarioBase,
    UsuarioCreate,
    UsuarioRead,
    UsuarioUpdate,
)

__all__ = [
    "ORMModel",
    # Usuarios
    "UsuarioBase",
    "UsuarioCreate",
    "UsuarioUpdate",
    "UsuarioRead",
    # Estudiantes
    "EstudianteCreate",
    "EstudianteUpdate",
    "EstudianteRead",
    "EstudianteListItem",
    # Catalogos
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
    # Academico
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
    # Riesgo
    "VersionReglasRiesgoCreate",
    "VersionReglasRiesgoUpdate",
    "VersionReglasRiesgoRead",
    "EvaluacionRiesgoCreate",
    "EvaluacionRiesgoCorreccion",
    "EvaluacionRiesgoRead",
    # Alertas
    "AlertaCreate",
    "AlertaCambioEstado",
    "AlertaRead",
    "AlertaListItem",
    "AlertaHistorialEstadoRead",
    # Intervenciones
    "IntervencionCreate",
    "IntervencionUpdate",
    "IntervencionRead",
    "IntervencionSeguimientoCreate",
    "IntervencionSeguimientoRead",
]
