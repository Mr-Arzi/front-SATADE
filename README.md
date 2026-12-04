# SATADE

Sistema de Alerta Temprana de Abandono y Deserción Escolar: registro de estudiantes y de su información académica, alertas de riesgo, intervenciones con seguimiento, dashboard y reportes.

| Carpeta | Contenido |
|---|---|
| [`backend/`](backend/) | API REST: NestJS 12, Prisma 7 y PostgreSQL. Referencia completa de endpoints y reglas en [`backend/README.md`](backend/README.md) |
| [`frontsatade/`](frontsatade/) | Aplicación web: Angular 20. Detalles en [`frontsatade/README.md`](frontsatade/README.md) |
| [`backend-legacy/`](backend-legacy/) | Backend anterior (FastAPI). Ya no se usa; se conserva como referencia |

## 0. Obtener el código

El código vigente está en la rama **`develop`** (la rama `master` conserva una versión anterior hasta que se integre):

```bash
git clone -b develop https://github.com/Mr-Arzi/front-SATADE.git
cd front-SATADE
```

Si ya lo tenía clonado: `git fetch origin && git switch develop && git pull`.

**Instalación rápida en Linux** (detalle de cada paso más abajo; guía para la demostración en [`GUIA-DEMOSTRACION.md`](GUIA-DEMOSTRACION.md)):

```bash
cd backend && nvm install 24 && nvm use 24 && npm ci
bash scripts/db-setup-local.sh                     # rol, bases y backend/.env (pide sudo)
npm run db:deploy && npm run db:seed                # tablas y datos ficticios de demostración
npm run usuarios:contrasena -- coordinacion@universidad.example   # contraseña para entrar
cd ../frontsatade && npm ci && cd ..
./iniciar-satade.sh                                 # http://localhost:4200
```

## 1. Requisitos

- **Node.js 24** (≥ 24.9) con npm 11. El backend lo exige (`.nvmrc`, `engines` y `engine-strict`). Con nvm: `nvm install 24 && nvm use 24`.
- **PostgreSQL 16** (o compatible) con acceso de superusuario local (`sudo -u postgres`) para la configuración inicial.
- Google Chrome o Chromium, solo para las pruebas del frontend.
- Acceso a Internet durante `npm ci` y `ng build` (el build de producción incrusta las fuentes de Google Fonts).
- Linux o macOS para los scripts (`db-setup-local.sh`, `iniciar-satade.sh`). En Windows, use WSL 2 o siga los pasos manuales: cree la base y el rol en PostgreSQL, copie `backend/.env.example` a `backend/.env` con sus valores y arranque cada parte con los comandos de la sección 3.

## 2. Instalación (desarrollo)

```bash
# Backend
cd backend
nvm use                         # Node 24
npm ci                          # dependencias exactas del package-lock; también genera el cliente de Prisma
bash scripts/db-setup-local.sh  # una sola vez: rol "satade", bases satade y satade_test, .env (permisos 600)
```

`db-setup-local.sh` no borra ni modifica bases o roles existentes. Genera una contraseña aleatoria para el rol y la escribe solo en `backend/.env`. Si ya tiene PostgreSQL configurado, copie `.env.example` a `.env` y ajuste los valores.

### Variables de entorno (`backend/.env`)

| Variable | Obligatoria | Notas |
|---|---|---|
| `DATABASE_URL` | sí | Base de la aplicación |
| `TEST_DATABASE_URL` | para `test:db` | Base desechable; su nombre debe terminar en `_test` |
| `JWT_SECRET` | sí | Mínimo 32 caracteres: `openssl rand -base64 48`. Se rechaza el valor de ejemplo |
| `CORS_ORIGINS` | no | Origen del frontend (`http://localhost:4200` por defecto). No admite `*` |
| `JWT_EXPIRES_IN` | no | `8h` por defecto |
| `AUTH_LOGIN_LIMIT`, `AUTH_LOGIN_TTL_MS` | no | 5 intentos de login por IP y minuto |
| `SWAGGER_ENABLED` | no | Sin definir: activo en desarrollo y desactivado en producción. `.env.example` lo trae en `true` |

