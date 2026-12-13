# SATADE — Backend

API REST del sistema de apoyo al seguimiento académico y la prevención de la
deserción escolar en educación superior.

Este bloque contiene **únicamente la infraestructura base**: aplicación FastAPI,
endpoint de salud, CORS, configuración por entorno, preparación de SQLAlchemy
para PostgreSQL, configuración de Alembic y pruebas automatizadas.

---

## Versiones

Python **3.12** (probado con 3.12.3).

| Paquete           | Rango en `requirements.txt` | Versión instalada y probada |
| ----------------- | --------------------------- | --------------------------- |
| fastapi           | `~=0.115.0`                 | 0.115.14                    |
| uvicorn[standard] | `~=0.32.0`                  | 0.32.1                      |
| pydantic          | `~=2.9.0`                   | 2.9.2                       |
| pydantic-settings | `~=2.6.0`                   | 2.6.1                       |
| SQLAlchemy        | `~=2.0.35`                  | 2.0.54                      |
| alembic           | `~=1.13.0`                  | 1.13.3                      |
| psycopg[binary]   | `~=3.2.0`                   | 3.2.13                      |
| email-validator   | `~=2.2.0`                   | 2.2.0                       |
| pytest            | `~=8.3.0`                   | 8.3.5                       |
| httpx             | `~=0.27.0`                  | 0.27.2                      |

`httpx` es una dependencia de prueba: la usa `TestClient` de FastAPI.
`email-validator` lo requiere `pydantic.EmailStr` para validar los correos.
El driver de PostgreSQL es **psycopg 3**, por lo que la URL de conexión usa el
esquema `postgresql+psycopg://`.

---

## Estructura

```text
backend/
├── app/
│   ├── main.py              # Punto de entrada: create_app() y la instancia `app`
│   ├── api/
│   │   ├── router.py        # Router raíz que agrupa los módulos
│   │   └── routes/
│   │       └── health.py    # GET /api/health
│   ├── core/
│   │   └── config.py        # Settings (pydantic-settings) + get_settings()
│   ├── db/
│   │   └── session.py       # Base declarativa, motor y sesiones (creación diferida)
│   ├── models/              # Modelos SQLAlchemy (18 tablas)
│   │   ├── enums.py         # Valores permitidos (9 tipos ENUM)
│   │   ├── base.py          # TimestampMixin; reexporta Base
│   │   ├── usuario.py
│   │   ├── estudiante.py
│   │   ├── catalogo.py      # Carreras, grupos, periodos, materias, factores
│   │   ├── academico.py     # Inscripciones, evaluaciones, calificaciones, asistencias
│   │   ├── riesgo.py        # Versiones de reglas y evaluaciones de riesgo
│   │   ├── alerta.py        # Alertas e historial de estados
│   │   └── intervencion.py  # Intervenciones y seguimientos
│   └── schemas/             # Esquemas Pydantic (entrada y lectura)
│       ├── common.py        # ORMModel y tipos numéricos del dominio
│       ├── usuario.py       # UsuarioRead sin campos de contraseña
│       ├── estudiante.py
│       ├── catalogo.py
│       ├── academico.py
│       ├── riesgo.py
│       ├── alerta.py
│       └── intervencion.py
├── alembic/
│   ├── env.py               # URL desde DATABASE_URL; metadata desde app.models
│   ├── script.py.mako
│   └── versions/
│       └── d545b300ec26_esquema_inicial_de_satade.py
├── tests/
│   ├── conftest.py
│   ├── test_health.py
│   ├── test_config.py
│   ├── test_modelos.py          # Estructura de los modelos (sin base de datos)
│   ├── test_esquemas.py         # Esquemas Pydantic (sin base de datos)
│   └── test_restricciones_db.py # Restricciones reales (requiere PostgreSQL)
├── .env.example
├── .gitignore
├── alembic.ini
├── pytest.ini
├── requirements.txt
└── README.md
```

---

