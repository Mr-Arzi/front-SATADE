#!/usr/bin/env bash
# Inicia SATADE en local: comprueba PostgreSQL, compila y arranca la API
# (http://localhost:3000) y el frontend (http://localhost:4200).
#
# - No crea, borra ni modifica bases de datos; no ejecuta seeds ni migraciones
#   (si hay migraciones pendientes, se detiene y lo indica).
# - No imprime contraseñas ni secretos.
# - Los registros quedan en .satade/logs/ y los PID en .satade/run/.
# Para detener: ./detener-satade.sh
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$RAIZ/backend"
FRONTEND="$RAIZ/frontsatade"
ESTADO="$RAIZ/.satade"
mkdir -p "$ESTADO/logs" "$ESTADO/run"

PUERTO_API=3000
PUERTO_WEB=4200

ok()    { printf '  \033[32m✔\033[0m %s\n' "$1"; }
aviso() { printf '  \033[33m!\033[0m %s\n' "$1"; }
fallo() { printf '  \033[31m✘\033[0m %s\n' "$1" >&2; exit 1; }
puerto_ocupado() { ss -ltn "sport = :$1" | grep -q LISTEN; }
vivo() { [[ -f "$1" ]] && kill -0 "$(cat "$1")" 2>/dev/null; }

echo "SATADE: comprobaciones previas"

# 1. Node.js 24 (obligatorio para el backend)
if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh" >/dev/null
  nvm use 24 >/dev/null 2>&1 || fallo "Node.js 24 no está instalado en nvm. Ejecute: nvm install 24"
fi
[[ "$(node -v 2>/dev/null)" == v24.* ]] || fallo "Se necesita Node.js 24 (actual: $(node -v 2>/dev/null || echo 'ninguno'))."
ok "Node.js $(node -v)"

# 2. PostgreSQL
if ! pg_isready -h localhost -p 5432 -q; then
  fallo "PostgreSQL no responde en localhost:5432. Inícielo con: sudo systemctl start postgresql"
fi
ok "PostgreSQL disponible en localhost:5432"

# 3. Configuración y dependencias
[[ -f "$BACKEND/.env" ]] || fallo "Falta backend/.env (ver README.md, sección Instalación)."
ok "backend/.env presente"
for dir in "$BACKEND" "$FRONTEND"; do
  if [[ ! -d "$dir/node_modules" ]]; then
    aviso "Instalando dependencias en $(basename "$dir") (solo la primera vez)..."
    (cd "$dir" && npm ci --no-audit --no-fund >"$ESTADO/logs/npm-$(basename "$dir").log" 2>&1) \
      || fallo "npm ci falló en $(basename "$dir"); ver .satade/logs/npm-$(basename "$dir").log"
  fi
done
ok "Dependencias instaladas"

# 4. Migraciones (solo se comprueban)
if ! (cd "$BACKEND" && npx prisma migrate status >/dev/null 2>&1); then
  fallo "La base no está al día con las migraciones o no es accesible. Revise con: cd backend && npm run db:status"
fi
ok "Base de datos al día con las migraciones"

# 5. Puertos
if vivo "$ESTADO/run/backend.pid" || vivo "$ESTADO/run/frontend.pid"; then
  fallo "SATADE ya está en marcha. Deténgalo primero con ./detener-satade.sh"
fi
puerto_ocupado $PUERTO_API && fallo "El puerto $PUERTO_API está ocupado por otro proceso (ss -ltnp | grep :$PUERTO_API)."
puerto_ocupado $PUERTO_WEB && fallo "El puerto $PUERTO_WEB está ocupado por otro proceso (ss -ltnp | grep :$PUERTO_WEB)."
ok "Puertos $PUERTO_API y $PUERTO_WEB libres"

echo "SATADE: arranque"

# 6. API (compilada; usa la configuración de backend/.env)
echo "  Compilando la API..."
(cd "$BACKEND" && npm run build >"$ESTADO/logs/backend-build.log" 2>&1) \
  || fallo "La compilación de la API falló; ver .satade/logs/backend-build.log"
(cd "$BACKEND"; setsid node dist/main.js >"$ESTADO/logs/backend.log" 2>&1 & echo $! >"$ESTADO/run/backend.pid")

# 7. Frontend (servidor de desarrollo de Angular)
(cd "$FRONTEND"; setsid npx ng serve --port $PUERTO_WEB --no-open >"$ESTADO/logs/frontend.log" 2>&1 & echo $! >"$ESTADO/run/frontend.pid")

esperar() { # url, nombre, segundos, archivo pid
  for _ in $(seq 1 "$3"); do
    curl -sf -o /dev/null "$1" && { ok "$2 responde: $1"; return 0; }
    vivo "$4" || fallo "$2 se detuvo al arrancar; ver .satade/logs/"
    sleep 1
  done
  fallo "$2 no respondió en $3 s; ver .satade/logs/"
}
esperar "http://localhost:$PUERTO_API/api/v1/health" "API" 60 "$ESTADO/run/backend.pid"
esperar "http://localhost:$PUERTO_WEB/" "Frontend" 180 "$ESTADO/run/frontend.pid"

cat <<EOF

SATADE está en marcha.
  Aplicación:   http://localhost:$PUERTO_WEB
  API:          http://localhost:$PUERTO_API/api/v1   (salud: /api/v1/health)
  Swagger:      http://localhost:$PUERTO_API/api/docs (si SWAGGER_ENABLED=true)
  Registros:    .satade/logs/backend.log y .satade/logs/frontend.log
  Cuentas:      ver GUIA-DEMOSTRACION.md
Para detener: ./detener-satade.sh
EOF
