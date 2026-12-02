-- ════════════════════════════════════════════════════════════════════════════
-- REVERSION de 20261130180000_consolidacion_modelo (Bloque 3)
--
-- Prisma Migrate no genera migraciones "down". Procedimiento (ver README,
-- seccion "Revertir una migracion"):
--
--   1. Respaldo:      pg_dump -Fc "$DATABASE_URL" > respaldo.dump
--   2. Reversion:     npx prisma db execute --file prisma/rollback/20261130180000_consolidacion_modelo.down.sql
--   3. Codigo:        volver al schema.prisma del Bloque 2 y retirar la carpeta
--                     prisma/migrations/20261130180000_consolidacion_modelo
--                     (si no, `migrate deploy` la volveria a aplicar).
--   4. Comprobacion:  npx prisma migrate status
--
-- El script solo revierte si no hay perdida de informacion. Si existen datos
-- que el modelo anterior no puede representar, ABORTA sin cambios e indica
-- que decision tomar. Todo se ejecuta en una transaccion.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. Precondiciones ───────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations"
                 WHERE "migration_name" = '20261130180000_consolidacion_modelo' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION 'La migracion 20261130180000_consolidacion_modelo no esta aplicada en esta base.';
  END IF;
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" > '20261130180000_consolidacion_modelo') THEN
    RAISE EXCEPTION 'Hay migraciones posteriores aplicadas; reviertalas primero.';
  END IF;
  IF EXISTS (SELECT 1 FROM "alertas" WHERE "origen" = 'MANUAL') THEN
    RAISE EXCEPTION 'Existen alertas MANUALES: el modelo anterior exige evaluacion en todas las alertas. Decida que hacer con ellas antes de revertir.';
  END IF;
  IF EXISTS (SELECT 1 FROM "intervenciones" WHERE "estado"::text = 'EN_PROCESO') THEN
    RAISE EXCEPTION 'Existen intervenciones EN_PROCESO, estado que no existe en el modelo anterior. Decida su estado antes de revertir.';
  END IF;
  IF EXISTS (SELECT 1 FROM "intervenciones" WHERE "resultado"::text IN ('SIN_CAMBIOS', 'EMPEORO', 'NO_DETERMINADO')) THEN
    RAISE EXCEPTION 'Existen resultados SIN_CAMBIOS, EMPEORO o NO_DETERMINADO, sin equivalente exacto en el modelo anterior (MEJORO / NO_MEJORO). Decida su valor antes de revertir.';
  END IF;
  -- Las materias con la misma clave en varias carreras se fusionan en una sola
  -- (la clave vuelve a ser unica). Solo es seguro si son la misma materia.
  IF EXISTS (SELECT 1 FROM "materias" GROUP BY "clave" HAVING count(DISTINCT "nombre") > 1) THEN
    RAISE EXCEPTION 'Hay materias con la misma clave y distinto nombre en carreras diferentes; no pueden fusionarse automaticamente.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "inscripciones" i JOIN "materias" m ON m."id" = i."materia_id"
    GROUP BY i."estudiante_id", m."clave", i."periodo_id" HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Un estudiante esta inscrito en dos copias de la misma materia en un periodo; la fusion violaria la unicidad de inscripciones.';
  END IF;
END $$;

-- ── 1. Triggers y funciones nuevos ──────────────────────────────────────────
DROP TRIGGER "usuarios_tutor_con_estudiantes_trg" ON "usuarios";
DROP FUNCTION "satade_tutor_con_estudiantes"();
DROP TRIGGER "asignaciones_tutor_asignador_rol_trg" ON "asignaciones_tutor";
DROP FUNCTION "satade_verificar_rol_asignador"();
DROP TRIGGER "materias_carrera_inmutable_trg" ON "materias";
DROP FUNCTION "satade_materia_carrera_inmutable"();
DROP TRIGGER "inscripciones_misma_carrera_trg" ON "inscripciones";
DROP FUNCTION "satade_inscripcion_misma_carrera"();