## Instalación

Desde `backend/`:

```bash
# 1. Crear el entorno virtual
python3 -m venv .venv

# 2. Activarlo
source .venv/bin/activate          # Linux / macOS
# .venv\Scripts\activate           # Windows (PowerShell)

# 3. Instalar dependencias
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

## Configuración

```bash
cp .env.example .env
```

Edite `.env` y ajuste los valores. `.env` está excluido del control de
versiones; **nunca** se versionan credenciales reales.

| Variable       | Descripción                                        | Valor por defecto        |
| -------------- | -------------------------------------------------- | ------------------------ |
| `APP_NAME`     | Nombre mostrado en la API y en OpenAPI             | `SATADE API`             |
| `APP_VERSION`  | Versión de la API                                  | `0.1.0`                  |
| `ENVIRONMENT`  | Entorno de ejecución                               | `development`            |
| `DEBUG`        | Modo depuración de FastAPI                         | `false`                  |
| `API_PREFIX`   | Prefijo común de las rutas                         | `/api`                   |
| `CORS_ORIGINS` | Orígenes autorizados, separados por comas          | `http://localhost:4200`  |
| `DATABASE_URL` | URL de conexión a PostgreSQL                       | *(sin valor)*            |

`DATABASE_URL` no tiene valor por defecto a propósito: así no hay credenciales
en el código y la aplicación puede arrancar y probarse sin base de datos. Si
algún componente intenta acceder a la base de datos sin esa variable, falla con
un mensaje explícito.

### Base de datos

El backend **no** crea el rol ni la base de datos. Prepárelos una vez en su
PostgreSQL local:

```sql
CREATE ROLE satade_user WITH LOGIN PASSWORD 'su_contrasena';
CREATE DATABASE satade OWNER satade_user;
```

Y refleje esos datos en `DATABASE_URL`:

```text
DATABASE_URL=postgresql+psycopg://satade_user:su_contrasena@localhost:5432/satade
```

## Ejecución

