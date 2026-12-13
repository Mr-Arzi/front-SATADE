-- ════════════════════════════════════════════════════════════════════════════
-- REVERSION de 20261130230000_credenciales_usuario (Bloque 4)
--
-- Procedimiento: ver README, seccion "Revertir una migracion".
--   npx prisma db execute --file prisma/rollback/20261130230000_credenciales_usuario.down.sql
--
-- Efecto sobre los datos: se pierde la fecha del ultimo cambio de contrasena,
-- por lo que los tokens emitidos antes de un cambio volverian a ser validos
-- hasta su expiracion. El codigo de la API del Bloque 4 requiere la columna:
-- revierta tambien el codigo.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations"
                 WHERE "migration_name" = '20261130230000_credenciales_usuario' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION 'La migracion 20261130230000_credenciales_usuario no esta aplicada en esta base.';
  END IF;
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" > '20261130230000_credenciales_usuario') THEN
    RAISE EXCEPTION 'Hay migraciones posteriores aplicadas; reviertalas primero.';
  END IF;
END $$;

ALTER TABLE "usuarios" DROP COLUMN "credenciales_actualizadas_en";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261130230000_credenciales_usuario';

COMMIT;
