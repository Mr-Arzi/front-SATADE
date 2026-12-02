"""Pruebas de las restricciones aplicadas por PostgreSQL.

Requieren una base de datos PostgreSQL vacia y desechable. Se omiten si no se
define `TEST_DATABASE_URL`, de modo que `pytest` siga pasando sin PostgreSQL:

    TEST_DATABASE_URL=postgresql+psycopg://usuario@localhost:5432/satade_test pytest

Las tablas se crean una vez por sesion y cada prueba trabaja dentro de una
transaccion que se revierte al terminar.
"""

import os
from collections.abc import Iterator
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    Alerta,
    AlertaHistorialEstado,
    Base,
    Calificacion,
    Carrera,
    Estudiante,
    Evaluacion,
    EvaluacionRiesgo,
    Grupo,
    Inscripcion,
    Materia,
    PeriodoAcademico,
    Usuario,
    VersionReglasRiesgo,
)
from app.models.enums import EstadoAlerta, NivelRiesgo, RolUsuario

URL_PRUEBAS = os.environ.get("TEST_DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not URL_PRUEBAS,
    reason="define TEST_DATABASE_URL para ejecutar las pruebas contra PostgreSQL",
)


@pytest.fixture(scope="module")
def motor():
    motor = create_engine(URL_PRUEBAS, future=True)
    Base.metadata.create_all(motor)
    try:
        yield motor
    finally:
        Base.metadata.drop_all(motor)
        motor.dispose()


@pytest.fixture
def sesion(motor) -> Iterator[Session]:
    conexion = motor.connect()
    transaccion = conexion.begin()
    sesion = Session(bind=conexion, join_transaction_mode="create_savepoint")
    try:
        yield sesion
    finally:
        sesion.close()
        transaccion.rollback()
        conexion.close()


@pytest.fixture
def datos_base(sesion: Session) -> dict:
    """Minimo imprescindible: catalogos, un usuario y un estudiante."""
    carrera = Carrera(clave="MED", nombre="Medicina")
    grupo = Grupo(clave="101")
    periodo = PeriodoAcademico(
        clave="2026-1",
        nombre="Primavera 2026",
        fecha_inicio=date(2026, 2, 1),
        fecha_fin=date(2026, 7, 1),
    )
    tutor = Usuario(
        nombre="Dr. Rodrigo Suarez",
        correo="rodrigo@satade.mx",
        hash_contrasena="hash",
        rol=RolUsuario.TUTOR,
    )
    sesion.add_all([carrera, grupo, periodo, tutor])
    sesion.flush()

    materia = Materia(clave="BIOQ1", nombre="Bioquimica 1", carrera_id=carrera.id)
    estudiante = Estudiante(
        matricula="20213547",
        nombre_completo="Tamara Torres Trujillo",
        carrera_id=carrera.id,
        grupo_id=grupo.id,
        tutor_id=tutor.id,
    )
    version = VersionReglasRiesgo(
        version="v1",
        definicion={"promedio_alto": 7.0, "asistencia_alta": 70},
        vigente_desde=date(2026, 1, 1),
        activa=True,
    )
    sesion.add_all([materia, estudiante, version])
    sesion.flush()

    return {
        "carrera": carrera,
        "grupo": grupo,
        "periodo": periodo,
        "tutor": tutor,
        "materia": materia,
        "estudiante": estudiante,
        "version": version,
    }


def _evaluacion_riesgo(datos: dict, **extra) -> EvaluacionRiesgo:
    valores = {
        "estudiante_id": datos["estudiante"].id,
        "periodo_id": datos["periodo"].id,
        "version_reglas_id": datos["version"].id,
        "nivel_riesgo": NivelRiesgo.ALTO,
        "promedio": Decimal("6.00"),
        "materias_reprobadas": 2,
        "porcentaje_asistencia": Decimal("45.00"),
    }
    valores.update(extra)
    return EvaluacionRiesgo(**valores)


# --- Unicidad ----------------------------------------------------------------


