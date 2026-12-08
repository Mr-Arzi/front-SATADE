# SATADE: manual de pruebas manuales

Sistema de Alerta Temprana para la Deserción Estudiantil (SATADE). Este manual guía la verificación manual del sistema, paso a paso, sobre una instalación local de demostración.

- **Versión evaluada:** rama `develop` del repositorio `https://github.com/Mr-Arzi/front-SATADE`.
- **Componentes:** aplicación web Angular 20, API NestJS, PostgreSQL 16 (ORM Prisma 7).
- **Datos:** todos los datos son **ficticios**. Los genera el *seed* de demostración.

> **Importante.** Las pruebas modifican datos: altas, bajas, alertas e intervenciones. Ejecútelas **solo sobre la base de demostración aislada** que crea la instalación descrita en la sección 1, **nunca sobre una base de producción** ni sobre una base con datos reales.

---

## Contenido

1. [Preparación del entorno](#1-preparación-del-entorno)
2. [Cuentas y roles](#2-cuentas-y-roles)
3. [Datos de demostración disponibles](#3-datos-de-demostración-disponibles)
4. [Orden recomendado y convenciones](#4-orden-recomendado-y-convenciones)
5. [Casos de prueba](#5-casos-de-prueba)
   - [AUT: inicio de sesión y autenticación](#aut-inicio-de-sesión-y-autenticación)
   - [PER: permisos por rol](#per-permisos-por-rol)
   - [DAS: dashboard](#das-dashboard)
   - [NOT: notificaciones](#not-notificaciones)
   - [REP: reportes y exportación](#rep-reportes-y-exportación)
   - [BUS: búsqueda y filtros](#bus-búsqueda-y-filtros)
   - [PRF: perfil e historial académico](#prf-perfil-e-historial-académico)
   - [EST: registro de estudiantes](#est-registro-de-estudiantes)
   - [EDI: edición de estudiantes](#edi-edición-de-estudiantes)
   - [TUT: asignación y cambio de tutor](#tut-asignación-y-cambio-de-tutor)
   - [BAJ: baja lógica y reactivación](#baj-baja-lógica-y-reactivación)
   - [ALE: alertas manuales](#ale-alertas-manuales)
   - [EAL: cambios de estado de alertas](#eal-cambios-de-estado-de-alertas)
   - [INT: intervenciones y seguimiento](#int-intervenciones-y-seguimiento)
   - [SEG: seguridad y restricciones de acceso](#seg-seguridad-y-restricciones-de-acceso)
6. [Evidencias (capturas de pantalla)](#6-evidencias-capturas-de-pantalla)
7. [Limitaciones conocidas](#7-limitaciones-conocidas)
8. [Hoja resumen de resultados](#8-hoja-resumen-de-resultados)

---

## 1. Preparación del entorno

### 1.1 Requisitos

| Requisito | Detalle |
|---|---|
| Sistema operativo | Linux o macOS. En Windows, usar WSL 2 (Ubuntu). |
| Git | Para descargar el código. |
| nvm y Node.js 24 | El backend exige Node.js 24 (`nvm install 24`). |
| PostgreSQL 16 | Instalado y en marcha en `localhost:5432`. |
| Permisos | `sudo`, para que el script de instalación cree el rol y las bases en PostgreSQL. |
| Internet | Solo durante la instalación (dependencias npm). |
| Navegador | Chrome, Firefox o Edge recientes. |
| Puertos libres | 3000 (API) y 4200 (aplicación web). |

Instalación de PostgreSQL 16 en Ubuntu o WSL (si no lo tiene):

```bash
sudo apt update
sudo apt install postgresql-16    # o "postgresql" si su distribución ya trae la versión 16
sudo systemctl start postgresql
pg_isready -h localhost -p 5432   # debe responder "accepting connections"
```

### 1.2 Instalación (una sola vez)

```bash
# 1. Descargar el código (rama develop)
git clone -b develop https://github.com/Mr-Arzi/front-SATADE.git
cd front-SATADE

# 2. Backend: Node 24, dependencias, base de datos de demostración
cd backend
nvm install 24 && nvm use 24
npm ci
bash scripts/db-setup-local.sh   # crea el rol "satade", las bases "satade" y "satade_test" y backend/.env con secretos aleatorios
npm run db:deploy                # crea las tablas (migraciones)
npm run db:seed                  # carga los datos ficticios de demostración

# 3. Contraseñas de las cuentas de prueba (ver sección 2)
npm run usuarios:contrasena -- admin@universidad.example
npm run usuarios:contrasena -- coordinacion@universidad.example
npm run usuarios:contrasena -- laura.mendez@universidad.example

# 4. Frontend
cd ../frontsatade
npm ci
cd ..
```

Notas:

- `db-setup-local.sh` crea una base **nueva y aislada** en su propio PostgreSQL. No borra ni modifica bases o roles existentes: si ya existe un rol `satade`, se detiene y explica qué hacer.
- `backend/.env` se genera en su equipo con secretos aleatorios. No se versiona ni se comparte.
- El *seed* se puede ejecutar más de una vez sin duplicar datos. **No restablece** los datos modificados por las pruebas (ver 4.3).
- Más detalle: [`GUIA-DEMOSTRACION.md`](GUIA-DEMOSTRACION.md) (sección 0) y [`README.md`](README.md).

### 1.3 Encender, acceder y detener

| Acción | Comando o dirección (desde la carpeta `front-SATADE/`) |
|---|---|
| Encender | `./iniciar-satade.sh`. Comprueba Node 24, PostgreSQL, `.env`, migraciones y puertos; tarda alrededor de un minuto. |
| Aplicación web | <http://localhost:4200> |
| Salud de la API | <http://localhost:3000/api/v1/health> |
| Documentación de la API (Swagger) | <http://localhost:3000/api/docs> |
| Detener | `./detener-satade.sh`. Detiene la web y la API; PostgreSQL sigue encendido. |
| Registros (logs) | `.satade/logs/backend.log` y `.satade/logs/frontend.log` |

Si el script indica que PostgreSQL no responde: `sudo systemctl start postgresql`.

---

## 2. Cuentas y roles

El *seed* crea cinco cuentas **sin contraseña** (no pueden iniciar sesión hasta que se les asigne una). Este manual no contiene contraseñas.

| Rol | Correo | Uso en las pruebas | ¿Necesita contraseña? |
|---|---|---|---|
| Administrador | `admin@universidad.example` | Pruebas PER y SEG | Sí |
| Coordinador | `coordinacion@universidad.example` | Cuenta principal de las pruebas | Sí |
| Tutor | `laura.mendez@universidad.example` | Restricciones del tutor (Daniela Fuentes y Mateo Cabrera) | Sí |
| Tutor | `hector.navarro@universidad.example` | Solo aparece como tutor y responsable | Opcional |
| Tutor | `sofia.quintero@universidad.example` | Solo aparece como tutor y responsable | Opcional |

**Qué puede hacer cada rol:**

| Función | Administrador | Coordinador | Tutor |
|---|---|---|---|
| Ver estudiantes | Todos | Todos | Solo los suyos (activos) |
| Alta, edición, baja, reactivación y asignación de tutor | Sí | Sí | No |
| Alertas: consultar, registrar, cambiar estado | Todas | Todas | Solo de sus estudiantes |
| Intervenciones: registrar, dar seguimiento | Todas | Todas | Solo de sus estudiantes |
| Dashboard, notificaciones, reportes, exportación | Global | Global | Limitados a sus estudiantes |
| Administración de usuarios | Solo por API (`/usuarios`) | No | No |

En la interfaz web, administrador y coordinador ven las mismas pantallas. La diferencia (administración de usuarios) existe solo en la API.

### 2.1 Entrega de credenciales

- **Opción recomendada.** El profesor asigna sus propias contraseñas en su equipo con `npm run usuarios:contrasena -- <correo>`. Las contraseñas no viajan por ningún medio:
  - el comando las pide ocultas y dos veces, con un mínimo de 12 caracteres;
  - solo guarda su hash en la base.
- **Si el equipo de desarrollo entrega las contraseñas:**
  - en persona o mediante un gestor de contraseñas con enlace de un solo uso;
  - **nunca** por correo, chat, en el repositorio, en este manual ni en capturas de pantalla.
- **Al terminar la evaluación,** cambie las contraseñas con el mismo comando (rotación).
- **Límite de intentos:** tras 5 intentos fallidos de inicio de sesión en un minuto desde la misma IP, la API bloquea temporalmente (un minuto).

---

## 3. Datos de demostración disponibles

Valores de una instalación **recién hecha** (antes de ejecutar cualquier prueba). Fueron comprobados contra la API real sobre una base nueva.

### 3.1 Estudiantes (4, todos activos)

| Matrícula | Nombre | Carrera | Grupo | Semestre | Tutor | Riesgo |
|---|---|---|---|---|---|---|
| S26000001 | Daniela Fuentes Arriaga | Ingeniería eléctrica | 101 | 2 | Laura Méndez Ortiz | Bajo |
| S26000002 | Mateo Cabrera Villalobos | Ingeniería de software | 101 | 2 | Laura Méndez Ortiz | Medio |
| S26000003 | Valeria Ochoa Benítez | Ingeniería química | 102 | 2 | Héctor Navarro Ruiz | Alto |
| S26000004 | Emilio Robles Zamora | Medicina | 201 | 4 | Sofía Quintero Lara | Alto |

Emilio Robles tiene **historial de tutores**:

1. Héctor Navarro, del 2025-08-11 al 2026-02-01 ("Tutor del periodo anterior").
2. Sofía Quintero, desde el 2026-02-02.

### 3.2 Catálogos

- **Carreras:** Ingeniería eléctrica, Ingeniería de software, Ingeniería química, Ingeniería industrial, Ingeniería en sistemas y Medicina.
- **Grupos:** 101, 102 y 201.
- **Periodos:**
  - 2025-2 "Agosto - Diciembre 2025";
  - 2026-1 "Febrero - Junio 2026".
  - Ambos aparecen como *Finalizado*.
- **Tipos de intervención:** Tutoría académica, Sesión con psicología, Apoyo económico, Comunicación con tutores, Canalización a trabajo social y Taller de hábitos de estudio.
- **Historial académico:**
  - Daniela, Mateo y Valeria cursan Cálculo diferencial y Física I (2026-1, *Cursando*).
  - Emilio aprobó Anatomía I (2025-2) y cursa Cálculo diferencial y Física I.

### 3.3 Alertas (5)

| Estudiante | Origen | Nivel | Estado | Motivo |
|---|---|---|---|---|
| Mateo Cabrera | Manual (Reporte de docente) | Medio | Abierta | El docente reporta que dejó de entregar actividades |
| Daniela Fuentes | Manual (Entrevista de tutoría) | Medio | En seguimiento | Refiere dificultades económicas para continuar sus estudios |
| Mateo Cabrera | Automática | Medio | Abierta | Ausencias recurrentes |
| Emilio Robles | Automática | Alto | Abierta | Baja calificación y ausencias recurrentes |
| Valeria Ochoa | Automática | Alto | En seguimiento | Baja calificación |

Las alertas de origen "Automática" vienen del *seed*. El sistema todavía no las genera solo (ver sección 7).

### 3.4 Intervenciones (6)

| Estudiante | Tipo | Estado | Resultado | Responsable | Fecha |
|---|---|---|---|---|---|
| Valeria Ochoa | Tutoría académica | Realizada | Mejoró | Héctor Navarro | 2026-03-20 |
| Emilio Robles | Sesión con psicología | Programada | — | Departamento de Psicología (externo) | 2026-03-24 |
| Daniela Fuentes | Apoyo económico | En proceso | — | Departamento de Becas (externo) | 2026-03-25 |
| Mateo Cabrera | Taller de hábitos de estudio | Cancelada | — | Laura Méndez | 2026-03-26 |
| Emilio Robles | Comunicación con tutores | Realizada | Sin cambios | Sofía Quintero | 2026-03-27 |
| Valeria Ochoa | Taller de hábitos de estudio | Realizada | No determinado | Héctor Navarro | 2026-03-30 |

### 3.5 Datos que crean las propias pruebas

Para no modificar los datos del *seed* en las pruebas de alta, se usan registros **claramente marcados como de demostración**:

- matrícula `DEMO-0001` (se escribe `demo-0001`; el sistema la convierte a mayúsculas);
- nombre "Demo Prueba Manual";
- motivos y notas que empiezan con `[DEMO]`.

Las pruebas EST, ALE, INT y BAJ también producen casos que el *seed* no trae:

- un estudiante sin evaluación de riesgo;
- alertas cerradas o descartadas;
- un estudiante inactivo;
- intervenciones futuras.

---

## 4. Orden recomendado y convenciones

### 4.1 Orden de ejecución

Los resultados esperados con cifras exactas (dashboard, notificaciones y reportes) corresponden a los datos **recién instalados**. Por eso se ejecutan primero las pruebas de **solo lectura** y después las que modifican datos:

| Fase | Grupos | ¿Modifica datos? |
|---|---|---|
| 1 | AUT → PER → DAS → NOT → REP → BUS → PRF | No |
| 2 | EST → EDI → TUT → BAJ | Sí (estudiante DEMO y Emilio Robles) |
| 3 | ALE → EAL → INT | Sí (alertas e intervenciones) |
| 4 | SEG → DAS-05 (coherencia final) | No |

### 4.2 Convenciones

- **Rol:**
  - "Coordinador" significa iniciar sesión con `coordinacion@universidad.example`.
  - "Tutor" significa iniciar sesión con `laura.mendez@universidad.example`.
- **Cerrar sesión:** menú del usuario (esquina superior derecha) → **Cerrar sesión**.
- **Pantallas angostas:** el menú lateral se abre con el botón ☰.
- **Estado de cada prueba:** marque una opción, ☐ Aprobada ☐ Fallida ☐ No ejecutada. En "Resultado obtenido" anote lo observado, sobre todo si difiere de lo esperado.

### 4.3 Volver a los datos iniciales (opcional)

Para repetir las pruebas desde cero, **solo en la base de demostración del equipo de pruebas**:

```bash
cd backend
npx prisma migrate reset   # BORRA todos los datos de la base configurada en backend/.env y vuelve a aplicar migraciones y seed
```

Después hay que volver a asignar las contraseñas (sección 1.2, paso 3). No ejecute este comando sobre ninguna base que contenga datos que deban conservarse.

---

## 5. Casos de prueba

### AUT: inicio de sesión y autenticación

#### AUT-01 · Inicio de sesión correcto

| Campo | Detalle |
|---|---|
| Código | AUT-01 |
| Nombre | Inicio de sesión correcto |
| Objetivo | Verificar que un usuario con credenciales válidas entra al sistema. |
| Rol | Coordinador |
| Datos de prueba | `coordinacion@universidad.example` y su contraseña |
| Pasos | 1. Abrir <http://localhost:4200>.<br>2. Escribir el correo y la contraseña.<br>3. Pulsar el botón de inicio de sesión. |
| Resultado esperado | Se abre la página de inicio (`/home`) con el dashboard. En la cabecera aparece el usuario "Carmen Ibarra Solís". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-02 · Contraseña incorrecta

| Campo | Detalle |
|---|---|
| Código | AUT-02 |
| Nombre | Rechazo de credenciales inválidas |
| Objetivo | Verificar que una contraseña errónea no permite el acceso y que el mensaje no revela si el correo existe. |
| Rol | Ninguno (sin sesión) |
| Datos de prueba | `coordinacion@universidad.example` con la contraseña `ContrasenaIncorrecta1`; después, `noexiste@universidad.example` con la misma |
| Pasos | 1. Abrir `/login`.<br>2. Introducir el correo válido con la contraseña incorrecta y enviar.<br>3. Repetir con el correo inexistente. |
| Resultado esperado | En ambos casos aparece "Correo o contrasena incorrectos." y se permanece en `/login`. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-03 · Validación del formulario de acceso

| Campo | Detalle |
|---|---|
| Código | AUT-03 |
| Nombre | Campos vacíos o correo mal formado |
| Objetivo | Verificar la validación del formulario antes de consultar la API. |
| Rol | Ninguno |
| Datos de prueba | Correo `coordinacion` (sin dominio) y contraseña vacía |
| Pasos | 1. Abrir `/login`.<br>2. Enviar el formulario con los campos vacíos.<br>3. Escribir `coordinacion` como correo y enviar. |
| Resultado esperado | Aparece "Escribe un correo valido y tu contrasena." y no se inicia sesión. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-04 · Bloqueo por intentos repetidos

| Campo | Detalle |
|---|---|
| Código | AUT-04 |
| Nombre | Límite de intentos de inicio de sesión |
| Objetivo | Verificar la protección contra fuerza bruta. |
| Rol | Ninguno |
| Datos de prueba | `coordinacion@universidad.example` con una contraseña incorrecta |
| Pasos | 1. Intentar iniciar sesión con la contraseña incorrecta 6 veces seguidas en menos de un minuto.<br>2. Esperar un minuto e iniciar sesión con la contraseña correcta. |
| Resultado esperado | Desde el 6.º intento aparece "Demasiados intentos. Espera un minuto e intenta de nuevo.". Pasado el minuto, el inicio correcto funciona. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

> Ejecute AUT-04 al final de la fase 1, o espere un minuto antes de continuar: el bloqueo afecta a todas las cuentas desde esa IP.

#### AUT-05 · Cierre de sesión

| Campo | Detalle |
|---|---|
| Código | AUT-05 |
| Nombre | Cerrar sesión |
| Objetivo | Verificar que al cerrar sesión no se puede volver a las páginas protegidas. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Con la sesión iniciada, abrir el menú del usuario y pulsar **Cerrar sesión**.<br>2. Pulsar el botón "Atrás" del navegador o escribir <http://localhost:4200/home>. |
| Resultado esperado | Se muestra `/login`. No se puede ver `/home` sin volver a iniciar sesión. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-06 · Acceso directo sin sesión y regreso a la página pedida

| Campo | Detalle |
|---|---|
| Código | AUT-06 |
| Nombre | Redirección al inicio de sesión |
| Objetivo | Verificar que una página protegida exige sesión y que, tras entrar, se vuelve a la página solicitada. |
| Rol | Coordinador |
| Datos de prueba | URL <http://localhost:4200/reportes> |
| Pasos | 1. Sin sesión, abrir <http://localhost:4200/reportes>.<br>2. Observar la URL.<br>3. Iniciar sesión como coordinador. |
| Resultado esperado | Paso 2: se muestra `/login` con `returnUrl` en la dirección. Paso 3: se abre directamente la página de Reportes. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-07 · Sesión expirada o inválida

| Campo | Detalle |
|---|---|
| Código | AUT-07 |
| Nombre | Manejo de token inválido |
| Objetivo | Verificar que un token alterado o vencido cierra la sesión de forma controlada. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Iniciar sesión.<br>2. Abrir las herramientas de desarrollador (F12) → Aplicación/Almacenamiento → Local Storage → `http://localhost:4200`.<br>3. Editar el valor de `satade_token`: cambiar algunos caracteres.<br>4. Recargar la página o navegar a Estudiantes. |
| Resultado esperado | Se muestra `/login` con el aviso "Tu sesion expiro. Inicia sesion nuevamente.". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### AUT-08 · Recuperación de contraseña

| Campo | Detalle |
|---|---|
| Código | AUT-08 |
| Nombre | Enlace "¿Olvidaste tu contraseña?" |
| Objetivo | Verificar el comportamiento informativo de la recuperación de contraseña. |
| Rol | Ninguno |
| Datos de prueba | — |
| Pasos | 1. En `/login`, pulsar el enlace para recuperar la contraseña. |
| Resultado esperado | Se muestra "Solicita al administrador de SATADE que restablezca tu contraseña.". No hay envío de correo (ver sección 7). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### PER: permisos por rol

#### PER-01 · Administrador: acceso completo en la interfaz

| Campo | Detalle |
|---|---|
| Código | PER-01 |
| Nombre | Permisos del administrador |
| Objetivo | Verificar que el administrador ve todos los estudiantes y las opciones de gestión. |
| Rol | Administrador |
| Datos de prueba | `admin@universidad.example` |
| Pasos | 1. Iniciar sesión como administrador.<br>2. Ir a **Estudiantes**.<br>3. Abrir el menú ⋮ de una fila. |
| Resultado esperado | Se listan los 4 estudiantes. Están visibles el botón **Agregar Estudiante**, el filtro **Estado** y las opciones **Editar** y **Dar de baja**. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PER-02 · Coordinador: acceso completo en la interfaz

| Campo | Detalle |
|---|---|
| Código | PER-02 |
| Nombre | Permisos del coordinador |
| Objetivo | Verificar que el coordinador tiene las mismas opciones de gestión que el administrador. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Repetir los pasos de PER-01 como coordinador.<br>2. Recorrer Alertas Tempranas, Intervenciones y Reportes. |
| Resultado esperado | Se ven los 4 estudiantes, las 5 alertas, las 6 intervenciones y las opciones de gestión. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PER-03 · Tutor: solo sus estudiantes

| Campo | Detalle |
|---|---|
| Código | PER-03 |
| Nombre | Alcance del tutor |
| Objetivo | Verificar que el tutor solo ve a sus estudiantes asignados y sus registros. |
| Rol | Tutor |
| Datos de prueba | `laura.mendez@universidad.example` |
| Pasos | 1. Iniciar sesión como tutor.<br>2. Ir a **Estudiantes**.<br>3. Ir a **Alertas Tempranas**.<br>4. Ir a **Intervenciones**. |
| Resultado esperado | Paso 2: solo Daniela Fuentes Arriaga y Mateo Cabrera Villalobos. Paso 3: 3 alertas (2 de Mateo y 1 de Daniela). Paso 4: 2 intervenciones (Apoyo económico de Daniela y Taller de hábitos de estudio de Mateo). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PER-04 · Tutor: sin opciones de gestión de estudiantes

| Campo | Detalle |
|---|---|
| Código | PER-04 |
| Nombre | El tutor no puede dar de alta, editar ni dar de baja |
| Objetivo | Verificar que la interfaz oculta las funciones de gestión al tutor. |
| Rol | Tutor |
| Datos de prueba | — |
| Pasos | 1. En **Estudiantes**, buscar el botón **Agregar Estudiante**.<br>2. Buscar el filtro **Estado** (activos/inactivos).<br>3. Revisar las acciones de cada fila. |
| Resultado esperado | No aparecen **Agregar Estudiante**, el filtro **Estado** ni las opciones **Editar**, **Dar de baja** o **Reactivar**. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PER-05 · Tutor: acceso directo a páginas de gestión

| Campo | Detalle |
|---|---|
| Código | PER-05 |
| Nombre | Rutas de gestión protegidas por rol |
| Objetivo | Verificar que el tutor no puede abrir el formulario de alta ni el de edición escribiendo la URL. |
| Rol | Tutor |
| Datos de prueba | URLs `/registrar` y `/registrar/1` |
| Pasos | 1. Con sesión de tutor, escribir <http://localhost:4200/registrar>.<br>2. Escribir <http://localhost:4200/registrar/1>. |
| Resultado esperado | En ambos casos se redirige a `/home`; el formulario no se muestra. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### DAS: dashboard

#### DAS-01 · Dashboard del coordinador (datos iniciales)

| Campo | Detalle |
|---|---|
| Código | DAS-01 |
| Nombre | Indicadores globales |
| Objetivo | Verificar que el dashboard refleja los datos reales de la base. |
| Rol | Coordinador |
| Datos de prueba | Datos del seed sin modificar |
| Pasos | 1. Iniciar sesión como coordinador (página de inicio).<br>2. Revisar la distribución por nivel de riesgo.<br>3. Revisar los textos de alertas activas y de intervenciones.<br>4. Revisar "alertas recientes" y "carreras con más riesgo". |
| Resultado esperado | Paso 2: 4 estudiantes activos (Alto 2, Medio 1, Bajo 1, Sin evaluación 0).<br>Paso 3: "Alertas activas: 5 (3 abiertas, 2 en seguimiento)" y "Intervenciones: 3 realizadas, 2 pendientes (0 programadas de hoy en adelante)".<br>Paso 4, alertas recientes en este orden: Mateo Cabrera (reporte del docente), Daniela Fuentes, Emilio Robles, Valeria Ochoa, Mateo Cabrera (ausencias).<br>Paso 4, carreras: Ingeniería química, Medicina e Ingeniería de software. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### DAS-02 · Dashboard del tutor

| Campo | Detalle |
|---|---|
| Código | DAS-02 |
| Nombre | Indicadores limitados al tutor |
| Objetivo | Verificar que el tutor solo ve indicadores de sus estudiantes. |
| Rol | Tutor |
| Datos de prueba | Datos del seed sin modificar |
| Pasos | 1. Iniciar sesión como tutor.<br>2. Revisar los mismos indicadores que en DAS-01. |
| Resultado esperado | 2 estudiantes activos (Alto 0, Medio 1, Bajo 1). Alertas activas: 3 (2 abiertas, 1 en seguimiento). Intervenciones: 0 realizadas; hay una en proceso y una cancelada. Alertas recientes: solo de Mateo y Daniela. Carrera con riesgo: Ingeniería de software. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### DAS-03 · Navegación desde el dashboard

| Campo | Detalle |
|---|---|
| Código | DAS-03 |
| Nombre | Accesos del dashboard |
| Objetivo | Verificar los enlaces del dashboard. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. En inicio, pulsar **Ver todas las alertas**.<br>2. Volver a inicio y pulsar **Actualizar**. |
| Resultado esperado | Paso 1: se abre Alertas Tempranas. Paso 2: los indicadores se recargan sin errores. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### DAS-04 · Diseño adaptable (responsive)

| Campo | Detalle |
|---|---|
| Código | DAS-04 |
| Nombre | Vista en pantalla angosta |
| Objetivo | Verificar que la interfaz se puede usar en pantallas pequeñas. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Abrir las herramientas de desarrollador (F12) y activar la vista de dispositivo móvil (ancho de unos 390 px).<br>2. Recargar la página de inicio.<br>3. Pulsar ☰ y navegar a Estudiantes. |
| Resultado esperado | El menú lateral empieza cerrado y se abre con ☰. El contenido se ve sin cortes y la navegación funciona. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### DAS-05 · Coherencia del dashboard tras las pruebas

| Campo | Detalle |
|---|---|
| Código | DAS-05 |
| Nombre | Dashboard actualizado con los cambios |
| Objetivo | Verificar que el dashboard no usa cifras fijas y refleja lo creado en las fases 2 y 3. |
| Rol | Coordinador |
| Datos de prueba | Resultado de las fases 2 y 3 |
| Pasos | 1. Al terminar las fases 2 y 3, abrir inicio y pulsar **Actualizar**.<br>2. Comparar con DAS-01. |
| Resultado esperado | Los totales cambian de forma coherente con lo hecho:<br>- el estudiante DEMO aparece como "Sin evaluación" si sigue activo;<br>- las alertas cerradas o descartadas dejan de contar como activas;<br>- las intervenciones realizadas o programadas se reflejan en el texto de seguimiento. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### NOT: notificaciones

#### NOT-01 · Notificaciones del coordinador

| Campo | Detalle |
|---|---|
| Código | NOT-01 |
| Nombre | Campana de alertas abiertas |
| Objetivo | Verificar que la campana muestra las alertas abiertas reales. |
| Rol | Coordinador |
| Datos de prueba | Datos del seed sin modificar |
| Pasos | 1. Pulsar el icono de campana en la cabecera.<br>2. Pulsar una de las notificaciones. |
| Resultado esperado | Paso 1: 3 notificaciones (Mateo Cabrera por reporte del docente, Emilio Robles, Mateo Cabrera por ausencias recurrentes); las alertas *en seguimiento* no aparecen. Paso 2: lleva a Alertas Tempranas. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### NOT-02 · Notificaciones del tutor

| Campo | Detalle |
|---|---|
| Código | NOT-02 |
| Nombre | Notificaciones limitadas al tutor |
| Objetivo | Verificar que el tutor solo recibe notificaciones de sus estudiantes. |
| Rol | Tutor |
| Datos de prueba | Datos del seed sin modificar |
| Pasos | 1. Iniciar sesión como tutor y pulsar la campana. |
| Resultado esperado | 2 notificaciones, ambas de Mateo Cabrera Villalobos. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### NOT-03 · Notificaciones tras crear una alerta

| Campo | Detalle |
|---|---|
| Código | NOT-03 |
| Nombre | Actualización de notificaciones |
| Objetivo | Verificar que una alerta nueva aparece en la campana. |
| Rol | Coordinador |
| Datos de prueba | Alerta creada en ALE-01 |
| Pasos | 1. Después de ALE-01, recargar la página y abrir la campana. |
| Resultado esperado | La alerta nueva (estado *Abierta*) aparece en la lista y el contador aumenta en 1. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### REP: reportes y exportación

#### REP-01 · Reporte general del coordinador

| Campo | Detalle |
|---|---|
| Código | REP-01 |
| Nombre | Contenido del reporte |
| Objetivo | Verificar que el reporte se calcula a partir de la base de datos. |
| Rol | Coordinador |
| Datos de prueba | Datos del seed sin modificar |
| Pasos | 1. Ir a **Reportes**.<br>2. Revisar cada sección. |
| Resultado esperado | - Encabezado: "4 estudiantes activos".<br>- Distribución de niveles de riesgo: Bajo 25 %, Medio 25 %, Alto 50 %, Sin evaluación 0 %.<br>- Alertas por periodo académico: 2025-2 = 0, 2026-1 = 5.<br>- Bajas por carrera: 0 % en cada carrera (0/1).<br>- Factores asociados: "Promedio general por debajo del umbral" y "Asistencia por debajo del umbral", cada uno en 2 de 4 estudiantes. También aparecen las fuentes de las alertas manuales: Entrevista de tutoría 1, Reporte de docente 1.<br>- Efectividad: Tutoría académica con 1 en "Mejoraron"; Comunicación con tutores con 1 en "No mejoraron"; Taller de hábitos de estudio con "1 realizadas · 0 pendientes · 1 canceladas". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### REP-02 · Filtros del reporte

| Campo | Detalle |
|---|---|
| Código | REP-02 |
| Nombre | Reporte por carrera y por grupo |
| Objetivo | Verificar que los filtros recalculan el reporte. |
| Rol | Coordinador |
| Datos de prueba | Carrera "Medicina"; grupo "101" |
| Pasos | 1. Seleccionar la carrera Medicina.<br>2. Volver a "Todas" y seleccionar el grupo 101. |
| Resultado esperado | Paso 1: 1 estudiante activo (Emilio Robles), 100 % Alto. Paso 2: 2 estudiantes activos (Daniela y Mateo), 50 % Bajo y 50 % Medio. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### REP-03 · Exportación a CSV (Excel)

| Campo | Detalle |
|---|---|
| Código | REP-03 |
| Nombre | Descarga del CSV |
| Objetivo | Verificar que el CSV contiene los datos reales y abre en una hoja de cálculo. |
| Rol | Coordinador |
| Datos de prueba | Sin filtros |
| Pasos | 1. En Reportes, pulsar **Exportar** (botón verde).<br>2. Abrir el archivo descargado con Excel, LibreOffice Calc o un editor de texto. |
| Resultado esperado | Se descarga `satade-reporte-AAAA-MM-DD.csv` (fecha del día). La primera fila es `Matrícula,Nombre,Carrera,Grupo,Estado,Tutor,Riesgo actual,Fecha de evaluación,Alertas activas,Alertas totales,Intervenciones realizadas,Intervenciones pendientes`. Le siguen 4 filas, una por estudiante. Los acentos se ven correctamente. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### REP-04 · Exportación a PDF

| Campo | Detalle |
|---|---|
| Código | REP-04 |
| Nombre | Impresión o guardado en PDF |
| Objetivo | Verificar que el reporte se puede guardar como PDF. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Pulsar **Exportar** (botón rojo).<br>2. En el diálogo de impresión, elegir "Guardar como PDF" y guardar. |
| Resultado esperado | Se abre el diálogo de impresión del navegador y el PDF guardado contiene el reporte. La generación usa la impresión del navegador (ver sección 7). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### REP-05 · Reporte y CSV del tutor

| Campo | Detalle |
|---|---|
| Código | REP-05 |
| Nombre | Reporte limitado al tutor |
| Objetivo | Verificar que el tutor solo obtiene datos de sus estudiantes. |
| Rol | Tutor |
| Datos de prueba | — |
| Pasos | 1. Iniciar sesión como tutor e ir a Reportes.<br>2. Exportar el CSV y abrirlo. |
| Resultado esperado | El reporte indica 2 estudiantes activos. El CSV tiene la cabecera y 2 filas (Daniela Fuentes y Mateo Cabrera). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### BUS: búsqueda y filtros

#### BUS-01 · Búsqueda por nombre

| Campo | Detalle |
|---|---|
| Código | BUS-01 |
| Nombre | Buscar estudiante por nombre |
| Objetivo | Verificar la búsqueda parcial sin distinguir mayúsculas. |
| Rol | Coordinador |
| Datos de prueba | Texto `ochoa` |
| Pasos | 1. En **Estudiantes**, escribir `ochoa` en el buscador (Nombre o matrícula) y buscar. |
| Resultado esperado | Aparece solo "Valeria Ochoa Benítez". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BUS-02 · Búsqueda por matrícula

| Campo | Detalle |
|---|---|
| Código | BUS-02 |
| Nombre | Buscar estudiante por matrícula |
| Objetivo | Verificar la búsqueda por matrícula. |
| Rol | Coordinador |
| Datos de prueba | `S26000004` |
| Pasos | 1. Escribir `S26000004` en el buscador y buscar. |
| Resultado esperado | Aparece solo "Emilio Robles Zamora". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BUS-03 · Filtros por carrera y grupo

| Campo | Detalle |
|---|---|
| Código | BUS-03 |
| Nombre | Filtrar estudiantes |
| Objetivo | Verificar los filtros combinados. |
| Rol | Coordinador |
| Datos de prueba | Grupo `101`; carrera "Ingeniería de software" |
| Pasos | 1. Limpiar el buscador y elegir el grupo 101.<br>2. Además, elegir la carrera Ingeniería de software. |
| Resultado esperado | Paso 1: Daniela Fuentes y Mateo Cabrera. Paso 2: solo Mateo Cabrera. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BUS-04 · Búsqueda sin resultados

| Campo | Detalle |
|---|---|
| Código | BUS-04 |
| Nombre | Sin coincidencias |
| Objetivo | Verificar el mensaje cuando no hay resultados. |
| Rol | Coordinador |
| Datos de prueba | `zzzz` |
| Pasos | 1. Escribir `zzzz` en el buscador y buscar. |
| Resultado esperado | "No se encontraron estudiantes con los filtros seleccionados." |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BUS-05 · Filtros de alertas

| Campo | Detalle |
|---|---|
| Código | BUS-05 |
| Nombre | Filtrar alertas por nivel, estado y origen |
| Objetivo | Verificar los filtros de Alertas Tempranas. |
| Rol | Coordinador |
| Datos de prueba | Nivel Alto; estado "En seguimiento"; origen "Manual" |
| Pasos | 1. En **Alertas Tempranas**, pulsar la píldora de nivel **Alto**.<br>2. Quitar el nivel y elegir el estado "En seguimiento".<br>3. Quitar el estado y elegir el origen "Manual". |
| Resultado esperado | Paso 1: alertas de Emilio Robles y Valeria Ochoa. Paso 2: Daniela Fuentes y Valeria Ochoa. Paso 3: las 2 alertas manuales (Mateo por reporte del docente y Daniela por dificultades económicas). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BUS-06 · Filtros de intervenciones

| Campo | Detalle |
|---|---|
| Código | BUS-06 |
| Nombre | Filtrar intervenciones |
| Objetivo | Verificar los filtros de la página Intervenciones. |
| Rol | Coordinador |
| Datos de prueba | Estado "Realizada"; tipo "Taller de hábitos de estudio"; búsqueda `robles` |
| Pasos | 1. En **Intervenciones**, filtrar por el estado Realizada.<br>2. Quitar el estado y filtrar por el tipo Taller de hábitos de estudio.<br>3. Quitar el tipo y buscar `robles`. |
| Resultado esperado | Paso 1: 3 intervenciones (Valeria ×2, Emilio ×1). Paso 2: 2 (Mateo cancelada, Valeria realizada). Paso 3: las 2 de Emilio Robles. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### PRF: perfil e historial académico

#### PRF-01 · Perfil del estudiante

| Campo | Detalle |
|---|---|
| Código | PRF-01 |
| Nombre | Consulta del perfil |
| Objetivo | Verificar los datos del perfil y del historial académico. |
| Rol | Coordinador |
| Datos de prueba | Daniela Fuentes Arriaga |
| Pasos | 1. En **Estudiantes**, pulsar el nombre "Daniela Fuentes Arriaga".<br>2. Revisar las tarjetas del perfil. |
| Resultado esperado | Se ve la matrícula S26000001, Ingeniería eléctrica, grupo 101, riesgo Bajo y tutora Laura Méndez Ortiz. Tarjetas:<br>- "Histórico Académico": periodos 2025-2 y 2026-1 con estado Finalizado.<br>- "Materias y notas": Cálculo diferencial y Física I, Cursando.<br>- "Semestre y tutor": semestre 2.<br>- "Historial de tutores".<br>- "Seguimiento", con los enlaces "Ver alertas" y "Ver intervenciones".<br>Promedio acumulado y asistencia se muestran como "—" (ver sección 7). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PRF-02 · Historial de tutores

| Campo | Detalle |
|---|---|
| Código | PRF-02 |
| Nombre | Historial de asignaciones de tutor |
| Objetivo | Verificar que se conserva el historial de tutores. |
| Rol | Coordinador |
| Datos de prueba | Emilio Robles Zamora |
| Pasos | 1. Abrir el perfil de Emilio Robles Zamora.<br>2. Revisar "Historial de tutores". |
| Resultado esperado | Dos asignaciones: Héctor Navarro Ruiz (2025-08-11 a 2026-02-01, "Tutor del periodo anterior") y Sofía Quintero Lara (desde 2026-02-02, vigente). La tarjeta de materias muestra Anatomía I aprobada en 2025-2. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PRF-03 · Enlaces de seguimiento del perfil

| Campo | Detalle |
|---|---|
| Código | PRF-03 |
| Nombre | De perfil a alertas e intervenciones |
| Objetivo | Verificar que los enlaces filtran por el estudiante. |
| Rol | Coordinador |
| Datos de prueba | Valeria Ochoa Benítez |
| Pasos | 1. Abrir el perfil de Valeria Ochoa.<br>2. Pulsar "Ver alertas".<br>3. Volver y pulsar "Ver intervenciones". |
| Resultado esperado | Paso 2: Alertas Tempranas filtrada por Valeria (1 alerta, con la opción **Ver todas**). Paso 3: Intervenciones filtrada por Valeria (2 intervenciones). |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### PRF-04 · Calificaciones y asistencias por API (opcional)

| Campo | Detalle |
|---|---|
| Código | PRF-04 |
| Nombre | Historial académico detallado |
| Objetivo | Verificar que las calificaciones y asistencias están registradas, aunque la interfaz no las muestre una por una. |
| Rol | Coordinador |
| Datos de prueba | Estudiante id 1 (Daniela) |
| Pasos | 1. Abrir <http://localhost:3000/api/docs>.<br>2. Iniciar sesión con `POST /auth/login` y copiar el token de la respuesta. **No lo comparta ni lo incluya en evidencias.**<br>3. Pulsar **Authorize** y pegar el token.<br>4. Ejecutar `GET /estudiantes/{id}/historial-academico` con id 1. |
| Resultado esperado | La respuesta incluye los periodos, las materias de Daniela, la calificación de Parcial 1 de 9.10 y sus registros de asistencia. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### EST: registro de estudiantes

#### EST-01 · Alta de estudiante

| Campo | Detalle |
|---|---|
| Código | EST-01 |
| Nombre | Registrar un estudiante nuevo |
| Objetivo | Verificar el alta con datos válidos y la asignación inicial de tutor. |
| Rol | Coordinador |
| Datos de prueba | Nombre Completo: `Demo Prueba Manual`; Matricula: `demo-0001`; Carrera: Ingeniería industrial; Grupo: `101`; Tutor: Héctor Navarro Ruiz |
| Pasos | 1. En **Estudiantes**, pulsar **Agregar Estudiante**.<br>2. Llenar los datos de prueba.<br>3. Pulsar **Guardar**.<br>4. Buscar `demo` en la lista. |
| Resultado esperado | Paso 3: aparece "Estudiante registrado correctamente.". Paso 4: aparece "Demo Prueba Manual" con la matrícula `DEMO-0001` (en mayúsculas), un círculo gris en la columna Riesgo (al pasar el cursor: "Sin evaluación de riesgo") y tutor Héctor Navarro. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EST-02 · Campos obligatorios

| Campo | Detalle |
|---|---|
| Código | EST-02 |
| Nombre | Validación de campos vacíos |
| Objetivo | Verificar que no se guarda un estudiante incompleto. |
| Rol | Coordinador |
| Datos de prueba | Formulario vacío |
| Pasos | 1. Pulsar **Agregar Estudiante**.<br>2. Pulsar **Guardar** sin llenar nada. |
| Resultado esperado | Se muestran los mensajes:<br>- "El nombre es obligatorio (entre 3 y 150 caracteres)."<br>- "La matrícula es obligatoria (letras, dígitos y guiones; máximo 20)."<br>- "Selecciona una carrera."<br>- "Escribe o selecciona un grupo (letras, dígitos, espacios y guiones; máximo 20)."<br>No se crea ningún registro. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EST-03 · Formato inválido

| Campo | Detalle |
|---|---|
| Código | EST-03 |
| Nombre | Validación de formato |
| Objetivo | Verificar las reglas de longitud y caracteres. |
| Rol | Coordinador |
| Datos de prueba | Nombre: `Ab`; Matricula: `DEMO 0002!` |
| Pasos | 1. Abrir el formulario de alta.<br>2. Escribir los datos de prueba, elegir carrera y grupo, y guardar. |
| Resultado esperado | Se muestran los mensajes de nombre (mínimo 3 caracteres) y de matrícula (solo letras, dígitos y guiones). No se guarda. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EST-04 · Matrícula duplicada

| Campo | Detalle |
|---|---|
| Código | EST-04 |
| Nombre | Rechazo de matrícula repetida |
| Objetivo | Verificar que no se pueden registrar dos estudiantes con la misma matrícula. |
| Rol | Coordinador |
| Datos de prueba | Nombre `Demo Duplicado`; Matricula `S26000001`; cualquier carrera y grupo |
| Pasos | 1. Abrir el formulario de alta.<br>2. Llenarlo con la matrícula de Daniela Fuentes y guardar. |
| Resultado esperado | "Ya existe un estudiante con esa matrícula". No se crea el registro. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EST-05 · Cancelar el alta

| Campo | Detalle |
|---|---|
| Código | EST-05 |
| Nombre | Cancelar sin guardar |
| Objetivo | Verificar que **Cancelar** no crea registros. |
| Rol | Coordinador |
| Datos de prueba | Nombre `Demo Cancelado`; Matricula `demo-0003` |
| Pasos | 1. Abrir el formulario de alta y llenar algunos campos.<br>2. Pulsar **Cancelar**.<br>3. Buscar `demo-0003`. |
| Resultado esperado | Se vuelve a la lista y no existe ningún estudiante con esa matrícula. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EST-06 · Simulación de riesgo académico (demostrativa)

| Campo | Detalle |
|---|---|
| Código | EST-06 |
| Nombre | Escenarios demostrativos de riesgo al registrar |
| Objetivo | Verificar que la simulación muestra los tres niveles con su recomendación, que se identifica como demostrativa y que no guarda nada. |
| Rol | Coordinador |
| Datos de prueba | — |
| Pasos | 1. Pulsar **Agregar Estudiante** y bajar hasta "Simulación de riesgo académico".<br>2. Leer el aviso y la insignia.<br>3. Pulsar sucesivamente las tarjetas Riesgo bajo, Riesgo medio y Riesgo alto.<br>4. Pulsar **Cancelar** y revisar la lista de estudiantes, Alertas Tempranas e Intervenciones.<br>5. Abrir **Editar** de cualquier estudiante. |
| Resultado esperado | Paso 1: tres tarjetas, Verde (bajo), Amarillo (medio) y Rojo (alto), cada una con su explicación y su recomendación de seguimiento. Ninguna está seleccionada al inicio.<br>Paso 2: insignia "Demostrativa · Orientativa" y el aviso "Esta simulación es únicamente demostrativa. No representa una evaluación real del estudiante ni genera una alerta automática."<br>Paso 3: la "Respuesta simulada del sistema" cambia con cada escenario. El formulario no se envía.<br>Paso 4: no hay estudiantes, alertas ni intervenciones nuevas, y ningún riesgo cambió.<br>Paso 5: la simulación no aparece al editar. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### EDI: edición de estudiantes

#### EDI-01 · Editar datos

| Campo | Detalle |
|---|---|
| Código | EDI-01 |
| Nombre | Actualizar un estudiante |
| Objetivo | Verificar la edición de datos. |
| Rol | Coordinador |
| Datos de prueba | Estudiante DEMO-0001; nuevo grupo `102` |
| Pasos | 1. En la fila de "Demo Prueba Manual", abrir el menú ⋮ y pulsar **Editar**.<br>2. Comprobar que el formulario muestra los datos actuales.<br>3. Cambiar el grupo a 102 y pulsar **Actualizar**. |
| Resultado esperado | "Estudiante actualizado correctamente.". En la lista y en el perfil se ve el grupo 102. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EDI-02 · Guardar sin cambios

| Campo | Detalle |
|---|---|
| Código | EDI-02 |
| Nombre | Edición sin modificaciones |
| Objetivo | Verificar que no se envían actualizaciones vacías. |
| Rol | Coordinador |
| Datos de prueba | Estudiante DEMO-0001 |
| Pasos | 1. Abrir **Editar** del estudiante DEMO.<br>2. Pulsar **Actualizar** sin cambiar nada. |
| Resultado esperado | "No realizaste cambios." |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EDI-03 · Validaciones en edición

| Campo | Detalle |
|---|---|
| Código | EDI-03 |
| Nombre | Datos inválidos al editar |
| Objetivo | Verificar que la edición aplica las mismas reglas que el alta. |
| Rol | Coordinador |
| Datos de prueba | Nombre vacío; luego la matrícula `S26000002` |
| Pasos | 1. Editar DEMO-0001, borrar el nombre y pulsar **Actualizar**.<br>2. Restaurar el nombre, cambiar la matrícula a `S26000002` y pulsar **Actualizar**.<br>3. Pulsar **Cancelar**. |
| Resultado esperado | Paso 1: mensaje de nombre obligatorio. Paso 2: "Ya existe un estudiante con esa matrícula". Paso 3: el estudiante conserva sus datos anteriores. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### TUT: asignación y cambio de tutor

#### TUT-01 · Cambio de tutor

| Campo | Detalle |
|---|---|
| Código | TUT-01 |
| Nombre | Reasignar tutor |
| Objetivo | Verificar el cambio de tutor y que se conserva el historial. |
| Rol | Coordinador |
| Datos de prueba | Estudiante DEMO-0001; tutor nuevo: Laura Méndez Ortiz |
| Pasos | 1. **Editar** el estudiante DEMO.<br>2. En **Tutor**, elegir Laura Méndez Ortiz y pulsar **Actualizar**.<br>3. Abrir su perfil y revisar "Historial de tutores". |
| Resultado esperado | Se guarda el cambio. El historial muestra a Héctor Navarro con su asignación cerrada (con fecha de fin) y a Laura Méndez como tutora vigente. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### TUT-02 · El tutor nuevo ve al estudiante

| Campo | Detalle |
|---|---|
| Código | TUT-02 |
| Nombre | Efecto de la asignación en el alcance del tutor |
| Objetivo | Verificar que la asignación cambia lo que ve el tutor. |
| Rol | Tutor |
| Datos de prueba | Estudiante DEMO-0001 asignado a Laura en TUT-01 |
| Pasos | 1. Cerrar sesión y entrar como tutor.<br>2. Ir a **Estudiantes**. |
| Resultado esperado | Laura ve 3 estudiantes: Daniela Fuentes, Mateo Cabrera y Demo Prueba Manual. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### BAJ: baja lógica y reactivación

#### BAJ-01 · Dar de baja

| Campo | Detalle |
|---|---|
| Código | BAJ-01 |
| Nombre | Baja lógica de un estudiante |
| Objetivo | Verificar que la baja desactiva al estudiante sin borrar su información. |
| Rol | Coordinador |
| Datos de prueba | Estudiante DEMO-0001 |
| Pasos | 1. En la fila de "Demo Prueba Manual", abrir ⋮ y pulsar **Dar de baja**.<br>2. Leer el mensaje de confirmación y aceptar.<br>3. Revisar la lista de activos.<br>4. En el filtro **Estado**, elegir **Inactivos**. |
| Resultado esperado | Paso 2: "¿Deseas dar de baja a Demo Prueba Manual? Su asignacion de tutor se cerrara. Podras reactivarlo despues desde el filtro de inactivos.". Paso 3: el estudiante ya no aparece. Paso 4: aparece marcado "(Inactivo)" y su único menú es **Reactivar**. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BAJ-02 · Efectos de la baja

| Campo | Detalle |
|---|---|
| Código | BAJ-02 |
| Nombre | La baja conserva el historial y cierra la tutoría |
| Objetivo | Verificar los efectos de la baja en el perfil, en el tutor y en los reportes. |
| Rol | Coordinador y Tutor |
| Datos de prueba | Estudiante DEMO-0001 dado de baja |
| Pasos | 1. Abrir el perfil del estudiante inactivo y revisar "Historial de tutores".<br>2. Ir a **Reportes**, sección "Bajas por carrera".<br>3. Entrar como tutor e ir a Estudiantes. |
| Resultado esperado | Paso 1: el historial se conserva; la asignación de Laura queda cerrada. Paso 2: Ingeniería industrial muestra 1 baja (1/1). Paso 3: Laura vuelve a ver solo a Daniela y Mateo. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### BAJ-03 · Reactivar

| Campo | Detalle |
|---|---|
| Código | BAJ-03 |
| Nombre | Reactivación de un estudiante |
| Objetivo | Verificar que un estudiante inactivo se puede reactivar. |
| Rol | Coordinador |
| Datos de prueba | Estudiante DEMO-0001 inactivo |
| Pasos | 1. En el filtro **Estado → Inactivos**, abrir ⋮ en "Demo Prueba Manual" y pulsar **Reactivar**.<br>2. Aceptar la confirmación.<br>3. Volver a **Activos**.<br>4. Opcional: asignarle de nuevo un tutor con **Editar**. |
| Resultado esperado | Paso 2: "¿Deseas reactivar a Demo Prueba Manual? Quedara sin tutor asignado hasta que se le asigne uno.". Paso 3: aparece de nuevo en activos, sin tutor. Paso 4: el tutor asignado queda vigente. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### ALE: alertas manuales

#### ALE-01 · Registrar una alerta manual

| Campo | Detalle |
|---|---|
| Código | ALE-01 |
| Nombre | Alta de alerta manual |
| Objetivo | Verificar el registro de una alerta y su historial inicial. |
| Rol | Coordinador |
| Datos de prueba | Estudiante: Valeria Ochoa Benítez; Nivel: Medio; Fuente de detección: `[DEMO] Reporte de orientación`; Motivo: `[DEMO] Inasistencia a dos sesiones de tutoría` |
| Pasos | 1. En **Alertas Tempranas**, pulsar **Registrar alerta**.<br>2. Buscar "ochoa" en el campo Estudiante y seleccionarla.<br>3. Llenar el nivel, la fuente y el motivo.<br>4. Pulsar **Guardar**.<br>5. Abrir **Ver detalle** de la alerta nueva. |
| Resultado esperado | Paso 4: "Alerta registrada para Valeria Ochoa Benítez.". La alerta aparece con origen Manual y estado Abierta. Paso 5: el "Historial de estados" tiene un registro inicial con el usuario que la creó. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### ALE-02 · Validación de la alerta

| Campo | Detalle |
|---|---|
| Código | ALE-02 |
| Nombre | Alerta incompleta |
| Objetivo | Verificar que no se registra una alerta sin los datos mínimos. |
| Rol | Coordinador |
| Datos de prueba | Motivo `ab`; sin estudiante |
| Pasos | 1. Pulsar **Registrar alerta**.<br>2. Escribir solo el motivo `ab` y guardar. |
| Resultado esperado | "Selecciona al estudiante y el nivel, y escribe el motivo y la fuente de detección (mínimo 3 caracteres)." No se crea la alerta. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### ALE-03 · Alerta registrada por el tutor

| Campo | Detalle |
|---|---|
| Código | ALE-03 |
| Nombre | El tutor registra alertas solo de sus estudiantes |
| Objetivo | Verificar el alcance del tutor al registrar alertas. |
| Rol | Tutor |
| Datos de prueba | Estudiante: Daniela Fuentes; Nivel: Bajo; Fuente: `[DEMO] Entrevista de tutoría`; Motivo: `[DEMO] Reporta cambio de horario laboral` |
| Pasos | 1. Como tutor, pulsar **Registrar alerta**.<br>2. En el campo Estudiante, buscar "ochoa".<br>3. Buscar "fuentes", seleccionar a Daniela, llenar los datos y guardar. |
| Resultado esperado | Paso 2: "Sin coincidencias" (Valeria no es su estudiante). Paso 3: "Alerta registrada para Daniela Fuentes Arriaga.". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### EAL: cambios de estado de alertas

#### EAL-01 · Pasar una alerta a seguimiento

| Campo | Detalle |
|---|---|
| Código | EAL-01 |
| Nombre | Cambio de estado con comentario |
| Objetivo | Verificar el cambio de estado y su registro en el historial. |
| Rol | Coordinador |
| Datos de prueba | Alerta creada en ALE-01; nuevo estado: En seguimiento; comentario `[DEMO] Se contacta a la estudiante` |
| Pasos | 1. Abrir **Ver detalle** de la alerta de ALE-01.<br>2. En "Nuevo estado", elegir En seguimiento y escribir el comentario.<br>3. Pulsar **Guardar estado**. |
| Resultado esperado | "La alerta de Valeria Ochoa Benítez quedó en seguimiento.". El "Historial de estados" muestra el cambio Abierta → En seguimiento, con el autor y el comentario entre «». |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EAL-02 · Cerrar y descartar

| Campo | Detalle |
|---|---|
| Código | EAL-02 |
| Nombre | Estados Cerrada y Descartada |
| Objetivo | Verificar los estados de resolución y su efecto en las notificaciones. |
| Rol | Coordinador |
| Datos de prueba | Alerta de ALE-01 → Cerrada; alerta de ALE-03 → Descartada |
| Pasos | 1. Cambiar la alerta de ALE-01 a Cerrada.<br>2. Cambiar la alerta de ALE-03 a Descartada.<br>3. Recargar y abrir la campana de notificaciones.<br>4. Filtrar las alertas por estado Cerrada y luego Descartada. |
| Resultado esperado | Pasos 1 y 2: mensajes "…quedó cerrada." y "…quedó descartada.". Paso 3: ninguna de las dos aparece en la campana. Paso 4: cada una aparece en su filtro, con todo su historial conservado. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### EAL-03 · Detalle de una alerta con evaluación

| Campo | Detalle |
|---|---|
| Código | EAL-03 |
| Nombre | Detalle de alerta automática |
| Objetivo | Verificar que el detalle muestra la evaluación de riesgo y las intervenciones ligadas. |
| Rol | Coordinador |
| Datos de prueba | Alerta de Valeria Ochoa "Baja calificación" |
| Pasos | 1. Abrir **Ver detalle** de esa alerta. |
| Resultado esperado | Aparecen tres secciones:<br>- "Evaluación de riesgo", con la fecha y líneas de indicadores con su umbral (activado / no activado);<br>- "Historial de estados": "Alerta generada", firmada por "Sistema", y "Se programa tutoría";<br>- "Intervenciones ligadas": la Tutoría académica realizada. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### INT: intervenciones y seguimiento

#### INT-01 · Asignar una intervención desde una alerta

| Campo | Detalle |
|---|---|
| Código | INT-01 |
| Nombre | Intervención ligada a una alerta |
| Objetivo | Verificar la creación de una intervención desde Alertas Tempranas. |
| Rol | Coordinador |
| Datos de prueba | Alerta de Mateo Cabrera "El docente reporta…"; Tipo: Tutoría académica; Fecha: mañana; Responsable: usuario Laura Méndez Ortiz; Notas: `[DEMO] Revisar entregas pendientes` |
| Pasos | 1. En esa alerta, pulsar **Asignar intervención**.<br>2. Guardar sin llenar nada.<br>3. Llenar los datos de prueba y pulsar **Guardar**.<br>4. Abrir **Ver detalle** de la alerta. |
| Resultado esperado | Paso 2: "Completa el tipo, la fecha y el responsable para guardar la intervención.". Paso 3: 'Intervención "Tutoría académica" programada para Mateo Cabrera Villalobos el {fecha}.'. Paso 4: aparece en "Intervenciones ligadas". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-02 · Registrar una intervención con responsable externo

| Campo | Detalle |
|---|---|
| Código | INT-02 |
| Nombre | Alta desde la página Intervenciones |
| Objetivo | Verificar el registro con responsable externo y alerta opcional. |
| Rol | Coordinador |
| Datos de prueba | Estudiante: Emilio Robles Zamora; Tipo: Canalización a trabajo social; Fecha: dentro de una semana; Responsable: externo `[DEMO] Departamento de Trabajo Social`; Alerta relacionada: la de Emilio |
| Pasos | 1. En **Intervenciones**, pulsar **Registrar intervención**.<br>2. Guardar sin datos.<br>3. Llenar los datos de prueba y guardar. |
| Resultado esperado | Paso 2: "Selecciona estudiante, tipo, fecha y responsable para guardar la intervención.". Paso 3: 'Intervención "Canalización a trabajo social" programada para Emilio Robles Zamora.'. Aparece con estado Programada. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-03 · Notas de seguimiento

| Campo | Detalle |
|---|---|
| Código | INT-03 |
| Nombre | Agregar seguimiento |
| Objetivo | Verificar el registro de notas de seguimiento. |
| Rol | Coordinador |
| Datos de prueba | Intervención de INT-02; nota `[DEMO] Se agenda primera cita` |
| Pasos | 1. Pulsar **Ver / seguimiento (0)** en la intervención de INT-02.<br>2. Pulsar **Agregar nota** con la nota vacía.<br>3. Escribir la nota de prueba y pulsar **Agregar nota**.<br>4. Cerrar el detalle. |
| Resultado esperado | Paso 2: "Escribe la nota de seguimiento (mínimo 3 caracteres).". Paso 3: la nota aparece con autor y fecha. Paso 4: el botón de la fila muestra "Ver / seguimiento (1)". |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-04 · Editar datos de la intervención

| Campo | Detalle |
|---|---|
| Código | INT-04 |
| Nombre | Edición de una intervención |
| Objetivo | Verificar la edición y la validación de cambios vacíos. |
| Rol | Coordinador |
| Datos de prueba | Intervención de INT-02; nueva fecha: dentro de dos semanas |
| Pasos | 1. En el detalle, pulsar **Editar datos**.<br>2. Pulsar **Guardar** sin cambios.<br>3. Cambiar la fecha programada y guardar. |
| Resultado esperado | Paso 2: "No realizaste cambios.". Paso 3: "Intervención actualizada." y se ve la fecha nueva. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-05 · Flujo de estados hasta Realizada

| Campo | Detalle |
|---|---|
| Código | INT-05 |
| Nombre | Programada → En proceso → Realizada |
| Objetivo | Verificar el flujo de estados, la fecha de realización y el resultado. |
| Rol | Coordinador |
| Datos de prueba | Intervención de INT-01 (Mateo); resultado: Mejoró |
| Pasos | 1. Abrir **Ver / seguimiento** de la intervención de INT-01.<br>2. Cambiar el estado a En proceso y pulsar **Guardar estado**.<br>3. Elegir Realizada, borrar la fecha de realización (si la tiene) y guardar.<br>4. Elegir como fecha de realización la de hoy, el resultado Mejoró y guardar.<br>5. Intentar elegir una fecha futura en "Fecha de realización". |
| Resultado esperado | Paso 2: "Intervención de Mateo Cabrera Villalobos: En proceso." (o texto equivalente con el estado). Paso 3: "Indica la fecha en que se realizó.". Paso 4: queda Realizada con el resultado Mejoró. Paso 5: el selector no permite fechas posteriores a hoy. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-06 · Estados finales

| Campo | Detalle |
|---|---|
| Código | INT-06 |
| Nombre | Cancelada y Realizada son finales |
| Objetivo | Verificar que una intervención finalizada no se puede reabrir. |
| Rol | Coordinador |
| Datos de prueba | Intervención de INT-02 → Cancelada; intervención de INT-05 (Realizada) |
| Pasos | 1. Cambiar la intervención de INT-02 a Cancelada.<br>2. Abrir de nuevo su detalle y buscar la sección de cambio de estado.<br>3. Abrir el detalle de la intervención de INT-05 (Realizada). |
| Resultado esperado | Paso 1: se guarda como Cancelada. Paso 2: no aparece la sección de cambio de estado. Paso 3: la sección se titula "Corregir fecha o resultado" y solo ofrece el estado Realizada; no permite volver a Programada ni a En proceso. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### INT-07 · Intervenciones del tutor

| Campo | Detalle |
|---|---|
| Código | INT-07 |
| Nombre | El tutor registra intervenciones de sus estudiantes |
| Objetivo | Verificar el alcance del tutor en intervenciones. |
| Rol | Tutor |
| Datos de prueba | Estudiante: Daniela Fuentes; Tipo: Comunicación con tutores; Fecha: mañana; Responsable: Laura Méndez Ortiz |
| Pasos | 1. Como tutor, pulsar **Registrar intervención**.<br>2. Buscar "robles" en Estudiante.<br>3. Seleccionar a Daniela, llenar los datos y guardar. |
| Resultado esperado | Paso 2: Emilio Robles no aparece. Paso 3: la intervención se registra como Programada. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

### SEG: seguridad y restricciones de acceso

#### SEG-01 · API sin token

| Campo | Detalle |
|---|---|
| Código | SEG-01 |
| Nombre | La API exige autenticación |
| Objetivo | Verificar que los datos no son accesibles sin sesión. |
| Rol | Ninguno |
| Datos de prueba | — |
| Pasos | 1. En un navegador sin sesión, o con `curl`, abrir <http://localhost:3000/api/v1/estudiantes>. |
| Resultado esperado | Respuesta 401 con el mensaje "Sesión inválida o expirada". No se muestran datos. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### SEG-02 · Perfil de un estudiante ajeno

| Campo | Detalle |
|---|---|
| Código | SEG-02 |
| Nombre | El tutor no accede a perfiles fuera de su alcance |
| Objetivo | Verificar la restricción por URL directa. |
| Rol | Tutor |
| Datos de prueba | Perfil de Valeria Ochoa (id 3, tutor Héctor) |
| Pasos | 1. Como tutor, abrir <http://localhost:4200/perfil-estudiante/3>. |
| Resultado esperado | Se muestra "Estudiante no encontrado" y ningún dato de Valeria. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### SEG-03 · Alerta de un estudiante ajeno

| Campo | Detalle |
|---|---|
| Código | SEG-03 |
| Nombre | El tutor no accede a alertas fuera de su alcance |
| Objetivo | Verificar la restricción del detalle de alertas por URL. |
| Rol | Tutor |
| Datos de prueba | Alerta id 2 (Valeria Ochoa) |
| Pasos | 1. Como tutor, abrir <http://localhost:4200/alertas?alerta=2>. |
| Resultado esperado | Se muestra "Alerta no encontrada" y no se ve el detalle. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### SEG-04 · Operación de gestión por API con rol de tutor

| Campo | Detalle |
|---|---|
| Código | SEG-04 |
| Nombre | La API rechaza operaciones no permitidas |
| Objetivo | Verificar que la restricción también existe en el servidor y no solo en la interfaz. |
| Rol | Tutor |
| Datos de prueba | Swagger (<http://localhost:3000/api/docs>) |
| Pasos | 1. En Swagger, iniciar sesión como tutor con `POST /auth/login` y autorizar con el token. **No incluya el token en evidencias.**<br>2. Ejecutar `POST /estudiantes` con cualquier cuerpo válido.<br>3. Ejecutar `GET /usuarios`. |
| Resultado esperado | Ambas responden 403 con el mensaje "No tiene permisos para realizar esta operación". No se crea ningún registro. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

#### SEG-05 · Contraseñas no expuestas

| Campo | Detalle |
|---|---|
| Código | SEG-05 |
| Nombre | Sin secretos en respuestas ni en el repositorio |
| Objetivo | Verificar que las respuestas no incluyen contraseñas ni hashes, y que el repositorio no contiene secretos. |
| Rol | Administrador |
| Datos de prueba | — |
| Pasos | 1. En Swagger, como administrador, ejecutar `GET /usuarios` y revisar la respuesta.<br>2. En la carpeta del proyecto, ejecutar `git ls-files \| grep -E '(^\|/)\.env$\|\.credenciales'`. |
| Resultado esperado | Paso 1: los usuarios se listan sin ningún campo de contraseña ni hash. Paso 2: el comando no imprime nada; ni `.env` ni archivos de credenciales están en el repositorio. |
| Resultado obtenido | |
| Estado | ☐ Aprobada ☐ Fallida ☐ No ejecutada |

---

## 6. Evidencias (capturas de pantalla)

Recomendaciones generales:

- Capture la ventana completa del navegador, con la **barra de direcciones visible**, para que se vea la URL.
- Nombre cada archivo con el código de la prueba: `AUT-01.png`, `PER-05.png`, …
- **No capture** contraseñas escritas, el valor de `satade_token`, tokens en Swagger ni el contenido de `backend/.env`.
- Si una prueba falla, capture el mensaje de error y, si aplica, la consola del navegador (F12 → Consola).

| Evidencia | Prueba | Qué debe verse |
|---|---|---|
| Inicio de sesión | AUT-01, AUT-02 | Formulario con el correo (contraseña oculta) y el mensaje de error en AUT-02 |
| Dashboard | DAS-01, DAS-02 | Distribución de riesgo, alertas recientes y seguimiento, con el nombre del usuario en la cabecera |
| Registro de estudiante | EST-01, EST-02, EST-04, EST-06 | Formulario lleno, mensaje de éxito, mensajes de validación y error de matrícula duplicada |
| Alertas | ALE-01, EAL-01, EAL-03 | Lista de alertas, mensaje de registro y detalle con historial de estados |
| Intervenciones | INT-01, INT-03, INT-05 | Intervención creada, notas de seguimiento y estado Realizada con resultado |
| Reportes | REP-01, REP-03, REP-04 | Página de reportes, CSV abierto en la hoja de cálculo y PDF generado |
| Restricciones de permisos | PER-03, PER-04, PER-05, SEG-02, SEG-03 | Lista del tutor sin opciones de gestión, redirección a `/home` y mensajes "no encontrado" |

---

## 7. Limitaciones conocidas

Comportamientos actuales del sistema. No son fallos de las pruebas.

| Tema | Situación actual |
|---|---|
| Promedio y asistencia | La lista de estudiantes y el perfil muestran "—": la institución aún no aprobó las fórmulas y el sistema no las inventa. |
| Calificaciones y asistencias | Están en la base y se consultan por la API (PRF-04). La interfaz no las muestra una por una ni tiene pantallas para capturarlas. |
| Alertas automáticas y modelo predictivo | El sistema no genera alertas automáticas ni predice riesgo. Las alertas "Automática" y las evaluaciones de riesgo vienen del seed; el modelo está previsto para una etapa posterior. |
| Administración de usuarios | Solo por API (`/usuarios`, rol administrador) y por el comando `usuarios:contrasena`. No hay pantalla, y por eso administrador y coordinador ven la misma interfaz. |
| Recuperación de contraseña | No envía correos; indica que se contacte al administrador. |
| Exportación PDF | Usa la impresión del navegador ("Guardar como PDF"); no hay un PDF generado en el servidor. |
| Paginación | Las listas muestran 10 registros por página. Con los datos del seed (4 estudiantes, 5 alertas, 6 intervenciones) no hay segunda página (ver sección 8). |
| Alertas por periodo | Una alerta solo se cuenta en un periodo si su fecha cae dentro de él. Las alertas creadas durante las pruebas tienen la fecha del día y no corresponden a ningún periodo del seed, así que no cambian esa gráfica. |
| Motivo de baja | La baja no pide motivo; la institución aún no definió el catálogo. |

---

## 8. Hoja resumen de resultados

| Grupo | Pruebas | Aprobadas | Fallidas | No ejecutadas |
|---|---|---|---|---|
| AUT | 8 | | | |
| PER | 5 | | | |
| DAS | 5 | | | |
| NOT | 3 | | | |
| REP | 5 | | | |
| BUS | 6 | | | |
| PRF | 4 | | | |
| EST | 6 | | | |
| EDI | 3 | | | |
| TUT | 2 | | | |
| BAJ | 3 | | | |
| ALE | 3 | | | |
| EAL | 3 | | | |
| INT | 7 | | | |
| SEG | 5 | | | |
| **Total** | **68** | | | |

**Pruebas que no pueden realizarse con los datos actuales:**

- **Paginación** (pasar a una segunda página de estudiantes, alertas o intervenciones): requiere más de 10 registros. Para probarla se pueden registrar más estudiantes de demostración con EST-01, o pedir al equipo de desarrollo un conjunto ampliado de datos marcados como `DEMO`.
- **Generación automática de alertas** y **modelo predictivo:** no están implementados (sección 7).

Evaluador: ______________________  Fecha: ____________  Firma: ______________
