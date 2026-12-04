# SATADE API (backend)

API REST de SATADE: identificación de estudiantes con riesgo de abandono escolar y seguimiento de intervenciones. Construida con NestJS 12 y TypeScript en modo estricto.

> Estado: base técnica, persistencia con PostgreSQL + Prisma 7 (5 migraciones y seed de desarrollo), autenticación JWT con Argon2id, autorización por roles, gestión de estudiantes, información académica (periodos, inscripciones, calificaciones, asistencias e historial) y **seguimiento**: alertas, intervenciones, dashboard y reportes con exportación CSV. El frontend Angular (`../frontsatade`) consume toda la API; no quedan datos simulados.
>
> Guía completa de instalación, despliegue y limitaciones: [`../README.md`](../README.md).
>
> El backend anterior (FastAPI) se conserva sin cambios en [`../backend-legacy/`](../backend-legacy/).

## Requisitos

- **Node.js 24 LTS (≥ 24.9)**. Está fijado en `.nvmrc` y en `engines`; `.npmrc` activa `engine-strict`, así que `npm install` falla con versiones anteriores.
  - Motivo: NestJS 12 se distribuye solo como ESM, y algunos paquetes del ecosistema (p. ej. `@nestjs/throttler`) siguen en CommonJS. Jest solo puede cargar esa combinación desde Node 24.9.
- npm 11 (incluido con Node 24).

- PostgreSQL 16 (o compatible).

```bash
nvm use                              # lee .nvmrc
npm install                          # tambien genera el cliente de Prisma (postinstall)
bash scripts/db-setup-local.sh       # una sola vez: rol "satade", bases satade y satade_test, y .env
npm run db:migrate                   # aplica las migraciones a la base de desarrollo
npm run db:seed                      # datos ficticios de desarrollo
```

`scripts/db-setup-local.sh` usa `sudo -u postgres`. No borra ni modifica bases o roles existentes, genera una contraseña aleatoria y la guarda solo en `.env` (permisos 600). Sin el script, copie `.env.example` a `.env` y defina `DATABASE_URL` y `TEST_DATABASE_URL`.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run start:dev` | Servidor en modo desarrollo con recarga automática |
| `npm run start` | Servidor sin recarga |
| `npm run build` | Compila a `dist/` |
| `npm run start:prod` | Ejecuta la compilación (`node dist/main.js`) |
| `npm run typecheck` | Verificación de tipos de `src/` y `test/` sin emitir |
| `npm test` | Pruebas unitarias (`src/**/*.spec.ts`) |
| `npm run test:e2e` | Pruebas de extremo a extremo (`test/**/*.e2e-spec.ts`) |
| `npm run test:db` | Pruebas de integración contra PostgreSQL (`test/database/**/*.db-spec.ts`); usan solo `TEST_DATABASE_URL` (ver [Pruebas](#pruebas)) |
| `npm run test:cov` | Pruebas unitarias con cobertura |
| `npm run format` | Formatea el código con Prettier |
| `npm run prisma:generate` | Regenera el cliente de Prisma en `src/generated/prisma` |
| `npm run db:migrate` | `prisma migrate dev`: aplica migraciones pendientes o crea una nueva tras cambiar el esquema |
| `npm run db:deploy` | `prisma migrate deploy`: aplica migraciones sin crear nuevas (producción/CI) |
| `npm run db:status` | Estado de las migraciones |
| `npm run db:seed` | Carga los datos ficticios de desarrollo (idempotente) |
| `npm run usuarios:contrasena -- <correo>` | Establece o restablece la contraseña de una cuenta (interactivo) |
| `npm run usuarios:crear -- --nombre "…" --correo … --rol …` | Crea una cuenta con su contraseña inicial (interactivo) |

## URLs (con `PORT=3000`)

- Salud: <http://localhost:3000/api/v1/health>
- Swagger UI: <http://localhost:3000/api/docs>
- OpenAPI (JSON): <http://localhost:3000/api/docs-json>

```json
GET /api/v1/health
{ "status": "ok", "service": "SATADE API", "version": "1.0.0", "environment": "development" }
```

## Variables de entorno

Ver [`.env.example`](.env.example). Todas son opcionales y se validan al arrancar (`src/config/env.validation.ts`). Si alguna es incorrecta, la aplicación no inicia y lista todos los problemas.

| Variable | Por defecto | Descripción |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` o `production` |
| `PORT` | `3000` | Puerto HTTP |
| `CORS_ORIGINS` | `http://localhost:4200` | Orígenes permitidos, separados por comas (no se admite `*`) |
| `THROTTLE_TTL_MS` | `60000` | Ventana del límite de solicitudes (ms) |
| `THROTTLE_LIMIT` | `100` | Solicitudes permitidas por IP en la ventana |
| `SWAGGER_ENABLED` | `true` (`false` en producción) | Publica `/api/docs` |
| `DATABASE_URL` | — (obligatoria salvo en pruebas) | `postgresql://usuario:clave@host:5432/satade?schema=public` |
| `TEST_DATABASE_URL` | — | Base desechable para `test:db`; su nombre debe terminar en `_test`. Con `NODE_ENV=test` la API usa esta y nunca `DATABASE_URL` |
| `JWT_SECRET` | — (obligatoria en todos los entornos) | Clave HS256, mínimo 32 caracteres. Generar con `openssl rand -base64 48`. Se rechaza el valor de ejemplo |
| `JWT_EXPIRES_IN` | `8h` | Vigencia del token: `90s`, `30m`, `8h`, `1d` o segundos; entre 1 min y 24 h |
| `AUTH_LOGIN_LIMIT` | `5` | Intentos de login por IP dentro de la ventana |
| `AUTH_LOGIN_TTL_MS` | `60000` | Ventana del límite de login (ms); al superarse, la IP queda bloqueada durante esa ventana |

