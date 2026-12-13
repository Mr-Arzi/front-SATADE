-- ════════════════════════════════════════════════════════════════════════════
-- REVERSION de 20261201000000_gestion_estudiantes (Bloque 5)
--
--   npx prisma db execute --file prisma/rollback/20261201000000_gestion_estudiantes.down.sql
--
-- Solo elimina reglas de integridad; no modifica datos. El codigo del
-- Bloque 5 seguiria aplicando las reglas en el servicio, pero sin el respaldo
-- de la base frente a escrituras concurrentes o externas.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations"
                 WHERE "migration_name" = '20261201000000_gestion_estudiantes' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION 'La migracion 20261201000000_gestion_estudiantes no esta aplicada en esta base.';
  END IF;
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" > '20261201000000_gestion_estudiantes') THEN
    RAISE EXCEPTION 'Hay migraciones posteriores aplicadas; reviertalas primero.';
  END IF;
END $$;

DROP TRIGGER "estudiantes_cambio_carrera_trg" ON "estudiantes";
DROP FUNCTION "satade_estudiante_cambio_carrera"();
DROP TRIGGER "estudiantes_baja_sin_asignacion_trg" ON "estudiantes";
DROP FUNCTION "satade_estudiante_baja_sin_asignacion"();
DROP TRIGGER "asignaciones_tutor_estudiante_activo_trg" ON "asignaciones_tutor";
DROP FUNCTION "satade_asignacion_estudiante_activo"();
ALTER TABLE "estudiantes" DROP CONSTRAINT "estudiantes_inactivo_sin_tutor_chk";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261201000000_gestion_estudiantes';

COMMIT;