```bash
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

| Recurso              | URL                            |
| -------------------- | ------------------------------ |
| Endpoint de salud    | http://localhost:8000/api/health |
| Documentación Swagger| http://localhost:8000/docs     |
| Esquema OpenAPI      | http://localhost:8000/openapi.json |

Respuesta de `GET /api/health`:

```json
{
  "status": "ok",
  "service": "SATADE API",
  "version": "0.1.0",
  "environment": "development"
}
```

Este endpoint no consulta la base de datos: responde `200` aunque PostgreSQL no
esté disponible.

## Pruebas

```bash
source .venv/bin/activate
pytest
```

La mayoría de las pruebas no necesitan PostgreSQL. Cubren el endpoint de
salud, la política de CORS (origen autorizado y origen rechazado), el parseo de
`CORS_ORIGINS`, el fallo explícito cuando falta `DATABASE_URL`, la estructura de
los modelos (tablas, claves foráneas, unicidad, CHECK, índices y enumeraciones)
y los esquemas Pydantic.

Las pruebas de `tests/test_restricciones_db.py` comprueban que PostgreSQL
rechace de verdad los datos inválidos. Se omiten salvo que se indique una base
de datos **vacía y desechable**:

```bash
TEST_DATABASE_URL=postgresql+psycopg://usuario@localhost:5432/satade_test pytest
```

Esa base se crea y se destruye por completo en cada ejecución (`create_all` /
`drop_all`), así que nunca debe apuntar a una base con datos.

## Modelo de datos

18 tablas. Lenguaje del dominio en español, igual que el frontend.

### Usuarios y estudiantes

| Tabla | Contenido | Puntos clave |
| --- | --- | --- |
| `usuarios` | Personal institucional | `correo` único; solo `hash_contrasena`, nunca la contraseña |
| `estudiantes` | Estudiantes en seguimiento | `matricula` única; FK a carrera, grupo y tutor |

### Catálogos

| Tabla | Contenido | Puntos clave |
| --- | --- | --- |
| `carreras` | Programas educativos | `clave` y `nombre` únicos |
| `grupos` | Grupos escolares (101, 102…) | `clave` única |
| `periodos_academicos` | Semestres | `clave` única; CHECK `fecha_fin > fecha_inicio` |
| `materias` | Asignaturas | `clave` única; carrera opcional (materias comunes) |
| `factores_riesgo` | Factores asociados a la deserción | Alimenta el reporte de factores |

### Académico

| Tabla | Contenido | Puntos clave |
| --- | --- | --- |
| `inscripciones` | Estudiante + materia + periodo | Único por la terna; `calificacion_final` 0–10 |
| `evaluaciones` | Evaluación de una materia en un periodo | Única por (materia, periodo, nombre) |
| `calificaciones` | Calificación de un estudiante | Única por (evaluación, inscripción); 0–10 |
| `asistencias` | Registro por sesión | Único por (inscripción, fecha) |

### Riesgo

| Tabla | Contenido | Puntos clave |
| --- | --- | --- |
| `versiones_reglas_riesgo` | Umbrales versionados | `version` única; `definicion` en JSONB |
| `evaluaciones_riesgo` | Fotografía histórica del riesgo | Indicadores congelados + versión de reglas; corrección auditada |
| `evaluacion_riesgo_factores` | Factores detectados | Único por (evaluación, factor) |

### Alertas e intervenciones

| Tabla | Contenido | Puntos clave |
| --- | --- | --- |
| `alertas` | Alerta temprana | `estado` actual; `evaluacion_riesgo_id` **único** (sin duplicados) |
| `alerta_historial_estados` | Transiciones de estado | CHECK: el estado debe cambiar realmente |
| `intervenciones` | Intervención asignada | Estudiante obligatorio, alerta opcional |
| `intervencion_seguimientos` | Notas de seguimiento | Una o varias por intervención |

### Valores permitidos (tipos ENUM de PostgreSQL)

| Tipo | Valores |
| --- | --- |
| `rol_usuario` | `administrador`, `coordinador`, `tutor`, `psicologo`, `trabajo_social` |
| `nivel_riesgo` | `bajo`, `medio`, `alto` |
| `estado_alerta` | `nueva`, `en_revision`, `intervencion_asignada`, `atendida`, `descartada` |
| `tipo_asistencia` | `presente`, `ausente`, `retardo`, `justificada` |
| `estado_inscripcion` | `en_curso`, `aprobada`, `reprobada`, `baja` |
| `tipo_intervencion` | `tutoria_academica`, `sesion_psicologia`, `apoyo_economico`, `comunicacion_tutores`, `canalizacion_trabajo_social`, `taller_habitos_estudio` |
| `estado_intervencion` | `programada`, `realizada`, `cancelada` |
| `resultado_intervencion` | `sin_determinar`, `mejoro`, `no_mejoro` |
| `nivel_impacto` | `bajo`, `medio`, `alto` |

Se almacenan los valores en minúsculas (`alto`), no los nombres de los miembros
de Python (`ALTO`), que es lo que consume el frontend.

### Qué no se almacena por ser derivable

| Dato | De dónde sale |
| --- | --- |
| Promedio del estudiante | `inscripciones.calificacion_final` / `calificaciones` |
| Porcentaje de asistencia | `asistencias` |
| Nivel de riesgo actual | Última fila de `evaluaciones_riesgo` del estudiante |
| Edad | `estudiantes.fecha_nacimiento` |
| Totales del dashboard | Agregados sobre `evaluaciones_riesgo` |
| Efectividad de intervenciones | Agregado de `intervenciones.resultado` |

La excepción deliberada son las **evaluaciones de riesgo**: conservan el
promedio, las materias reprobadas y el porcentaje de asistencia usados en el
cálculo, porque son una fotografía histórica que debe seguir siendo
reproducible aunque los datos académicos cambien después.

### Inmutabilidad de las evaluaciones de riesgo

- No tienen `actualizado_en`: no se editan.
- Una corrección exige los tres campos juntos — `corregida_en`,
  `corregida_por_id` y `motivo_correccion` — y así lo impone el CHECK
  `ck_evaluacion_riesgo_correccion`.
- La prohibición de reescribir el resto de los campos se aplicará en la capa de
  servicio; el esquema `EvaluacionRiesgoCorreccion` es la única vía de cambio y
  exige un motivo de al menos 10 caracteres.

### Reglas de riesgo provisionales (todavía sin motor)

Estas son las reglas vigentes del artículo. **No están implementadas**: este
bloque solo prepara su almacenamiento versionado. Prioridad al nivel alto
cuando los criterios se superponen.

| Nivel | Promedio | Materias reprobadas | Asistencia |
| --- | --- | --- | --- |
| Alto | < 7.0 | ≥ 2 | < 70 % |
| Medio | ≥ 7.0 y < 8.0 | 1 | ≥ 70 % y < 85 % |
| Bajo | ≥ 8.0 | 0 | ≥ 85 % |

Definición sugerida para la primera fila de `versiones_reglas_riesgo`
(`definicion`, JSONB):

```json
{
  "prioridad": ["alto", "medio", "bajo"],
  "niveles": {
    "alto":  { "promedio_menor_que": 7.0, "materias_reprobadas_min": 2, "asistencia_menor_que": 70 },
    "medio": { "promedio_entre": [7.0, 8.0], "materias_reprobadas": 1, "asistencia_entre": [70, 85] },
    "bajo":  { "promedio_min": 8.0, "materias_reprobadas": 0, "asistencia_min": 85 }
  },
  "combinacion": "cualquier_criterio"
}
```

Esa fila **no** se inserta todavía: sembrarla queda pendiente de aprobación.

## Migraciones

La primera migración, `d545b300ec26_esquema_inicial_de_satade.py`, crea las 18
tablas con sus claves foráneas, restricciones e índices y los 9 tipos ENUM. Se
generó con `--autogenerate`; el único ajuste manual es el borrado de los tipos
ENUM en `downgrade()`, que la autogeneración no incluye.

```bash
# Crear una revisión vacía
alembic revision -m "descripcion"

