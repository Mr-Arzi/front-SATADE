#!/usr/bin/env bash
# Detiene la API y el frontend de SATADE iniciados con ./iniciar-satade.sh.
# No detiene PostgreSQL (es un servicio del sistema compartido con otras
# aplicaciones): si lo desea, use `sudo systemctl stop postgresql`.
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN="$RAIZ/.satade/run"

detener() { # nombre, archivo pid
  local pid
  if [[ ! -f "$2" ]]; then
    echo "  - $1: no estaba en marcha"
    return
  fi
  pid="$(cat "$2")"
  if kill -0 "$pid" 2>/dev/null; then
    # Cada servicio se inició con setsid: se detiene su grupo de procesos completo.
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
    for _ in $(seq 1 15); do kill -0 "$pid" 2>/dev/null || break; sleep 1; done
    if kill -0 "$pid" 2>/dev/null; then
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
    fi
    echo "  ✔ $1 detenido"
  else
    echo "  - $1: el proceso ya había terminado"
  fi
  rm -f "$2"
}

echo "Deteniendo SATADE..."
detener "Frontend (puerto 4200)" "$RUN/frontend.pid"
detener "API (puerto 3000)" "$RUN/backend.pid"
echo "Listo. PostgreSQL sigue en marcha."
