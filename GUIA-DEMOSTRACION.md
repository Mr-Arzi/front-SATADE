# SATADE: guía de demostración local

Esta guía explica cómo instalar y encender SATADE, cómo entrar y qué probar. El detalle técnico de cada paso está en [`README.md`](README.md).

## 0. Instalación en otra computadora (una sola vez)

Requisitos: Linux o macOS (en Windows, WSL 2), Git, [nvm](https://github.com/nvm-sh/nvm), PostgreSQL 16 en marcha, permiso de `sudo` e Internet durante la instalación.

```bash
# 1. Código (rama develop)
git clone -b develop https://github.com/Mr-Arzi/front-SATADE.git
cd front-SATADE

# 2. Backend: Node 24, dependencias, base de datos y configuración
cd backend
nvm install 24 && nvm use 24
npm ci
bash scripts/db-setup-local.sh   # crea el rol "satade", las bases satade y satade_test, y backend/.env con secretos aleatorios
npm run db:deploy                # crea las tablas (migraciones)
npm run db:seed                  # datos FICTICIOS de demostración (ejecutarlo de nuevo no duplica)

# 3. Contraseñas: el seed crea las cuentas SIN contraseña; asígnelas (se piden ocultas, dos veces, mínimo 12 caracteres)
npm run usuarios:contrasena -- admin@universidad.example
npm run usuarios:contrasena -- coordinacion@universidad.example
npm run usuarios:contrasena -- laura.mendez@universidad.example

# 4. Frontend
cd ../frontsatade
npm ci
cd ..

# 5. Encender
./iniciar-satade.sh
```

Después abra <http://localhost:4200> y entre con una de las cuentas a las que asignó contraseña.

- `db-setup-local.sh` no borra ni modifica bases o roles existentes. Si PostgreSQL ya tiene un rol `satade`, el script se detiene y explica qué hacer.
- Las contraseñas que elija no se guardan en ningún archivo, solo su hash en la base: anótelas en un lugar seguro.
- En la otra computadora solo existirán los datos del seed: 4 estudiantes con historial académico, alertas e intervenciones. Los registros `VAL-…` de esta computadora no se copian.

## 1. Servicios y direcciones

| Servicio | Dirección | Cómo se enciende |
|---|---|---|
| PostgreSQL 16 (base `satade`) | `localhost:5432` | Servicio del sistema; arranca solo con el equipo |
| API de SATADE (NestJS) | <http://localhost:3000/api/v1> (salud: <http://localhost:3000/api/v1/health>) | `./iniciar-satade.sh` |
| Aplicación web (Angular) | **<http://localhost:4200>** | `./iniciar-satade.sh` |
| Documentación de la API (Swagger) | <http://localhost:3000/api/docs> | Con la API (solo en desarrollo) |

## 2. Iniciar

Desde la carpeta del proyecto (`front-SATADE/`):

```bash
./iniciar-satade.sh
```

El script:
1. Comprueba Node.js 24, PostgreSQL, `backend/.env`, las dependencias, que la base esté al día con las migraciones y que los puertos 3000 y 4200 estén libres.
2. Compila y arranca la API, y después arranca la aplicación web.
3. Espera a que ambas respondan y muestra las direcciones. Tarda alrededor de un minuto.

No crea, borra ni modifica bases de datos, ni ejecuta seeds o migraciones. Si algo falta, se detiene y dice qué hacer.

Después abra **<http://localhost:4200>** en el navegador.

Si PostgreSQL estuviera apagado, el script lo indica. Para encenderlo:

```bash
sudo systemctl start postgresql
```

## 3. Detener

```bash
./detener-satade.sh
```

Detiene la aplicación web y la API, incluidos sus procesos hijos. PostgreSQL sigue encendido porque es un servicio del sistema; si se desea apagarlo: `sudo systemctl stop postgresql`.

Los registros de la última ejecución quedan en `.satade/logs/` (`backend.log`, `frontend.log`).

## 4. Cuentas de demostración

| Rol | Correo | Qué puede hacer |
|---|---|---|
| Administrador | `admin@universidad.example` | Todo: estudiantes, tutores, alertas, intervenciones, reportes |
| Coordinador | `coordinacion@universidad.example` | Igual que el administrador, salvo la administración de usuarios |
| Tutor | `laura.mendez@universidad.example` | Solo sus estudiantes (Daniela Fuentes y Mateo Cabrera): consultar, registrar alertas e intervenciones, ver su dashboard y reportes |

**Contraseñas.** No están en ningún archivo versionado ni en esta guía.

- **En otra computadora:** son las que se asignaron en el paso 3 de la sección 0.
- **En la computadora de desarrollo:** están en `backend/.credenciales-prueba.json`. Ese archivo solo es legible por el usuario del sistema, git lo ignora y no forma parte del repositorio. Para consultarlas:

```bash
cat backend/.credenciales-prueba.json
```

Para asignar una contraseña nueva a una cuenta (se pide oculta y dos veces; mínimo 12 caracteres):

```bash
cd backend
npm run usuarios:contrasena -- coordinacion@universidad.example
```

Las cuentas `hector.navarro@` y `sofia.quintero@universidad.example` (tutores) existen pero no tienen contraseña. Se pueden habilitar con el mismo comando.

Tras 5 intentos fallidos de inicio de sesión en un minuto, la API bloquea la IP durante un minuto (protección contra fuerza bruta).

## 5. Recorrido sugerido

Con **coordinacion@universidad.example**:

1. **Inicio (dashboard):** estudiantes por nivel de riesgo, alertas recientes, seguimiento y carreras con más riesgo. La campana muestra las alertas abiertas.
2. **Estudiantes:**
   - Buscar ("ochoa"), filtrar por carrera o grupo, y ver inactivos.
   - **Agregar Estudiante** abre el formulario de alta.
   - Menú ⋮ de cada fila: **Editar** (datos y tutor asignado), **Dar de baja** y, en la vista de inactivos, **Reactivar**.
3. **Perfil** (clic en el nombre de Daniela Fuentes Arriaga):
   - Histórico académico: periodos cursados con su estado, y materias del periodo más reciente con su estado de inscripción.
   - Historial de tutores.
   - Alertas e intervenciones activas.
4. **Alertas Tempranas:**
   - Filtros; las píldoras Bajo/Medio/Alto filtran por nivel.
   - **Ver detalle** muestra el historial de estados y la evaluación, y permite cambiar el estado.
   - **Registrar alerta** crea una alerta manual.
   - **Asignar intervención** crea una intervención ligada a la alerta.
5. **Intervenciones:**
   - Registrar una intervención, con responsable usuario o externo.
   - Abrir **Ver / seguimiento** para agregar notas, editar los datos y cambiar el estado (Programada → En proceso → Realizada con resultado).
6. **Reportes:**
   - Filtrar por carrera o grupo.
   - **Exportar** (verde) descarga un CSV que abre Excel.
   - **Exportar** (rojo) abre la impresión del navegador para guardar en PDF.
7. **Roles:** cerrar sesión y entrar como **laura.mendez@universidad.example**. Solo ve a sus dos estudiantes y no tiene opciones de alta ni de edición de estudiantes.
8. **Responsive:** en pantallas angostas el menú lateral se abre con ☰.

## 6. Datos que se verán

- Los datos son **ficticios**: el seed de desarrollo y los registros creados durante las pruebas de validación.
- En la computadora de desarrollo, además, hay registros de prueba que se reconocen por:
  - matrículas `VAL-…` (p. ej. "Validación Bloque Cuatro");
  - textos que empiezan con `[VALIDACION …]`.
- No se borraron, para conservar el historial; se pueden usar en la demostración como cualquier otro registro.
- **Promedio y asistencia** aparecen como "—". La institución todavía no aprobó sus fórmulas, así que el sistema no las inventa.
- Las **calificaciones y asistencias** están registradas en la base y se consultan por la API (Swagger: `GET /estudiantes/{id}/historial-academico`). La interfaz todavía no las muestra una por una ni tiene pantallas para capturarlas.
- El **nivel de riesgo** proviene de la evaluación más reciente registrada para cada estudiante. El modelo predictivo está previsto para una etapa posterior.

## 7. Problemas frecuentes

| Síntoma | Solución |
|---|---|
| "PostgreSQL no responde" | `sudo systemctl start postgresql` y volver a ejecutar el script |
| "El puerto 3000/4200 está ocupado" | Otro programa usa el puerto: `ss -ltnp \| grep :4200`. Si es un SATADE anterior, `./detener-satade.sh` |
| "SATADE ya está en marcha" | Ya estaba encendido: abrir <http://localhost:4200>, o detenerlo y volver a iniciarlo |
| "Se necesita Node.js 24" | `nvm install 24` |
| La página dice "Tu sesión expiró" | El token dura 8 horas o la API se reinició con otra configuración: volver a iniciar sesión |
| "Demasiados intentos" | Esperar un minuto |
