#!/bin/sh
# Arranque del contenedor de la API (instalacion de demostracion).
# 1. Lee los secretos generados en el volumen (nunca los imprime).
# 2. Aplica las migraciones y el seed (ambos idempotentes).
# 3. Habilita las cuentas de demostracion que aun no tienen contrasena
#    (solo la primera vez muestra las credenciales).
# 4. Arranca la API.
set -eu

. /app/docker/entorno.sh

echo "SATADE: aplicando migraciones..."
npx prisma migrate deploy

echo "SATADE: cargando datos ficticios de demostracion (seed)..."
npx prisma db seed

echo "SATADE: cuentas de demostracion..."
node dist/cli/demo.js

echo "SATADE: iniciando la API en el puerto ${PORT:-3000}..."
exec node dist/main.js