-- Version original (Bloque 2) de la verificacion del tutor.
CREATE OR REPLACE FUNCTION "satade_verificar_rol_tutor"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."tutor_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "usuarios" u WHERE u."id" = NEW."tutor_id" AND u."rol" = 'TUTOR'
  ) THEN
    RAISE EXCEPTION 'El usuario % no tiene rol TUTOR', NEW."tutor_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_tutor_rol_chk';
  END IF;
  RETURN NEW;
END;
$$;

-- ── 2. Alertas (todas son AUTOMATICAS: la columna origen es derivable) ─────
ALTER TABLE "alertas" DROP CONSTRAINT "alertas_motivo_no_vacio_chk";
ALTER TABLE "alertas" DROP CONSTRAINT "alertas_origen_manual_chk";
ALTER TABLE "alertas" DROP CONSTRAINT "alertas_origen_automatica_chk";
ALTER TABLE "alertas" DROP CONSTRAINT "alertas_registrado_por_id_fkey";
DROP INDEX "alertas_registrado_por_id_idx";
DROP INDEX "alertas_origen_estado_idx";
ALTER TABLE "alertas"
  DROP COLUMN "fuente_deteccion",
  DROP COLUMN "registrado_por_id",
  DROP COLUMN "origen",
  ALTER COLUMN "evaluacion_id" SET NOT NULL;
DROP TYPE "origen_alerta";

-- ── 3. Materias: fusion de copias por clave y retiro de la carrera ──────────
ALTER TABLE "materias" DROP CONSTRAINT "materias_nombre_no_vacio_chk";
ALTER TABLE "materias" DROP CONSTRAINT "materias_clave_no_vacia_chk";
ALTER TABLE "materias" DROP CONSTRAINT "materias_carrera_id_fkey";

CREATE TEMP TABLE "_materia_principal" ON COMMIT DROP AS
SELECT m."id", min(m."id") OVER (PARTITION BY m."clave") AS "principal_id"
FROM "materias" m;

UPDATE "inscripciones" i
SET "materia_id" = mp."principal_id"
FROM "_materia_principal" mp
WHERE mp."id" = i."materia_id" AND mp."principal_id" <> mp."id";

DELETE FROM "materias" m
USING "_materia_principal" mp
WHERE mp."id" = m."id" AND mp."principal_id" <> mp."id";

DROP INDEX "materias_carrera_id_nombre_key";
DROP INDEX "materias_carrera_id_clave_key";
ALTER TABLE "materias" DROP COLUMN "carrera_id";
CREATE UNIQUE INDEX "materias_clave_key" ON "materias"("clave");

-- ── 4. Enums de intervencion ────────────────────────────────────────────────
-- PostgreSQL no elimina valores de un enum: se recrean los tipos.
ALTER TABLE "intervenciones" ALTER COLUMN "estado" DROP DEFAULT;
CREATE TYPE "estado_intervencion_old" AS ENUM ('PROGRAMADA', 'REALIZADA', 'CANCELADA');
ALTER TABLE "intervenciones" DROP CONSTRAINT "intervenciones_realizada_chk";
ALTER TABLE "intervenciones" DROP CONSTRAINT "intervenciones_resultado_chk";
ALTER TABLE "intervenciones" ALTER COLUMN "estado" TYPE "estado_intervencion_old" USING ("estado"::text::"estado_intervencion_old");
DROP TYPE "estado_intervencion";
ALTER TYPE "estado_intervencion_old" RENAME TO "estado_intervencion";
ALTER TABLE "intervenciones" ALTER COLUMN "estado" SET DEFAULT 'PROGRAMADA';

CREATE TYPE "resultado_intervencion_old" AS ENUM ('MEJORO', 'NO_MEJORO');
ALTER TABLE "intervenciones" ALTER COLUMN "resultado" TYPE "resultado_intervencion_old" USING ("resultado"::text::"resultado_intervencion_old");
DROP TYPE "resultado_intervencion";
ALTER TYPE "resultado_intervencion_old" RENAME TO "resultado_intervencion";

ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_realizada_chk" CHECK (("estado" = 'REALIZADA') = ("fecha_realizada" IS NOT NULL));
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_resultado_chk" CHECK ("resultado" IS NULL OR "estado" = 'REALIZADA');

-- ── 5. Registro de migraciones ──────────────────────────────────────────────
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261130180000_consolidacion_modelo';

COMMIT;
