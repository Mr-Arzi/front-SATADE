"""Pruebas de la estructura de los modelos ORM.

Se ejecutan sobre `Base.metadata`, sin necesidad de PostgreSQL.
"""

from sqlalchemy import CheckConstraint, UniqueConstraint

from app.models import Base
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

TABLAS_ESPERADAS = {
    "usuarios",
    "estudiantes",
    "carreras",
    "grupos",
    "periodos_academicos",
    "materias",
    "factores_riesgo",
    "inscripciones",
    "evaluaciones",
    "calificaciones",
    "asistencias",
    "versiones_reglas_riesgo",
    "evaluaciones_riesgo",
    "evaluacion_riesgo_factores",
    "alertas",
    "alerta_historial_estados",
    "intervenciones",
    "intervencion_seguimientos",
}


def _tabla(nombre: str):
    return Base.metadata.tables[nombre]


def _nombres_de_restricciones(nombre_tabla: str, tipo) -> set[str]:
    return {
        restriccion.name
        for restriccion in _tabla(nombre_tabla).constraints
        if isinstance(restriccion, tipo) and restriccion.name
    }


def _indices(nombre_tabla: str) -> set[str]:
    return {indice.name for indice in _tabla(nombre_tabla).indexes}


# --- Tablas y columnas -------------------------------------------------------


def test_todas_las_tablas_estan_registradas() -> None:
    assert set(Base.metadata.tables) == TABLAS_ESPERADAS


def test_usuario_guarda_hash_y_no_contrasena_en_claro() -> None:
    columnas = _tabla("usuarios").columns
    assert "hash_contrasena" in columnas
    assert "contrasena" not in columnas
    assert columnas["correo"].unique is True


def test_estudiante_no_almacena_indicadores_derivados() -> None:
    """Promedio, asistencia y nivel de riesgo son derivados: no son columnas."""
    columnas = set(_tabla("estudiantes").columns.keys())
    assert columnas.isdisjoint(
        {"promedio", "asistencia", "porcentaje_asistencia", "nivel_riesgo"}
    )


def test_estudiante_guarda_fecha_de_nacimiento_no_edad() -> None:
    columnas = _tabla("estudiantes").columns
    assert "fecha_nacimiento" in columnas
    assert "edad" not in columnas


def test_evaluacion_riesgo_conserva_indicadores_y_version_de_reglas() -> None:
    columnas = _tabla("evaluaciones_riesgo").columns
    for columna in ("promedio", "materias_reprobadas", "porcentaje_asistencia"):
        assert columna in columnas
        assert columnas[columna].nullable is False
    assert columnas["version_reglas_id"].nullable is False


def test_evaluacion_riesgo_no_tiene_actualizado_en() -> None:
    """Al ser un registro inmutable no lleva marca de actualizacion; las
    correcciones se auditan con sus propios campos."""
    columnas = set(_tabla("evaluaciones_riesgo").columns.keys())
    assert "actualizado_en" not in columnas
    assert {"corregida_en", "corregida_por_id", "motivo_correccion"} <= columnas


def test_alerta_conserva_estado_actual_y_tiene_historial() -> None:
    assert "estado" in _tabla("alertas").columns
    historial = _tabla("alerta_historial_estados").columns
    assert {"estado_anterior", "estado_nuevo", "cambiado_en"} <= set(historial.keys())
    assert historial["estado_anterior"].nullable is True


def test_intervencion_exige_estudiante_y_permite_alerta_opcional() -> None:
    columnas = _tabla("intervenciones").columns
    assert columnas["estudiante_id"].nullable is False
    assert columnas["alerta_id"].nullable is True


# --- Claves foraneas ---------------------------------------------------------


def test_todas_las_claves_foraneas_apuntan_a_tablas_existentes() -> None:
    for tabla in Base.metadata.tables.values():
        for clave in tabla.foreign_keys:
            assert clave.column.table.name in TABLAS_ESPERADAS


def test_claves_foraneas_declaran_politica_de_borrado() -> None:
    for tabla in Base.metadata.tables.values():
        for clave in tabla.foreign_keys:
            assert clave.ondelete, f"{tabla.name}.{clave.parent.name} sin ondelete"


def test_borrar_un_estudiante_arrastra_sus_registros() -> None:
    for nombre in ("inscripciones", "evaluaciones_riesgo", "alertas", "intervenciones"):
        claves = [
            clave
            for clave in _tabla(nombre).foreign_keys
            if clave.column.table.name == "estudiantes"
        ]
        assert claves and all(clave.ondelete == "CASCADE" for clave in claves)


def test_catalogos_protegidos_contra_borrado_con_dependencias() -> None:
    carrera = next(
        clave
        for clave in _tabla("estudiantes").foreign_keys
        if clave.column.table.name == "carreras"
    )
    version = next(
        clave
        for clave in _tabla("evaluaciones_riesgo").foreign_keys
        if clave.column.table.name == "versiones_reglas_riesgo"
    )
    assert carrera.ondelete == "RESTRICT"
    assert version.ondelete == "RESTRICT"


# --- Unicidad ----------------------------------------------------------------


def test_unicidad_de_identificadores_naturales() -> None:
    assert _tabla("estudiantes").columns["matricula"].unique is True
    assert _tabla("carreras").columns["clave"].unique is True
    assert _tabla("grupos").columns["clave"].unique is True
    assert _tabla("materias").columns["clave"].unique is True
    assert _tabla("periodos_academicos").columns["clave"].unique is True
    assert _tabla("versiones_reglas_riesgo").columns["version"].unique is True


def test_una_inscripcion_por_estudiante_materia_y_periodo() -> None:
    assert "uq_inscripcion_unica" in _nombres_de_restricciones(
        "inscripciones", UniqueConstraint
    )


