#!/bin/sh
# Genera contrasenas NUEVAS para las 3 cuentas de demostracion y las muestra
# una sola vez. Las anteriores dejan de funcionar.
#
#   docker compose exec backend docker/regenerar-contrasenas.sh
set -eu
cd /app
. /app/docker/entorno.sh
exec node dist/cli/demo.js --regenerar