## Base de datos

- **Prisma 7.10.1** (fijado exacto: la etiqueta `latest` de npm apunta a Prisma 8 RC). Configuración en `prisma.config.ts`; el esquema no contiene `url`.
- Cliente generado con el generador `prisma-client` (ESM) en `src/generated/prisma/` (no se versiona). Se conecta con el adaptador `@prisma/adapter-pg`, obligatorio en Prisma 7.
- `PrismaService` (módulo global `DatabaseModule`) conecta de forma diferida: la API arranca aunque la base no esté disponible.
- Usa la función preview `partialIndexes` para dos reglas: una sola asignación de tutor vigente por estudiante y una sola versión de reglas activa.
- Restricciones CHECK y triggers escritos a mano dentro de las migraciones (`prisma/migrations/*/migration.sql`). Prisma no los representa en el esquema y no los elimina en migraciones posteriores. Para añadir otros: `npx prisma migrate dev --create-only`, editar el SQL y aplicarlo.
- Ninguna relación borra en cascada (`onDelete: Restrict`). Estudiantes, usuarios y catálogos se desactivan con `activo = false`.

### Reglas del modelo que garantiza la base de datos

| Regla | Mecanismo |
|---|---|
| Cada materia pertenece a una carrera; clave y nombre únicos dentro de la carrera | `NOT NULL` + FK + índices únicos `(carrera_id, clave)` y `(carrera_id, nombre)` |
| Un estudiante solo se inscribe en materias de su carrera | trigger `inscripciones_misma_carrera_trg` |
| Una materia con inscripciones no cambia de carrera | trigger `materias_carrera_inmutable_trg` |
| Alerta `AUTOMATICA`: evaluación obligatoria; sin registrador ni fuente de detección | CHECK `alertas_origen_automatica_chk` |
| Alerta `MANUAL`: registrador y fuente de detección obligatorios; evaluación opcional | CHECK `alertas_origen_manual_chk` |
| La evaluación de una alerta es del mismo estudiante | FK compuesta `(evaluacion_id, estudiante_id)` |
| La alerta de una intervención es del mismo estudiante | trigger `intervenciones_alerta_estudiante_trg` |
| Resultado (`MEJORO`, `SIN_CAMBIOS`, `EMPEORO`, `NO_DETERMINADO`) solo con estado `REALIZADA`; nunca por defecto | CHECK `intervenciones_resultado_chk` |
| `fecha_realizada` si y solo si el estado es `REALIZADA` | CHECK `intervenciones_realizada_chk` |
| Exactamente un responsable de intervención (usuario o externo) | CHECK `intervenciones_un_responsable_chk` |
| El tutor es un usuario activo con rol `TUTOR` | triggers `*_tutor_rol_trg` |
| Solo `ADMINISTRADOR` o `COORDINADOR` asignan tutores | trigger `asignaciones_tutor_asignador_rol_trg` |
| Un tutor con estudiantes no pierde el rol ni se desactiva | trigger `usuarios_tutor_con_estudiantes_trg` |
| Una sola asignación de tutor vigente por estudiante; una sola versión de reglas activa | índices únicos parciales |
| Un estudiante inactivo no tiene tutor | CHECK `estudiantes_inactivo_sin_tutor_chk` |
| Solo un estudiante activo tiene asignación vigente; no se da de baja con asignación vigente | triggers `asignaciones_tutor_estudiante_activo_trg` y `estudiantes_baja_sin_asignacion_trg` |
| No se cambia la carrera de un estudiante con inscripciones de otra carrera | trigger `estudiantes_cambio_carrera_trg` |
| Periodos: estado inicial `PLANIFICADO`/`EN_CURSO`; transiciones solo hacia adelante | trigger `periodos_academicos_estado_trg` |
| Las fechas de un periodo no dejan asistencias fuera | trigger `periodos_academicos_fechas_trg` |
| Inscripción nueva: periodo abierto, estudiante activo, materia activa, estado `INSCRITA`/`CURSANDO` | trigger `inscripciones_nueva_trg` |
| `fecha_baja` si y solo si la inscripción está en `BAJA` | CHECK `inscripciones_fecha_baja_chk` |
| Calificación y asistencia nuevas solo en inscripción `CURSANDO`, periodo `EN_CURSO` y estudiante activo | triggers `calificaciones_nueva_trg`, `asistencias_nueva_trg` |
| `0 ≤ valor ≤ valor_maximo`, `valor_maximo > 0`, `0 < ponderacion ≤ 100` | CHECK `calificaciones_*_chk` |
| Asistencia dentro de las fechas de su periodo; una por (inscripción, fecha, sesión) | trigger `asistencias_fecha_en_periodo_trg` + índice único |
| Historiales académicos de solo inserción | triggers `*_historial*_inmutable_trg` |

### Revertir una migración

Prisma Migrate no genera migraciones *down*. Cada migración que necesita reversión tiene su script en `prisma/rollback/<migración>.down.sql`. El script se ejecuta en una sola transacción y **aborta sin cambios** si hay datos que el modelo anterior no puede representar (por ejemplo, alertas manuales o intervenciones `EN_PROCESO`), indicando qué decidir.