# Crear una revisión por autogeneración (requiere PostgreSQL accesible)
alembic revision --autogenerate -m "descripcion"

# Aplicar las migraciones (requiere PostgreSQL accesible)
alembic upgrade head

# Previsualizar el SQL sin conectarse
alembic upgrade head --sql
```

`alembic.ini` deja `sqlalchemy.url` vacío a propósito: `alembic/env.py` toma la
URL de `DATABASE_URL` a través de `app.core.config`. Los modelos se registran
importando `app.models`, cuyo `__init__.py` carga todas las tablas en
`Base.metadata`; para añadir un modelo nuevo basta exportarlo ahí.

---

## Decisiones de diseño

- **Configuración, aplicación y acceso a datos separados**: `app/core`,
  `app/main.py` + `app/api`, y `app/db`.
- **Sin credenciales en el código**: todo proviene del entorno.
- **Nada de base de datos al importar**: el motor y la factoría de sesiones se
  crean de forma diferida (`get_engine`, `get_session_factory`), cacheadas con
  `lru_cache`. Importar `app.main` no abre conexiones.
- **CORS restringido**: solo los orígenes declarados en `CORS_ORIGINS`; no se
  usa `allow_origins=["*"]`.
- **`app` como fábrica**: `create_app()` permite construir instancias aisladas
  en las pruebas.

## Alcance

Implementado: infraestructura (bloque 1) y modelo de datos con su migración
(bloque 2).

Pendiente para bloques posteriores: autenticación y JWT, autorización por rol,
endpoints CRUD, motor de reglas y generación automática de alertas, reportes y
exportaciones, predicción con aprendizaje automático e integraciones SIS/LMS.