def test_la_matricula_es_unica(sesion: Session, datos_base: dict) -> None:
    sesion.add(
        Estudiante(
            matricula="20213547",
            nombre_completo="Otro Estudiante",
            carrera_id=datos_base["carrera"].id,
            grupo_id=datos_base["grupo"].id,
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_el_correo_del_usuario_es_unico(sesion: Session, datos_base: dict) -> None:
    sesion.add(
        Usuario(
            nombre="Homonimo",
            correo="rodrigo@satade.mx",
            hash_contrasena="hash",
            rol=RolUsuario.PSICOLOGO,
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_no_se_repite_la_inscripcion(sesion: Session, datos_base: dict) -> None:
    for _ in range(2):
        sesion.add(
            Inscripcion(
                estudiante_id=datos_base["estudiante"].id,
                materia_id=datos_base["materia"].id,
                periodo_id=datos_base["periodo"].id,
            )
        )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_una_evaluacion_de_riesgo_no_genera_dos_alertas(
    sesion: Session, datos_base: dict
) -> None:
    evaluacion = _evaluacion_riesgo(datos_base)
    sesion.add(evaluacion)
    sesion.flush()

    for _ in range(2):
        sesion.add(
            Alerta(
                estudiante_id=datos_base["estudiante"].id,
                evaluacion_riesgo_id=evaluacion.id,
                nivel=NivelRiesgo.ALTO,
                motivo="Baja calificacion",
            )
        )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_varias_alertas_manuales_conviven_sin_evaluacion(
    sesion: Session, datos_base: dict
) -> None:
    """`evaluacion_riesgo_id` es unico pero admite varios nulos."""
    for motivo in ("Ausencias recurrentes", "Baja calificacion"):
        sesion.add(
            Alerta(
                estudiante_id=datos_base["estudiante"].id,
                nivel=NivelRiesgo.MEDIO,
                motivo=motivo,
            )
        )
    sesion.flush()  # no debe fallar


# --- Restricciones CHECK -----------------------------------------------------


def test_la_calificacion_fuera_de_rango_se_rechaza(
    sesion: Session, datos_base: dict
) -> None:
    inscripcion = Inscripcion(
        estudiante_id=datos_base["estudiante"].id,
        materia_id=datos_base["materia"].id,
        periodo_id=datos_base["periodo"].id,
    )
    evaluacion = Evaluacion(
        materia_id=datos_base["materia"].id,
        periodo_id=datos_base["periodo"].id,
        nombre="Parcial 1",
    )
    sesion.add_all([inscripcion, evaluacion])
    sesion.flush()

    sesion.add(
        Calificacion(
            evaluacion_id=evaluacion.id,
            inscripcion_id=inscripcion.id,
            calificacion=Decimal("10.50"),
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_el_porcentaje_de_asistencia_fuera_de_rango_se_rechaza(
    sesion: Session, datos_base: dict
) -> None:
    sesion.add(_evaluacion_riesgo(datos_base, porcentaje_asistencia=Decimal("150.00")))
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_una_correccion_incompleta_se_rechaza(
    sesion: Session, datos_base: dict
) -> None:
    """No se puede marcar como corregida sin indicar quien y por que."""
    sesion.add(
        _evaluacion_riesgo(datos_base, corregida_en=datetime.now(timezone.utc))
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_una_correccion_completa_se_acepta(sesion: Session, datos_base: dict) -> None:
    sesion.add(
        _evaluacion_riesgo(
            datos_base,
            corregida_en=datetime.now(timezone.utc),
            corregida_por_id=datos_base["tutor"].id,
            motivo_correccion="Las calificaciones cargadas eran incorrectas.",
        )
    )
    sesion.flush()  # no debe fallar


def test_el_periodo_con_fechas_invertidas_se_rechaza(sesion: Session) -> None:
    sesion.add(
        PeriodoAcademico(
            clave="2026-X",
            nombre="Periodo invalido",
            fecha_inicio=date(2026, 8, 1),
            fecha_fin=date(2026, 2, 1),
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_el_historial_rechaza_una_transicion_al_mismo_estado(
    sesion: Session, datos_base: dict
) -> None:
    alerta = Alerta(
        estudiante_id=datos_base["estudiante"].id,
        nivel=NivelRiesgo.ALTO,
        motivo="Baja calificacion",
    )
    sesion.add(alerta)
    sesion.flush()

    sesion.add(
        AlertaHistorialEstado(
            alerta_id=alerta.id,
            estado_anterior=EstadoAlerta.NUEVA,
            estado_nuevo=EstadoAlerta.NUEVA,
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


# --- Claves foraneas ---------------------------------------------------------


def test_no_se_puede_inscribir_a_un_estudiante_inexistente(
    sesion: Session, datos_base: dict
) -> None:
    sesion.add(
        Inscripcion(
            estudiante_id=999999,
            materia_id=datos_base["materia"].id,
            periodo_id=datos_base["periodo"].id,
        )
    )
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_no_se_puede_borrar_una_carrera_con_estudiantes(
    sesion: Session, datos_base: dict
) -> None:
    sesion.delete(datos_base["carrera"])
    with pytest.raises(IntegrityError):
        sesion.flush()


def test_borrar_un_estudiante_arrastra_sus_alertas(
    sesion: Session, datos_base: dict
) -> None:
    estudiante = datos_base["estudiante"]
    sesion.add(
        Alerta(estudiante_id=estudiante.id, nivel=NivelRiesgo.ALTO, motivo="Prueba")
    )
    sesion.flush()

    sesion.execute(
        Estudiante.__table__.delete().where(Estudiante.id == estudiante.id)
    )

    restantes = sesion.query(Alerta).filter(Alerta.estudiante_id == estudiante.id).count()
    assert restantes == 0


# --- Valores de las enumeraciones -------------------------------------------


def test_el_enum_guarda_el_valor_en_minusculas(
    sesion: Session, datos_base: dict
) -> None:
    evaluacion = _evaluacion_riesgo(datos_base, nivel_riesgo=NivelRiesgo.MEDIO)
    sesion.add(evaluacion)
    sesion.flush()

    crudo = sesion.execute(
        EvaluacionRiesgo.__table__.select().where(EvaluacionRiesgo.id == evaluacion.id)
    ).mappings().one()

    assert crudo["nivel_riesgo"] is NivelRiesgo.MEDIO
    assert crudo["nivel_riesgo"].value == "medio"
