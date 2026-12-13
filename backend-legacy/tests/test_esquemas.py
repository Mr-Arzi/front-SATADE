"""Pruebas de los esquemas Pydantic.

Comprueban, sobre todo, que los esquemas publicos de lectura de usuarios no
expongan la contrasena, y que las validaciones de rango y de obligatoriedad
funcionen. No requieren PostgreSQL.
"""

from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.models import Carrera, Estudiante, Grupo, Usuario
from app.models.enums import NivelRiesgo
from app.schemas import (
    AlertaListItem,
    EstudianteCreate,
    EstudianteRead,
    EvaluacionRiesgoCorreccion,
    EvaluacionRiesgoCreate,
    InscripcionCreate,
    PeriodoAcademicoCreate,
    UsuarioCreate,
    UsuarioRead,
    UsuarioUpdate,
    VersionReglasRiesgoUpdate,
)

AHORA = datetime.now(timezone.utc)


# --- La contrasena nunca sale en la lectura de usuarios ----------------------

CAMPOS_PROHIBIDOS = {"contrasena", "hash_contrasena", "password", "hashed_password"}


def test_usuario_read_no_declara_campos_de_contrasena() -> None:
    assert CAMPOS_PROHIBIDOS.isdisjoint(UsuarioRead.model_fields)


def test_usuario_read_no_filtra_el_hash_al_leer_desde_el_orm() -> None:
    usuario = Usuario(
        id=1,
        nombre="Jesus Galvan",
        correo="admin@satade.mx",
        hash_contrasena="$2b$12$hash-que-no-debe-salir",
        rol="administrador",
        activo=True,
        creado_en=AHORA,
        actualizado_en=AHORA,
    )

    leido = UsuarioRead.model_validate(usuario)

    assert CAMPOS_PROHIBIDOS.isdisjoint(leido.model_dump())
    assert "hash-que-no-debe-salir" not in leido.model_dump_json()


def test_el_esquema_publico_de_usuario_no_aparece_en_el_json_schema() -> None:
    assert CAMPOS_PROHIBIDOS.isdisjoint(UsuarioRead.model_json_schema()["properties"])


def test_la_actualizacion_de_usuario_no_acepta_contrasena() -> None:
    with pytest.raises(ValidationError):
        UsuarioUpdate(contrasena="otracosa123")


def test_la_creacion_de_usuario_exige_una_contrasena_de_longitud_minima() -> None:
    with pytest.raises(ValidationError):
        UsuarioCreate(
            nombre="Ana Perez",
            correo="ana@satade.mx",
            rol="psicologo",
            contrasena="corta",
        )

    creado = UsuarioCreate(
        nombre="Ana Perez",
        correo="ana@satade.mx",
        rol="psicologo",
        contrasena="contrasena-valida",
    )
    assert creado.contrasena == "contrasena-valida"


def test_el_correo_se_valida() -> None:
    with pytest.raises(ValidationError):
        UsuarioCreate(
            nombre="Ana Perez",
            correo="no-es-un-correo",
            rol="tutor",
            contrasena="contrasena-valida",
        )


# --- Rangos y obligatoriedad -------------------------------------------------


def test_la_calificacion_no_puede_salir_del_rango_0_a_10() -> None:
    with pytest.raises(ValidationError):
        InscripcionCreate(
            estudiante_id=1, materia_id=1, periodo_id=1, calificacion_final=Decimal("11")
        )
    with pytest.raises(ValidationError):
        InscripcionCreate(
            estudiante_id=1, materia_id=1, periodo_id=1, calificacion_final=Decimal("-1")
        )


def test_el_porcentaje_de_asistencia_no_puede_pasar_de_100() -> None:
    with pytest.raises(ValidationError):
        EvaluacionRiesgoCreate(
            estudiante_id=1,
            version_reglas_id=1,
            nivel_riesgo=NivelRiesgo.ALTO,
            promedio=Decimal("6.0"),
            materias_reprobadas=2,
            porcentaje_asistencia=Decimal("120"),
        )


def test_las_materias_reprobadas_no_pueden_ser_negativas() -> None:
    with pytest.raises(ValidationError):
        EvaluacionRiesgoCreate(
            estudiante_id=1,
            version_reglas_id=1,
            nivel_riesgo=NivelRiesgo.BAJO,
            promedio=Decimal("9.0"),
            materias_reprobadas=-1,
            porcentaje_asistencia=Decimal("95"),
        )