```bash
pg_dump -Fc "$DATABASE_URL" > respaldo.dump                       # 1. respaldo
npx prisma db execute --file prisma/rollback/20261130180000_consolidacion_modelo.down.sql   # 2. revertir la base
# 3. volver al schema.prisma anterior y retirar la carpeta de la migración
#    (si no, `migrate deploy` la vuelve a aplicar)
npx prisma migrate status                                          # 4. comprobar
```

El script elimina su propio registro de `_prisma_migrations`.
- Los usuarios del seed tienen un hash bloqueado (`!bloqueado-sin-contrasena`) y no pueden iniciar sesión.

## Autenticación y autorización

### Endpoints

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `POST /api/v1/auth/login` | público (máx. 5 intentos/min por IP) | `{ correo, contrasena }` → token |
| `GET /api/v1/auth/profile` | cualquier usuario autenticado | datos del usuario actual |
| `GET /api/v1/usuarios` | `ADMINISTRADOR` | lista de usuarios (sin hashes) |
| `/api/v1/estudiantes/**` y `/api/v1/catalogos/**` | según la tabla de la sección *Gestión de estudiantes* | el tutor ve únicamente sus estudiantes |
| `/api/v1/alertas/**`, `/api/v1/intervenciones/**`, `/api/v1/dashboard`, `/api/v1/reportes/**` | según la sección *Seguimiento* | el tutor ve únicamente datos de sus estudiantes activos |
| `GET /api/v1/health` | público | estado del servicio |

Respuesta de login:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs…",
  "tokenType": "Bearer",
  "expiresIn": 28800,
  "usuario": { "id": 2, "nombre": "Carmen Ibarra Solís", "correo": "coordinacion@universidad.example", "rol": "COORDINADOR", "iniciales": "CI" }
}
```

`GET /auth/profile` devuelve el objeto `usuario` anterior. Las peticiones protegidas usan la cabecera `Authorization: Bearer <accessToken>`.

### Reglas

- **Autenticación obligatoria por defecto**: guard global `JwtAuthGuard`; solo las rutas con `@Public()` son públicas (login y health).
- **JWT**: HS256, emisor `satade-api`, audiencia `satade-web`. El token contiene únicamente el id del usuario (`sub`).
- **En cada petición** se consulta la base de datos. Se rechaza el token si el usuario no existe, está desactivado o cambió su contraseña después de emitirse el token (`credenciales_actualizadas_en`). El rol se toma siempre de la base de datos, no del token.
- **Errores sin filtración de información**:
  - Todo fallo de login responde `401 Credenciales inválidas`: contraseña incorrecta, correo inexistente, usuario desactivado o cuenta sin contraseña.
  - Para que el tiempo de respuesta no delate si el correo existe, también se verifica contra un hash ficticio cuando no hay hash real.
  - Todo fallo de token responde `401 Sesión inválida o expirada`; la falta de permisos responde `403`.
- **Roles** (`@Roles()` + guard global `RolesGuard`):

| Rol | Permisos actuales |
|---|---|
| `ADMINISTRADOR` | administración de usuarios (`/usuarios`); gestión de estudiantes y datos académicos; correcciones administrativas; seguimiento de todos los estudiantes |
| `COORDINADOR` | gestión de estudiantes y datos académicos; seguimiento de todos los estudiantes; sin administración de usuarios |
| `TUTOR` | consulta de sus estudiantes activos; registra alertas e intervenciones solo de ellos; dashboard y reportes limitados a ellos |

- **Autorización a nivel de datos**: `EstudiantesService.alcance()` añade el filtro del rol a la propia consulta de Prisma. Un estudiante fuera del alcance responde `404`, igual que uno inexistente.
- **Contraseñas**: Argon2id (m=64 MiB, t=3, p=4). Si cambian los parámetros, el hash se actualiza en el siguiente login. Política: entre 12 y 128 caracteres, no formada solo por espacios y sin contener el usuario del correo.
- Los logs nunca incluyen contraseñas, tokens ni correos de intentos fallidos (solo el id interno).

### Cuentas iniciales

No existen contraseñas por defecto. Las cuentas del seed tienen un hash bloqueado y **no pueden iniciar sesión** hasta que alguien con acceso al servidor les asigne una contraseña:

```bash
# Habilitar una cuenta existente (o restablecer su contraseña):
npm run usuarios:contrasena -- coordinacion@universidad.example

# Crear la primera cuenta de administración en una instalación nueva:
npm run usuarios:crear -- --nombre "Nombre Apellido" --correo admin@universidad.mx --rol ADMINISTRADOR