La lista completa está en [`backend/.env.example`](backend/.env.example). La API valida todas las variables al arrancar y no inicia si alguna es incorrecta. **No versione `.env`.**

### Migraciones y datos de desarrollo

```bash
npm run db:deploy    # aplica las migraciones versionadas (instalación nueva, demostración o producción)
npm run db:seed      # opcional: datos FICTICIOS (carreras, usuarios, estudiantes, alertas, intervenciones)
npm run db:status    # comprobar
```

- `db:deploy` solo aplica las migraciones existentes y no pide confirmaciones.
- `npm run db:migrate` (`prisma migrate dev`) es solo para quien desarrolla y cambia el esquema: puede crear migraciones nuevas y necesita una base temporal ("shadow").
- El seed es idempotente (ejecutarlo dos veces no duplica datos) y solo para desarrollo o demostración. No lo ejecute en producción.

### Primera cuenta de administración

No hay contraseñas por defecto ni credenciales en el código. Las cuentas se habilitan desde la terminal del servidor; la contraseña se pide oculta y dos veces, y se guarda solo su hash Argon2id:

```bash
# Instalación nueva: crear el primer administrador
npm run usuarios:crear -- --nombre "Nombre Apellido" --correo admin@institucion.mx --rol ADMINISTRADOR

# Habilitar una cuenta existente (p. ej. del seed) o restablecer su contraseña
npm run usuarios:contrasena -- coordinacion@universidad.example
```