def test_una_calificacion_por_evaluacion_e_inscripcion() -> None:
    assert "uq_calificacion_unica" in _nombres_de_restricciones(
        "calificaciones", UniqueConstraint
    )


def test_un_registro_de_asistencia_por_dia() -> None:
    assert "uq_asistencia_por_dia" in _nombres_de_restricciones(
        "asistencias", UniqueConstraint
    )


def test_una_alerta_como_maximo_por_evaluacion_de_riesgo() -> None:
    """Evita alertas duplicadas si el motor de reglas se ejecuta dos veces."""
    columna = _tabla("alertas").columns["evaluacion_riesgo_id"]
    assert columna.unique is True
    assert columna.nullable is True  # las alertas manuales no tienen evaluacion


def test_evaluacion_de_riesgo_sin_duplicados_accidentales() -> None:
    assert "uq_evaluacion_riesgo_unica" in _nombres_de_restricciones(
        "evaluaciones_riesgo", UniqueConstraint
    )


def test_un_factor_no_se_repite_en_la_misma_evaluacion() -> None:
    assert "uq_evaluacion_riesgo_factor" in _nombres_de_restricciones(
        "evaluacion_riesgo_factores", UniqueConstraint
    )


# --- Restricciones CHECK -----------------------------------------------------


def test_rangos_de_calificaciones_y_porcentajes() -> None:
    assert "ck_calificacion_rango" in _nombres_de_restricciones(
        "calificaciones", CheckConstraint
    )
    assert "ck_inscripcion_calificacion_rango" in _nombres_de_restricciones(
        "inscripciones", CheckConstraint
    )
    checks_riesgo = _nombres_de_restricciones("evaluaciones_riesgo", CheckConstraint)
    assert {
        "ck_evaluacion_riesgo_promedio",
        "ck_evaluacion_riesgo_asistencia",
        "ck_evaluacion_riesgo_reprobadas",
    } <= checks_riesgo


def test_la_correccion_de_una_evaluacion_debe_estar_justificada() -> None:
    assert "ck_evaluacion_riesgo_correccion" in _nombres_de_restricciones(
        "evaluaciones_riesgo", CheckConstraint
    )


def test_el_periodo_academico_valida_sus_fechas() -> None:
    assert "ck_periodo_fechas" in _nombres_de_restricciones(
        "periodos_academicos", CheckConstraint
    )


def test_el_historial_de_alertas_no_admite_transiciones_nulas() -> None:
    assert "ck_alerta_historial_transicion" in _nombres_de_restricciones(
        "alerta_historial_estados", CheckConstraint
    )


# --- Indices de las consultas de las pantallas -------------------------------


def test_indice_para_la_ultima_evaluacion_de_cada_estudiante() -> None:
    """Perfil, listado y dashboard leen la evaluacion mas reciente."""
    assert "ix_evaluaciones_riesgo_estudiante_fecha" in _indices("evaluaciones_riesgo")


def test_indices_para_los_filtros_de_carrera_y_grupo() -> None:
    assert "ix_estudiantes_carrera_grupo" in _indices("estudiantes")


def test_indices_para_el_listado_de_alertas_y_los_reportes() -> None:
    assert "ix_alertas_estado_nivel" in _indices("alertas")
    assert "ix_evaluaciones_riesgo_nivel" in _indices("evaluaciones_riesgo")
    assert "ix_intervenciones_tipo_resultado" in _indices("intervenciones")
    assert "ix_intervenciones_estudiante_fecha" in _indices("intervenciones")


# --- Valores permitidos ------------------------------------------------------


def test_valores_de_las_enumeraciones() -> None:
    assert [m.value for m in NivelRiesgo] == ["bajo", "medio", "alto"]
    assert [m.value for m in RolUsuario] == [
        "administrador",
        "coordinador",
        "tutor",
        "psicologo",
        "trabajo_social",
    ]
    assert [m.value for m in EstadoAlerta] == [
        "nueva",
        "en_revision",
        "intervencion_asignada",
        "atendida",
        "descartada",
    ]
    assert [m.value for m in TipoAsistencia] == [
        "presente",
        "ausente",
        "retardo",
        "justificada",
    ]
    assert [m.value for m in EstadoInscripcion] == [
        "en_curso",
        "aprobada",
        "reprobada",
        "baja",
    ]
    assert [m.value for m in EstadoIntervencion] == [
        "programada",
        "realizada",
        "cancelada",
    ]
    assert [m.value for m in ResultadoIntervencion] == [
        "sin_determinar",
        "mejoro",
        "no_mejoro",
    ]
    assert [m.value for m in NivelImpacto] == ["bajo", "medio", "alto"]
    assert [m.value for m in TipoIntervencion] == [
        "tutoria_academica",
        "sesion_psicologia",
        "apoyo_economico",
        "comunicacion_tutores",
        "canalizacion_trabajo_social",
        "taller_habitos_estudio",
    ]


def test_las_columnas_enum_guardan_los_valores_no_los_nombres() -> None:
    """El frontend recibe 'alto', no 'ALTO'."""
    tipo = _tabla("alertas").columns["nivel"].type
    assert tipo.name == "nivel_riesgo"
    assert tipo.enums == ["bajo", "medio", "alto"]


def test_el_tipo_nivel_riesgo_se_comparte_entre_tablas() -> None:
    """Un solo tipo ENUM en PostgreSQL para alertas y evaluaciones."""
    assert (
        _tabla("alertas").columns["nivel"].type
        is _tabla("evaluaciones_riesgo").columns["nivel_riesgo"].type
    )
