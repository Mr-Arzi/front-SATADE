-- ════════════════════════════════════════════════════════════════════════════
-- Migracion 3 · Credenciales de usuario (Bloque 4: autenticacion)
--
-- Agrega la fecha del ultimo cambio de contrasena. La API rechaza los JWT
-- emitidos antes de esa fecha (revocacion al cambiar la contrasena).
-- Columna opcional: las filas existentes quedan en NULL (no se inventan datos).
-- Reversion: prisma/rollback/20261130230000_credenciales_usuario.down.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

ALTER TABLE "usuarios" ADD COLUMN "credenciales_actualizadas_en" TIMESTAMPTZ(6);

COMMIT;