Roles: `ADMINISTRADOR`, `COORDINADOR`, `TUTOR` (permisos en [`backend/README.md`](backend/README.md#autenticación-y-autorización)). La contraseña debe tener entre 12 y 128 caracteres y no contener el usuario del correo. Todavía no hay pantalla de administración de usuarios: las cuentas se crean con este CLI.

### Frontend

```bash
cd ../frontsatade
npm ci
```

## 3. Ejecución

**Forma rápida** (con PostgreSQL encendido y la instalación hecha):

```bash
./iniciar-satade.sh     # comprueba el entorno, arranca la API (:3000) y la web (:4200)
./detener-satade.sh     # detiene ambas; PostgreSQL sigue encendido
```

Cuentas, recorrido de demostración y problemas frecuentes: [`GUIA-DEMOSTRACION.md`](GUIA-DEMOSTRACION.md).

**Forma manual** (desarrollo, con recarga automática):

```bash
# Terminal 1
cd backend && npm run start:dev      # API en http://localhost:3000/api/v1 (Swagger: /api/docs)

# Terminal 2
cd frontsatade && npx ng serve       # http://localhost:4200
```

En desarrollo el frontend usa `src/environments/environment.development.ts` (`apiUrl: http://localhost:3000/api/v1`).

## 4. Pruebas

```bash
cd backend
npm run typecheck
npm run build
npm test             # unitarias
npm run test:e2e     # HTTP de extremo a extremo (sin base de datos)
npm run test:db      # integración con PostgreSQL: SOLO usa TEST_DATABASE_URL y vacía esa base

cd ../frontsatade
npx ng build                                          # build de producción
CHROME_BIN=/ruta/a/chrome npx ng test --watch=false --browsers=ChromeHeadless
```

`test:db` nunca toca `DATABASE_URL`. Lee de `.env` solo `TEST_DATABASE_URL` y fija sus propios valores de prueba (secreto JWT aleatorio y un límite de login amplio), así que el `.env` real no se modifica.

## 5. Build y despliegue en producción

### Backend

```bash
cd backend
npm ci
npm run build
npm run db:deploy                          # aplica migraciones pendientes; nunca crea nuevas
node dist/cli/usuarios.js crear --nombre "…" --correo … --rol ADMINISTRADOR   # solo la primera vez
NODE_ENV=production npm run start:prod     # node dist/main.js
```

En producción:
- `NODE_ENV=production`, un `JWT_SECRET` propio, `CORS_ORIGINS` con el dominio exacto del frontend y `SWAGGER_ENABLED=false`. Escríbalo explícitamente: un `.env` copiado de `.env.example` trae `SWAGGER_ENABLED=true`, que tiene prioridad sobre el valor por defecto de producción. Compruebe que `/api/docs` responde 404.
- Publique la API detrás de un proxy inverso con **HTTPS** (nginx, Caddy…). Ejecute el proceso con un supervisor (systemd, pm2, contenedor).
- Respalde la base con `pg_dump` antes de cada `db:deploy`. Los scripts de reversión están en `backend/prisma/rollback/`.

### Frontend

1. Ajuste `apiUrl` en [`frontsatade/src/environments/environment.ts`](frontsatade/src/environments/environment.ts) a la URL pública de la API (p. ej. `https://satade.institucion.mx/api/v1`).
2. `cd frontsatade && npx ng build` genera `dist/satade-proyect/browser/`.
3. Sirva esa carpeta como sitio estático, con redirección de rutas desconocidas a `index.html` (SPA). Ejemplo con nginx:

```nginx
location / {
    root /srv/satade/browser;
    try_files $uri $uri/ /index.html;
}
location /api/ {
    proxy_pass http://127.0.0.1:3000;
}
```

Si frontend y API comparten dominio, como en el ejemplo, `apiUrl` puede ser `/api/v1` y `CORS_ORIGINS` el propio dominio.

## 6. Seguridad

- Autenticación JWT (HS256) obligatoria en toda la API salvo login y health. En cada petición se comprueban el estado del usuario y su rol **en la base de datos**: desactivar una cuenta o cambiar su contraseña corta el acceso de inmediato.
- Autorización por rol y por datos: un tutor solo ve a sus estudiantes activos; un recurso ajeno responde 404.
- Contraseñas con Argon2id. Límite de 5 intentos de login por IP y minuto, y límite general de solicitudes.
- Helmet, CORS con lista de orígenes y validación estricta de entradas (las propiedades no declaradas se rechazan).
- Los errores no revelan detalles internos y los logs no incluyen contraseñas, tokens ni correos.
- El CSV exportado neutraliza fórmulas (`= + - @`) para que no se ejecuten al abrirlo en una hoja de cálculo.

## 7. Limitaciones conocidas y decisiones pendientes

| Tema | Estado |
|---|---|
| Promedio y porcentaje de asistencia | Sin fórmula institucional aprobada: se muestran como "—" y no se exportan |
| Modelo predictivo de riesgo | Previsto para una etapa posterior; no existe. Las evaluaciones de riesgo no se capturan desde la aplicación |
| Alertas automáticas | No hay motor ni reglas aprobadas: solo se crean alertas manuales. Las automáticas existentes (del seed) se consultan |
| Flujo de estados de alertas | Libre entre estados distintos, con historial completo. Pendiente de definir institucionalmente |
| Deserción | El sistema registra bajas, no su motivo: los reportes hablan de "bajas registradas", no de tasa de deserción |
| Datos académicos | Se capturan manualmente por API (periodos, inscripciones, calificaciones, asistencias). En Angular aún no hay pantallas de captura, y el perfil muestra periodos y materias pero no cada calificación o asistencia |
| Administración de usuarios | Solo por CLI; no hay pantalla |
| Exportación PDF | Usa la impresión del navegador ("Guardar como PDF") |
| Foto del estudiante | La carga de foto no está disponible |
| Sesión | El token se guarda en `localStorage` y dura 8 h; no hay refresh tokens. Un XSS podría robarlo: mantenga la política de contenido y las dependencias al día |
| Límite de solicitudes | En memoria del proceso: con varias instancias de la API cada una lleva su propio conteo |
| Estilos | Los componentes duplican el CSS del encabezado (deuda técnica previa; presupuesto `anyComponentStyle` ampliado a 20/32 kB) |

### Antes de pasar a producción

1. Definir `apiUrl` de producción y servir todo bajo HTTPS.
2. Generar un `JWT_SECRET` propio y configurar `CORS_ORIGINS` con el dominio real.
3. Poner `SWAGGER_ENABLED=false` en el `.env` de producción.
4. No ejecutar el seed: crear el primer administrador con el CLI.
5. Programar respaldos de PostgreSQL.
6. Validar con la institución las decisiones pendientes de la tabla anterior.