def test_el_periodo_academico_rechaza_fechas_invertidas() -> None:
    with pytest.raises(ValidationError):
        PeriodoAcademicoCreate(
            clave="2026-1",
            nombre="Primavera 2026",
            fecha_inicio=date(2026, 8, 1),
            fecha_fin=date(2026, 2, 1),
        )


def test_la_correccion_de_una_evaluacion_exige_responsable_y_motivo() -> None:
    with pytest.raises(ValidationError):
        EvaluacionRiesgoCorreccion(corregida_por_id=1)
    with pytest.raises(ValidationError):
        EvaluacionRiesgoCorreccion(corregida_por_id=1, motivo_correccion="corto")

    correccion = EvaluacionRiesgoCorreccion(
        corregida_por_id=1,
        motivo_correccion="Se cargaron calificaciones erroneas en la materia.",
        nivel_riesgo=NivelRiesgo.MEDIO,
    )
    assert correccion.nivel_riesgo is NivelRiesgo.MEDIO


def test_la_definicion_de_reglas_no_se_puede_editar_en_sitio() -> None:
    """Cambiar umbrales obliga a crear una version nueva."""
    assert "definicion" not in VersionReglasRiesgoUpdate.model_fields


def test_los_esquemas_de_entrada_rechazan_campos_desconocidos() -> None:
    with pytest.raises(ValidationError):
        EstudianteCreate(
            matricula="20213456",
            nombre_completo="Luis Rivera Martinez",
            carrera_id=1,
            grupo_id=1,
            nivel_riesgo="bajo",  # dato derivado: no se acepta al registrar
        )


# --- Lectura desde el ORM ----------------------------------------------------


def _estudiante_de_prueba() -> Estudiante:
    estudiante = Estudiante(
        id=2,
        matricula="20213547",
        nombre_completo="Tamara Torres Trujillo",
        carrera_id=1,
        grupo_id=1,
        tutor_id=1,
        semestre=3,
        correo_institucional="tamara.torres@uv.mx",
        telefono="272-123-77-00",
        fecha_nacimiento=date(2006, 4, 1),
        activo=True,
        creado_en=AHORA,
        actualizado_en=AHORA,
    )
    estudiante.carrera = Carrera(id=1, clave="MED", nombre="Medicina")
    estudiante.grupo = Grupo(id=1, clave="101")
    estudiante.tutor = Usuario(
        id=1,
        nombre="Dr. Rodrigo Suarez",
        correo="rodrigo@satade.mx",
        hash_contrasena="x",
        rol="tutor",
    )
    return estudiante


def test_el_perfil_resuelve_los_nombres_de_las_relaciones() -> None:
    leido = EstudianteRead.model_validate(_estudiante_de_prueba())

    assert leido.carrera == "Medicina"
    assert leido.grupo == "101"
    assert leido.tutor == "Dr. Rodrigo Suarez"


def test_los_indicadores_derivados_son_opcionales() -> None:
    """Un estudiante recien registrado aun no tiene evaluacion de riesgo."""
    leido = EstudianteRead.model_validate(_estudiante_de_prueba())

    assert leido.promedio is None
    assert leido.porcentaje_asistencia is None
    assert leido.nivel_riesgo is None


def test_los_numeros_se_serializan_como_numero_json() -> None:
    leido = EstudianteRead.model_validate(_estudiante_de_prueba())
    leido.promedio = Decimal("7.20")
    leido.porcentaje_asistencia = Decimal("68.00")

    json_salida = leido.model_dump_json()

    assert '"promedio":7.2' in json_salida
    assert '"porcentaje_asistencia":68.0' in json_salida


def test_la_fila_de_alertas_toma_el_nombre_del_estudiante() -> None:
    from app.models import Alerta
    from app.models.enums import EstadoAlerta

    alerta = Alerta(
        id=1,
        estudiante_id=2,
        nivel=NivelRiesgo.ALTO,
        motivo="Baja calificacion",
        estado=EstadoAlerta.NUEVA,
        creado_en=AHORA,
    )
    alerta.estudiante = _estudiante_de_prueba()

    fila = AlertaListItem.model_validate(alerta)

    assert fila.nombre_estudiante == "Tamara Torres Trujillo"
    assert fila.nivel is NivelRiesgo.ALTO
