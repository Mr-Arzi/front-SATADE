#!/usr/bin/env bash
# Crea el rol y las bases de DESARROLLO de SATADE en el PostgreSQL local.
#
#   bash backend/scripts/db-setup-local.sh      (pide la contrasena de sudo)
#
# - No borra ni modifica bases, roles o contrasenas existentes.
# - Genera una contrasena aleatoria y la guarda solo en backend/.env.
# - CREATEDB es necesario para la base "shadow" de `prisma migrate dev`.
#   No use este rol en produccion.
set -euo pipefail

BACKEND_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$BACKEND_DIR/.env"
ROLE=satade
PORT="${PGPORT:-5432}"

if [[ $EUID -eq 0 ]]; then
  echo "Ejecute el script como su usuario normal (sin sudo)." >&2
  exit 1
fi

as_postgres() { sudo -u postgres psql -p "$PORT" -v ON_ERROR_STOP=1 -X -q "$@"; }

sudo -v

role_exists=$(cd /tmp && as_postgres -Atc "SELECT 1 FROM pg_roles WHERE rolname='$ROLE'")
env_has_url=0
[[ -f "$ENV_FILE" ]] && grep -q '^DATABASE_URL=' "$ENV_FILE" && env_has_url=1

if [[ "$role_exists" != "1" ]]; then
  if [[ $env_has_url -eq 1 ]]; then
    echo "backend/.env ya define DATABASE_URL pero el rol '$ROLE' no existe. Revise el archivo." >&2
    exit 1
  fi
  PASSWORD="$(openssl rand -hex 24)"
  # La contrasena viaja por stdin para que no aparezca en la lista de procesos.
  (cd /tmp && as_postgres <<SQL
SET log_statement = 'none';
CREATE ROLE $ROLE LOGIN CREATEDB PASSWORD '$PASSWORD';
SQL
  )
  # Nuevo .env a partir del ejemplo, sin sus URL ilustrativas.
  [[ -f "$ENV_FILE" ]] || grep -vE '^((TEST_)?DATABASE_URL|JWT_SECRET)=' "$BACKEND_DIR/.env.example" > "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  {
    echo
    echo "DATABASE_URL=postgresql://$ROLE:$PASSWORD@localhost:$PORT/satade?schema=public"
    echo "TEST_DATABASE_URL=postgresql://$ROLE:$PASSWORD@localhost:$PORT/satade_test?schema=public"
  } >> "$ENV_FILE"
  if ! grep -q '^JWT_SECRET=' "$ENV_FILE"; then
    echo "JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')" >> "$ENV_FILE"
  fi
  echo "Rol '$ROLE' creado y credenciales guardadas en backend/.env"
elif [[ $env_has_url -eq 0 ]]; then
  echo "El rol '$ROLE' ya existe pero backend/.env no tiene DATABASE_URL." >&2
  echo "Agregue DATABASE_URL y TEST_DATABASE_URL manualmente (ver .env.example)." >&2
  exit 1
else
  echo "El rol '$ROLE' ya existe; se conserva."
fi

for db in satade satade_test; do
  exists=$(cd /tmp && as_postgres -Atc "SELECT 1 FROM pg_database WHERE datname='$db'")
  if [[ "$exists" == "1" ]]; then
    echo "La base '$db' ya existe; se conserva."
  else
    (cd /tmp && as_postgres -c "CREATE DATABASE $db OWNER $ROLE ENCODING 'UTF8' TEMPLATE template0")
    echo "Base '$db' creada."
  fi
done

echo "Listo."
