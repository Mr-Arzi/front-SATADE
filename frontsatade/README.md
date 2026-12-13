# SATADE: frontend (Angular 20)

Aplicación web de SATADE. Consume la API NestJS de [`../backend`](../backend/README.md); no contiene datos simulados ni inicio de sesión de demostración. La guía de instalación y despliegue del sistema completo está en [`../README.md`](../README.md).

## Desarrollo

Requisitos: Node.js 24 y la API en marcha en `http://localhost:3000`.

```bash
npm install
npx ng serve        # http://localhost:4200
```

| Archivo | Uso | `apiUrl` |
|---|---|---|
| `src/environments/environment.development.ts` | `ng serve` y `ng build --configuration development` | `http://localhost:3000/api/v1` |
| `src/environments/environment.ts` | `ng build` (producción) | **Ajustar** a la URL pública de la API antes de desplegar |

El backend debe incluir el origen del frontend en `CORS_ORIGINS`.

## Pantallas

| Ruta | Pantalla | Roles |
|---|---|---|
| `/login` | Inicio de sesión | público |
| `/home` | Dashboard: riesgo por nivel, alertas recientes, seguimiento, carreras con más riesgo | todos (el tutor ve solo a sus estudiantes) |
| `/estudiantes` | Listado con búsqueda, filtros, paginación, baja y reactivación | todos; alta, edición y baja solo ADMINISTRADOR/COORDINADOR |
| `/registrar`, `/registrar/:id` | Alta y edición de estudiante, asignación de tutor | ADMINISTRADOR, COORDINADOR |
| `/perfil-estudiante/:id` | Perfil, historial académico y de tutores, alertas e intervenciones activas | todos (alcance) |
| `/alertas` | Alertas: filtros, detalle con historial, alta manual, cambio de estado, asignar intervención. `?alerta=id` abre el detalle; `?estudianteId=id` filtra | todos (alcance) |
| `/registro-intervenciones` | Intervenciones: filtros, alta, edición, estados, resultado y notas de seguimiento. `?estudianteId=id` filtra | todos (alcance) |
| `/reportes` | Reportes por carrera y grupo; exportación CSV (Excel) y PDF (impresión del navegador) | todos (alcance) |

Todas las rutas salvo `/login` se cargan bajo demanda. Una ruta desconocida lleva a `/home`, y el guard envía al login si no hay sesión.

## Estructura

```
src/app/
├── services/           # Un servicio por recurso de la API (estudiantes, catálogos, alertas,
│                       # intervenciones, reportes, notificaciones), etiquetas y utilidades
├── guards/             # authGuard (sesión y rol por ruta) e invitadoGuard
├── interceptors/       # Añade el token Bearer; un 401 cierra la sesión y lleva a /login?sesion=expirada
├── models/             # Tipos de los contratos de la API
├── menu-lateral.ts     # Estado inicial del menú lateral según el ancho de pantalla
├── testing/            # Datos y utilidades para las pruebas unitarias
└── <pantalla>/         # Un componente standalone por pantalla
```

La sesión (token y datos del usuario) se guarda en `localStorage` y se valida con `GET /auth/profile` al iniciar.

## Pruebas y build

```bash
CHROME_BIN=/ruta/a/chrome npx ng test --watch=false --browsers=ChromeHeadless   # Karma + Jasmine
npx ng build                                                                     # dist/satade-proyect/browser
```

El build de producción descarga las fuentes de Google Fonts para incrustarlas, así que necesita acceso a Internet.

## Notas

- El componente `prueba/` no está enlazado en las rutas; se conserva del proyecto original.
- Los componentes repiten el CSS del encabezado y el menú (deuda técnica previa). Por eso el presupuesto `anyComponentStyle` de `angular.json` está en 20 kB (aviso) y 32 kB (error).
