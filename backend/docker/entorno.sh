# Variables de conexion a partir de los secretos del volumen /secretos.
# Se carga con `.` desde entrypoint.sh y regenerar-contrasenas.sh; nunca
# imprime los secretos.
DB_PASSWORD="$(cat /secretos/db_password)"
export DATABASE_URL="postgresql://satade:${DB_PASSWORD}@db:5432/satade?schema=public"
JWT_SECRET="$(cat /secretos/jwt_secret)"
export JWT_SECRET
unset DB_PASSWORD
