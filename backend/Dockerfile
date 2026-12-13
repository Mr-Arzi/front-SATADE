# API de SATADE para la instalacion de demostracion (docker-compose.yml).
FROM node:24-bookworm-slim

# OpenSSL: lo requiere el motor de esquemas de Prisma (migraciones).
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependencias (incluye las de desarrollo: prisma CLI y tsx para migraciones y seed).
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

COPY . .
# Cliente de Prisma, compilacion y descarga del motor de esquemas en la imagen
# (asi el contenedor no necesita Internet al arrancar).
RUN npx prisma generate \
 && npm run build \
 && npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script > /dev/null \
 && chmod +x docker/*.sh

ENV NODE_ENV=production \
    PRISMA_HIDE_UPDATE_MESSAGE=true \
    NPM_CONFIG_UPDATE_NOTIFIER=false
USER node
EXPOSE 3000
ENTRYPOINT ["/app/docker/entrypoint.sh"]