# En producción, tras `npm run build`:
node dist/cli/usuarios.js contrasena <correo>
```

- La contraseña se pide **en la terminal, oculta y dos veces**. Nunca se acepta como argumento, variable de entorno ni por tubería, para que no quede en el historial ni en la lista de procesos.
- Se guarda solo el hash. Al establecerla se registra la fecha del cambio, lo que invalida los tokens emitidos antes.
- Tras crear al primer administrador, el resto de cuentas se habilitan igual (o, en un bloque futuro, desde la API).

### Sin refresh tokens (decisión)

Por ahora solo hay access tokens, de 8 h por defecto (una jornada). Cada petición verifica en la base de datos el estado del usuario, por lo que desactivar una cuenta o cambiar su contraseña corta el acceso de inmediato. Los refresh tokens se justificarían si se necesitan sesiones largas con access tokens cortos (p. ej. 15 min); exigirían almacenarlos de forma revocable (tabla y rotación) y una cookie `HttpOnly`. Queda como decisión pendiente.

## Gestión de estudiantes

### Endpoints

Todos exigen JWT; ninguno es público.

| Método y ruta | Roles | Descripción |
|---|---|---|
| `GET /api/v1/estudiantes` | ADMIN, COORD, TUTOR | Lista paginada con filtros |
| `GET /api/v1/estudiantes/:id` | ADMIN, COORD, TUTOR | Perfil con historial de tutores |
| `POST /api/v1/estudiantes` | ADMIN, COORD | Registro (201) |
| `PATCH /api/v1/estudiantes/:id` | ADMIN, COORD | Edición parcial de un estudiante activo |
| `DELETE /api/v1/estudiantes/:id` | ADMIN, COORD | Baja lógica (200 con el perfil actualizado) |
| `POST /api/v1/estudiantes/:id/reactivar` | ADMIN, COORD | Reactiva a un estudiante dado de baja, sin tutor |
| `PUT /api/v1/estudiantes/:id/tutor` | ADMIN, COORD | Asigna, cambia o quita (`null`) el tutor |
| `GET /api/v1/catalogos/carreras` | ADMIN, COORD, TUTOR | Carreras activas `[{ id, nombre }]` |
| `GET /api/v1/catalogos/grupos?carreraId=` | ADMIN, COORD, TUTOR | Grupos con estudiantes activos (del alcance del usuario) `["101", …]` |
| `GET /api/v1/catalogos/tutores` | ADMIN, COORD | Tutores activos `[{ id, nombre, correo }]` |
| `GET /api/v1/catalogos/materias?carreraId=` | ADMIN, COORD, TUTOR | Materias activas `[{ id, clave, nombre, carreraId }]` |

`:id` debe ser un entero positivo escrito solo con dígitos (`"1e3"`, `"01"`, `"-1"` → 400).

### Cuerpo de `POST` / `PATCH`

| Campo | Tipo | `POST` | `PATCH` | Reglas |
|---|---|---|---|---|
| `matricula` | string | obligatorio | opcional | Letras, dígitos y guiones (≤ 20). Se guarda en mayúsculas. Única (409) |
| `nombre` | string | obligatorio | opcional | 3 a 150 caracteres |
| `carreraId` | entero | obligatorio | opcional | Carrera existente y activa (400) |
| `grupo` | string | obligatorio | opcional | Texto libre (≤ 20), se guarda en mayúsculas. No hay catálogo de grupos ni relación grupo–carrera en el modelo |
| `tutorId` | entero | opcional | — | Usuario existente, activo y con rol `TUTOR` (400). En edición se usa `PUT …/tutor` |
| `correoInstitucional` | string \| null | opcional | opcional (`null` borra) | Correo válido, se guarda en minúsculas. Único (409) |
| `telefono` | string \| null | opcional | opcional (`null` borra) | 7 a 20 caracteres: dígitos, espacios, `+ ( ) -` |
| `fechaNacimiento` | `AAAA-MM-DD` \| null | opcional | opcional (`null` borra) | Fecha válida, no futura |
| `semestreActual` | entero \| null | opcional | opcional (`null` borra) | 1 a 20 |
| `fotoUrl` | string \| null | opcional | opcional (`null` borra) | URL `http(s)` (≤ 500) |

Cualquier otra propiedad responde 400: `promedio`, `asistencia`, `nivelRiesgo`, `activo`, `tutorId` en `PATCH`, nombres de carrera o tutor, etc.

`PUT /:id/tutor` recibe `{ "tutorId": 4 | null, "motivo"?: "…" }`. Cierra la asignación vigente y abre la nueva en una sola transacción. Si el tutor no cambia, no registra nada.

### Listado: filtros y paginación

`GET /api/v1/estudiantes?page=1&limit=10&q=fuentes&carreraId=1&grupo=101&tutorId=3&estado=activos`

| Parámetro | Por defecto | Notas |
|---|---|---|
| `page` | 1 | entero ≥ 1 |
| `limit` | 10 | 1 a 100 (nunca se devuelven todos los registros) |
| `q` | — | busca en nombre o matrícula, sin distinguir mayúsculas (sí distingue acentos) |
| `carreraId`, `grupo` | — | filtros exactos |
| `tutorId` | — | solo ADMIN y COORD; un TUTOR que lo envíe recibe 403 |
| `estado` | `activos` | `activos` \| `inactivos` \| `todos`; solo ADMIN y COORD (TUTOR → 403) |

Orden: nombre ascendente. Respuesta:

```json
{
  "data": [
    {
      "id": 1, "matricula": "S26000001", "nombre": "Daniela Fuentes Arriaga", "grupo": "101", "activo": true,
      "carrera": { "id": 1, "nombre": "Ingeniería eléctrica" },
      "tutor": { "id": 3, "nombre": "Laura Méndez Ortiz" },
      "riesgoActual": { "nivel": "BAJO", "fechaEvaluacion": "2026-03-16T12:00:00.000Z" }
    }
  ],
  "meta": { "total": 4, "page": 1, "limit": 10, "totalPages": 1 }
}
```

`GET /:id` añade `correoInstitucional`, `telefono`, `fechaNacimiento` (`AAAA-MM-DD`), `semestreActual`, `fotoUrl`, `creadoEn`, `actualizadoEn` y `asignaciones` (historial de tutores: `tutor`, `asignadoPor`, `fechaInicio`, `fechaFin`, `motivo`, del más reciente al más antiguo).

`riesgoActual` es el nivel de la **evaluación más reciente** registrada, o `null` si no hay ninguna.

### Reglas

- **Alcance:**
  - ADMINISTRADOR y COORDINADOR ven a todos los estudiantes, activos e inactivos (estos últimos por ID o con `estado`).
  - El TUTOR ve solo a sus estudiantes **activos** de los que es tutor actual. El filtro forma parte de la consulta Prisma, y un estudiante fuera de su alcance responde 404, igual que uno inexistente.
- **Baja lógica:**
  - Marca `activo = false` y **cierra la asignación de tutor vigente**, que queda en el historial con `fecha_fin`. Así el tutor pierde el acceso y puede desactivarse.
  - No borra nada: inscripciones, calificaciones, evaluaciones, alertas e intervenciones se conservan.
  - Un estudiante dado de baja no se edita ni recibe tutor (409) hasta reactivarlo.
- **Cambio de carrera:** se rechaza (409) si el estudiante tiene inscripciones de su carrera actual. Las inscripciones nunca se eliminan ni se reasignan automáticamente.
- **Concurrencia:**
  - Las escrituras sobre un estudiante bloquean su fila (`SELECT … FOR UPDATE`) dentro de una transacción.
  - La unicidad y las reglas anteriores también las garantiza PostgreSQL (CHECK y triggers). Si las viola una petición concurrente, se responde 409 sin exponer el mensaje original de la base, que puede contener datos personales.

## Información académica

Todo registro académico cuelga de una **inscripción** (estudiante + materia + periodo). Nada se borra: no hay `DELETE` y las relaciones son `RESTRICT`.

### Endpoints

| Método y ruta | Roles | Descripción |
|---|---|---|
| `GET /periodos?estado=` · `GET /periodos/:id` | todos | Lista (más recientes primero) y detalle con historial de estados |
| `POST /periodos` · `PATCH /periodos/:id` | ADMIN, COORD | Alta (`PLANIFICADO` o `EN_CURSO`) y edición de clave, nombre o fechas mientras esté abierto |
| `PATCH /periodos/:id/estado` | ADMIN, COORD | `{ estado, motivo? }` (motivo obligatorio para `CANCELADO`) |
| `GET /estudiantes/:id/inscripciones?periodoId=&estado=` | todos (TUTOR: sus estudiantes) | Inscripciones del estudiante |
| `POST /inscripciones` | ADMIN, COORD | `{ estudianteId, materiaId, periodoId }` |
| `GET /inscripciones/:id` | todos (alcance) | Detalle con historial de estados |
| `PATCH /inscripciones/:id/estado` | ADMIN, COORD | `{ estado, motivo? }` |
| `GET` · `POST /inscripciones/:id/calificaciones` | GET: todos (alcance); POST: ADMIN, COORD | Calificaciones de la inscripción |
| `GET` · `PATCH /calificaciones/:id` | GET: todos (alcance); PATCH: ADMIN, COORD | Detalle con historial; edición con `motivo` |
| `GET /inscripciones/:id/asistencias?desde=&hasta=` · `POST …` | GET: todos (alcance); POST: ADMIN, COORD | Asistencias por sesión |
| `GET` · `PATCH /asistencias/:id` | GET: todos (alcance); PATCH: ADMIN, COORD | Detalle con historial; corrección con `motivo` |
| `GET /estudiantes/:id/historial-academico` | todos (alcance) | Periodos → materias → calificaciones y conteo de asistencias |
| `GET /estudiantes/:id/resumen-academico?periodoId=` | todos (alcance) | Conteos por periodo y materia; indicadores pendientes |

Todas las rutas llevan el prefijo `/api/v1`. **Alcance:** el TUTOR solo consulta datos de sus estudiantes activos asignados; un recurso ajeno responde 404, igual que uno inexistente. Nunca modifica datos (403).

### Reglas

- **Periodos:**
  - Transiciones: `PLANIFICADO → EN_CURSO → FINALIZADO`, y `PLANIFICADO`/`EN_CURSO → CANCELADO`. Los estados finales no se revierten.
  - Al pasar a `EN_CURSO`, las inscripciones `INSCRITA` pasan a `CURSANDO`, con su historial.
  - Al finalizar o cancelar **no** se modifica ninguna inscripción: su resultado no se inventa.
  - La clave es única sin distinguir mayúsculas, y cada institución define su nomenclatura (`clave` corta y `nombre` descriptivo).
- **Inscripciones:**
  - Requisitos: estudiante activo, materia activa **de su carrera** y periodo `PLANIFICADO` (queda `INSCRITA`) o `EN_CURSO` (queda `CURSANDO`). No se admiten duplicados.
  - Transiciones normales: `INSCRITA → CURSANDO | BAJA` y `CURSANDO → APROBADA | REPROBADA | BAJA`. `BAJA` exige motivo y registra `fechaBaja`.
  - Estudiante, materia y periodo no se editan: un error se corrige dando de baja la inscripción y creando otra.
  - `APROBADA`/`REPROBADA` se fijan manualmente, porque no hay una regla de aprobación definida.
- **Calificaciones:**
  - Cada evaluación se identifica por `(tipo, número)` y por un `nombre` único en la inscripción. Tipos: `PARCIAL`, `FINAL`, `EXTRAORDINARIO`, `PROYECTO`, `PRACTICA`, `OTRA`. No se asume un número fijo de parciales.
  - Se valida `0 ≤ valor ≤ valorMaximo`. La escala se define por evaluación (10 por defecto).
  - `ponderacion` (0 a 100) es opcional y no se exige que sume 100.
  - `fechaEvaluacion`, si se indica, debe estar dentro del periodo y no ser futura.
  - Una evaluación repetida responde **409**, nunca se sobrescribe.
- **Asistencias:**
  - Una por `(inscripción, fecha, numeroSesion)`, con hora opcional. La fecha debe estar dentro del periodo y no ser futura.
  - `PRESENTE`, `AUSENTE`, `RETARDO` y `JUSTIFICADA` se guardan tal cual: no se convierten unas en otras.
- **Registros nuevos:** solo en inscripciones `CURSANDO` de un periodo `EN_CURSO` y de un estudiante activo, para todos los roles (también lo exige la base).
- **Ediciones** (`PATCH` de calificación o asistencia y cambios de estado de inscripción):
  - Exigen `motivo` y guardan en un **historial inmutable** quién, cuándo y qué cambió (`cambios: { campo: { antes, despues } }`).
  - Si la inscripción o el periodo ya están cerrados, o el cambio de estado no es una transición normal, es una **corrección administrativa**: solo la puede hacer el **ADMINISTRADOR**, y queda marcada `correccionAdministrativa: true`.
- **Indicadores:**
  - No hay fórmula aprobada para el promedio ni criterio de asistencia, y no existe un plan de evaluación por materia. Por eso `promedio`, `porcentajeAsistencia` y `evaluacionesPendientes` se devuelven en `null`.
  - Se devuelven los datos capturados y conteos (`sesionesRegistradas`, número de asistencias por estado, `evaluacionesRegistradas`, `ponderacionRegistrada` = suma de las ponderaciones capturadas).
  - Nada calculado se almacena.

### Contratos (ejemplos)

`POST /inscripciones/:id/calificaciones`

```json
{ "tipo": "PROYECTO", "numero": 1, "nombre": "Proyecto integrador", "valor": 85, "valorMaximo": 100, "ponderacion": 40, "fechaEvaluacion": "2027-03-15", "observaciones": "Entrega final" }
```

Respuesta (también `GET /calificaciones/:id`):

```json
{
  "id": 12, "inscripcionId": 5, "tipo": "PROYECTO", "numero": 1, "nombre": "Proyecto integrador",
  "valor": 85, "valorMaximo": 100, "ponderacion": 40, "fechaEvaluacion": "2027-03-15", "observaciones": "Entrega final",
  "registradoPor": { "id": 2, "nombre": "Carmen Ibarra Solís" }, "creadoEn": "…", "actualizadoEn": "…", "ediciones": 1,
  "historial": [{ "cambios": { "valor": { "antes": 80, "despues": 85 } }, "motivo": "Revisión", "correccionAdministrativa": false, "cambiadoPor": { "id": 2, "nombre": "…" }, "fecha": "…" }]
}
```

`PATCH /calificaciones/:id` → `{ "valor": 9, "motivo": "Revisión de examen" }` (tipo y número no se editan).

`POST /inscripciones/:id/asistencias` → `{ "fecha": "2027-03-15", "numeroSesion": 2, "horaInicio": "12:00", "estado": "RETARDO", "observaciones": "…" }`.

`PATCH /asistencias/:id` → `{ "estado": "JUSTIFICADA", "motivo": "Justificante médico" }` (fecha y sesión no se editan).

`GET /estudiantes/:id/resumen-academico`:

```json
{
  "estudiante": { "id": 1, "matricula": "S26000001", "nombre": "…", "carrera": { "id": 1, "nombre": "…" } },
  "indicadores": { "promedio": null, "porcentajeAsistencia": null, "evaluacionesPendientes": null, "nota": "Pendientes de definición institucional…" },
  "periodos": [{
    "periodo": { "id": 2, "clave": "2026-1", "nombre": "…", "estado": "FINALIZADO", "fechaInicio": "2026-02-02", "fechaFin": "2026-06-12" },
    "inscripcionesPorEstado": { "INSCRITA": 0, "CURSANDO": 2, "APROBADA": 0, "REPROBADA": 0, "BAJA": 0 },
    "materias": [{ "inscripcionId": 1, "materia": { "id": 1, "clave": "MAT-101", "nombre": "Cálculo diferencial" }, "estado": "CURSANDO",
      "evaluacionesRegistradas": 1, "ponderacionRegistrada": null,
      "asistencias": { "sesionesRegistradas": 10, "PRESENTE": 10, "AUSENTE": 0, "RETARDO": 0, "JUSTIFICADA": 0 },
      "indicadores": { "promedio": null, "porcentajeAsistencia": null, "evaluacionesPendientes": null, "nota": "…" } }]
  }]
}
```

## Seguimiento: alertas, intervenciones, dashboard y reportes

Todas las rutas llevan el prefijo `/api/v1`, exigen JWT y admiten a los tres roles. **Alcance:** ADMINISTRADOR y COORDINADOR ven todo; el TUTOR solo los registros de sus estudiantes **activos** asignados. Un recurso fuera de alcance responde 404, igual que uno inexistente. El filtro forma parte de la consulta Prisma (`alcanceAlerta`, `alcanceIntervencion`).

### Endpoints

| Método y ruta | Descripción |
|---|---|
| `GET /alertas?q=&carreraId=&grupo=&estudianteId=&nivel=&estado=&origen=&page=&limit=` | Lista paginada, de la más reciente a la más antigua. `q` busca en nombre o matrícula del estudiante |
| `GET /alertas/:id` | Detalle: historial de estados (con quién y cuándo), evaluación de riesgo con indicadores (si la hay) e intervenciones ligadas |
| `POST /alertas` | Alta **manual**: `{ estudianteId, nivel, motivo, fuenteDeteccion, evaluacionId? }` → 201 `ABIERTA` |
| `PATCH /alertas/:id/estado` | `{ estado, comentario? }`; se registra en el historial |
| `GET /intervenciones?q=&estudianteId=&alertaId=&tipoId=&carreraId=&grupo=&estado=&resultado=&desde=&hasta=&page=&limit=` | Lista paginada (`desde`/`hasta` sobre la fecha programada; `desde > hasta` → 400) |
| `GET /intervenciones/:id` | Detalle con notas de seguimiento |
| `POST /intervenciones` | `{ estudianteId, tipoId, fechaProgramada, responsableId \| responsableExterno, alertaId?, descripcion? }` → 201 `PROGRAMADA` |
| `PATCH /intervenciones/:id` | Edita tipo, fecha programada, responsable o descripción (solo `PROGRAMADA` o `EN_PROCESO`) |
| `PATCH /intervenciones/:id/estado` | `{ estado, fechaRealizada?, resultado?, comentario? }` |
| `POST /intervenciones/:id/seguimientos` | Nota de seguimiento `{ descripcion, fecha? }` |
| `GET /dashboard` | Estudiantes activos por nivel de riesgo actual, alertas por estado y 5 recientes activas, intervenciones por estado y próximas, 5 carreras con más riesgo alto/medio |
| `GET /reportes?carreraId=&grupo=` | Distribución de riesgo, alertas por periodo académico, bajas por carrera, factores (indicadores), fuentes de alertas manuales y efectividad por tipo de intervención |
| `GET /reportes/exportar?carreraId=&grupo=` | CSV (`text/csv; charset=utf-8`, BOM, CRLF), una fila por estudiante del alcance |
| `GET /catalogos/tipos-intervencion` | Tipos activos `[{ id, nombre }]` |
| `GET /catalogos/responsables` | Usuarios activos `[{ id, nombre, rol }]` (sin correo) |

No existe `DELETE` de alertas ni de intervenciones: una alerta se descarta y una intervención se cancela, y ambas conservan su historial.

### Reglas

- **Alertas:**
  - La API solo crea alertas `MANUAL`, con el usuario de la sesión como registrador y una entrada inicial en el historial ("Alerta registrada manualmente"). Las alertas `AUTOMATICA` existentes se consultan, pero **no hay motor que las genere** (ver decisiones pendientes).
  - Solo para estudiantes activos (409). `evaluacionId`, si se indica, debe ser del mismo estudiante (400).
  - Estados `ABIERTA`, `EN_SEGUIMIENTO`, `CERRADA`, `DESCARTADA`. Se permite cualquier cambio a un estado distinto (el mismo → 409) y cada uno queda en el historial con usuario, fecha y comentario.
- **Intervenciones:**
  - Siempre empiezan `PROGRAMADA`. Exactamente un responsable: usuario activo **o** responsable externo (400). Tipo activo. Estudiante activo. La alerta, si se indica, debe ser del mismo estudiante (400).
  - Transiciones: `PROGRAMADA → EN_PROCESO | REALIZADA | CANCELADA`, `EN_PROCESO → REALIZADA | CANCELADA`. `REALIZADA` y `CANCELADA` son finales (409).
  - `REALIZADA` exige `fechaRealizada` (no futura). `resultado` (`MEJORO`, `SIN_CAMBIOS`, `EMPEORO`, `NO_DETERMINADO`) solo con `REALIZADA`; en una realizada se pueden corregir fecha y resultado.
  - Cada edición y cambio de estado genera una nota de seguimiento automática con el detalle ("Cambio de estado: Programada → En proceso…").
  - Ligar una intervención a una alerta **no** cambia el estado de la alerta.
- **Dashboard y reportes:**
  - El nivel de riesgo de un estudiante es el de su **evaluación más reciente** registrada; sin evaluación cuenta como "Sin evaluación".
  - "Bajas por carrera" cuenta estudiantes dados de baja en SATADE; el sistema no registra el motivo, por lo que **no** se presenta como tasa de deserción.
  - El CSV no incluye promedio ni asistencia (sin fórmula aprobada) ni correos, y neutraliza celdas que empiecen por `= + - @` (inyección de fórmulas).
- **Concurrencia:** los cambios bloquean la fila (`SELECT … FOR UPDATE`); las violaciones de CHECK, FK o unicidad de una petición concurrente responden 409 sin exponer el mensaje de la base.

### Decisiones pendientes (no implementadas como reglas aprobadas)

| Tema | Situación actual |
|---|---|
| Generación automática de alertas | No existe motor ni reglas aprobadas. Solo se consultan las alertas `AUTOMATICA` existentes (p. ej. del seed) |
| Modelo predictivo de riesgo | Previsto para una etapa posterior. Las evaluaciones de riesgo se registran fuera de la API |
| Transiciones de alertas | Libres entre estados distintos, con historial. Puede restringirse cuando se defina el flujo institucional |
| Efecto de una intervención sobre su alerta | Ninguno automático; el usuario cambia el estado de la alerta |
| Promedio y asistencia | Sin fórmula aprobada: no se calculan, no se exportan |

## Pruebas

| Suite | Comando | Base de datos |
|---|---|---|
| Unitarias | `npm test` | ninguna |
| Extremo a extremo (HTTP, validación, guards, Swagger) | `npm run test:e2e` | ninguna (Prisma simulado) |
| Integración con PostgreSQL | `npm run test:db` | `TEST_DATABASE_URL` (debe terminar en `_test`) |

`test:db` aplica las migraciones a la base de pruebas y **vacía sus tablas** antes de cada suite; nunca toca `DATABASE_URL`.

- `test/database/test-database-url.js` lee `.env` con `parseEnv` **sin cargarlo en `process.env`**: de `.env` solo toma `TEST_DATABASE_URL`, y una variable ya definida en el entorno tiene prioridad.
- Jest ejecuta con `NODE_ENV=test` (la API usa entonces `TEST_DATABASE_URL`). `test/jest.setup-env.js` fija `JWT_SECRET` aleatorio y `AUTH_LOGIN_LIMIT=1000`. Así los muchos logins de las pruebas no chocan con el límite de producción (`5`/min) del `.env`, que sigue intacto para la aplicación real.

## Estructura

```
src/
├── main.ts                 # Arranque: lee la configuración y escucha en PORT
├── app.module.ts           # Módulo raíz y proveedores globales (validación, throttler, errores, logs)
├── app.setup.ts            # Prefijo, Helmet, CORS, Swagger (compartido con las pruebas e2e)
├── config/
│   ├── configuration.ts    # Configuración tipada (registerAs 'app') y constantes públicas
│   ├── database.config.ts  # URL de la base según el entorno (registerAs 'database')
│   ├── auth.config.ts      # JWT y límites de login (registerAs 'auth')
│   └── env.validation.ts   # Validación de variables de entorno con class-validator
├── auth/                   # Login, perfil, estrategia JWT, Argon2id, política de contraseñas
├── usuarios/               # Consulta de usuarios (ADMINISTRADOR) y operaciones de cuentas del CLI
├── estudiantes/            # Gestión de estudiantes: CRUD con baja lógica, asignación de tutor, filtros
├── catalogos/              # Opciones para formularios: carreras, grupos, tutores, materias, tipos de intervención, responsables
├── academico/              # Periodos, inscripciones, calificaciones, asistencias, historial y resumen
├── alertas/                # Alertas: listado, detalle con historial, alta manual y cambios de estado
├── intervenciones/         # Intervenciones: CRUD sin borrado, estados (reglas.ts) y notas de seguimiento
├── dashboard/              # Indicadores de inicio según el alcance del usuario
├── reportes/               # Reportes agregados y exportación CSV (csv.ts, riesgo.ts)
├── cli/usuarios.ts         # CLI de cuentas: contraseñas iniciales y primer administrador
├── database/               # DatabaseModule (global), PrismaService y clasificación de errores de Prisma
├── generated/prisma/       # Cliente de Prisma generado (no versionado)
├── common/
│   ├── filters/            # AllExceptionsFilter: formato único de errores
│   ├── interceptors/       # LoggingInterceptor: método, ruta, estado y duración
│   ├── interfaces/         # ErrorResponse
│   ├── decorators/         # @Public(), @Roles(), @UsuarioActual(), @IdParam()
│   ├── dto/                # Paginación común
│   ├── pipes/              # ParseIdPipe (identificadores estrictos)
│   ├── transaccion.ts      # Transacciones con mapeo de errores de la base a 409
│   └── guards/             # JwtAuthGuard y RolesGuard (globales)
└── health/                 # Módulo de salud
prisma/
├── schema.prisma           # Esquema de datos
├── migrations/             # Migraciones SQL (versionadas)
├── rollback/               # Scripts de reversión documentados (*.down.sql)
└── seed.ts                 # Datos ficticios de desarrollo (idempotente)
prisma.config.ts            # Configuración de Prisma 7 (rutas, seed, URL)
scripts/db-setup-local.sh   # Alta del rol y las bases en PostgreSQL local
test/
├── *.e2e-spec.ts           # app, auth, estudiantes, academico, seguimiento
├── jest-e2e.config.js
├── jest-db.config.js       # Configuración de test:db (aplica migraciones a la base de pruebas)
├── database/               # Pruebas de integración con PostgreSQL
├── jest.setup-env.js       # Variables de entorno de las pruebas (JWT aleatorio, límite de login amplio)
└── jest.setup-esm.js       # Precarga de NestJS para Jest en modo ESM
```

## Convenciones

- **ESM**: los imports relativos llevan extensión `.js` (`import { X } from './x.js'`), aunque el archivo fuente sea `.ts`.
- **Prefijo global** `api/v1`, definido en `src/config/configuration.ts` (`API_PREFIX`). Los controladores declaran solo su ruta (`@Controller('health')`).
- **Validación**: `ValidationPipe` global con `whitelist`, `forbidNonWhitelisted` y `transform`. Los DTO deben declarar todas sus propiedades con decoradores de class-validator; cualquier propiedad no declarada produce un 400.
- **Errores**: todas las respuestas de error tienen la forma:

  ```json
  {
    "statusCode": 404,
    "error": "Not Found",
    "message": "Estudiante no encontrado",
    "path": "/api/v1/estudiantes/10",
    "method": "GET",
    "timestamp": "2026-11-23T20:00:00.000Z"
  }
  ```

  Los errores no controlados devuelven un 500 con el mensaje genérico `Error interno del servidor`. El detalle solo queda en el log del servidor.
- **Respuestas correctas**: se devuelven tal cual las genera el controlador, sin envoltorio.
- **Configuración**: se inyecta con `@Inject(appConfig.KEY) config: AppConfig`. No se leen variables de `process.env` fuera de `src/config/`.
