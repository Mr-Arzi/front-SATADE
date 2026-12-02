-- ════════════════════════════════════════════════════════════════════════════
-- REVERSION de 20261202000000_informacion_academica (Bloque 6)
--
--   pg_dump -Fc "$DATABASE_URL" > respaldo.dump
--   npx prisma db execute --file prisma/rollback/20261202000000_informacion_academica.down.sql
--   (y volver al schema.prisma y al codigo del Bloque 5)
--
-- Solo revierte si no hay perdida de informacion. Aborta, sin cambios, si
-- existen datos que el modelo anterior no puede representar.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations"
                 WHERE "migration_name" = '20261202000000_informacion_academica' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION 'La migracion 20261202000000_informacion_academica no esta aplicada en esta base.';
  END IF;
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" > '20261202000000_informacion_academica') THEN
    RAISE EXCEPTION 'Hay migraciones posteriores aplicadas; reviertalas primero.';
  END IF;
  IF EXISTS (SELECT 1 FROM "periodos_historial_estados")
     OR EXISTS (SELECT 1 FROM "inscripciones_historial_estados")
     OR EXISTS (SELECT 1 FROM "calificaciones_historial")
     OR EXISTS (SELECT 1 FROM "asistencias_historial") THEN
    RAISE EXCEPTION 'Los historiales academicos tienen registros; revertir los eliminaria. Respaldelos y decida antes de revertir.';
  END IF;
  IF EXISTS (SELECT 1 FROM "periodos_academicos" WHERE "estado" = 'CANCELADO') THEN
    RAISE EXCEPTION 'Hay periodos CANCELADOS: ese estado no se puede deducir de las fechas en el modelo anterior.';
  END IF;
  IF EXISTS (SELECT 1 FROM "inscripciones" WHERE "estado"::text = 'INSCRITA' OR "fecha_baja" IS NOT NULL) THEN
    RAISE EXCEPTION 'Hay inscripciones INSCRITA o con fecha de baja, que el modelo anterior no representa.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "calificaciones"
    WHERE "tipo"::text IN ('PROYECTO', 'PRACTICA', 'OTRA')
       OR "valor_maximo" <> 10 OR "valor" > 10
       OR "ponderacion" IS NOT NULL OR "fecha_evaluacion" IS NOT NULL OR "observaciones" IS NOT NULL
       OR "nombre" <> CASE "tipo"::text
            WHEN 'PARCIAL' THEN 'Parcial ' || "numero"
            WHEN 'FINAL' THEN CASE WHEN "numero" = 1 THEN 'Final' ELSE 'Final ' || "numero" END
            WHEN 'EXTRAORDINARIO' THEN CASE WHEN "numero" = 1 THEN 'Extraordinario' ELSE 'Extraordinario ' || "numero" END
          END
  ) THEN
    RAISE EXCEPTION 'Hay calificaciones con datos del Bloque 6 (tipos nuevos, escala distinta de 10, ponderacion, fecha, observaciones o nombre propio).';
  END IF;
  IF EXISTS (SELECT 1 FROM "asistencias" WHERE "numero_sesion" <> 1 OR "hora_inicio" IS NOT NULL OR "observaciones" IS NOT NULL) THEN
    RAISE EXCEPTION 'Hay asistencias con varias sesiones por dia, hora u observaciones.';
  END IF;
END $$;

-- ── Triggers y funciones ────────────────────────────────────────────────────
DROP TRIGGER "asistencias_fecha_en_periodo_trg" ON "asistencias";
DROP FUNCTION "satade_asistencia_en_periodo"();
DROP TRIGGER "asistencias_nueva_trg" ON "asistencias";
DROP TRIGGER "calificaciones_nueva_trg" ON "calificaciones";
DROP FUNCTION "satade_registro_academico_nuevo"();
DROP TRIGGER "inscripciones_nueva_trg" ON "inscripciones";
DROP FUNCTION "satade_inscripcion_nueva"();
DROP TRIGGER "periodos_academicos_fechas_trg" ON "periodos_academicos";
DROP FUNCTION "satade_periodo_fechas"();
DROP TRIGGER "periodos_academicos_estado_trg" ON "periodos_academicos";
DROP FUNCTION "satade_periodo_estado"();

-- ── Historiales (vacios, verificado arriba) ─────────────────────────────────
DROP TABLE "asistencias_historial";
DROP TABLE "calificaciones_historial";
DROP TABLE "inscripciones_historial_estados";
DROP TABLE "periodos_historial_estados";
DROP FUNCTION "satade_historial_inmutable"();

-- ── Asistencias ─────────────────────────────────────────────────────────────
ALTER TABLE "asistencias" DROP CONSTRAINT "asistencias_numero_sesion_positivo_chk";
DROP INDEX "asistencias_inscripcion_id_fecha_numero_sesion_key";
ALTER TABLE "asistencias" DROP COLUMN "observaciones", DROP COLUMN "hora_inicio", DROP COLUMN "numero_sesion";
CREATE UNIQUE INDEX "asistencias_inscripcion_id_fecha_key" ON "asistencias"("inscripcion_id", "fecha");

-- ── Calificaciones ──────────────────────────────────────────────────────────
ALTER TABLE "calificaciones" DROP CONSTRAINT "calificaciones_nombre_no_vacio_chk";
ALTER TABLE "calificaciones" DROP CONSTRAINT "calificaciones_ponderacion_rango_chk";
ALTER TABLE "calificaciones" DROP CONSTRAINT "calificaciones_valor_maximo_positivo_chk";
ALTER TABLE "calificaciones" DROP CONSTRAINT "calificaciones_valor_rango_chk";
DROP INDEX "calificaciones_inscripcion_id_nombre_key";
ALTER TABLE "calificaciones"
  DROP COLUMN "observaciones", DROP COLUMN "fecha_evaluacion", DROP COLUMN "ponderacion",
  DROP COLUMN "valor_maximo", DROP COLUMN "nombre",
  ALTER COLUMN "valor" SET DATA TYPE DECIMAL(4,2);
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_valor_rango_chk" CHECK ("valor" BETWEEN 0 AND 10);

-- tipo_calificacion sin PROYECTO, PRACTICA, OTRA (no usados, verificado).
CREATE TYPE "tipo_calificacion_old" AS ENUM ('PARCIAL', 'FINAL', 'EXTRAORDINARIO');
ALTER TABLE "calificaciones" ALTER COLUMN "tipo" TYPE "tipo_calificacion_old" USING ("tipo"::text::"tipo_calificacion_old");
DROP TYPE "tipo_calificacion";
ALTER TYPE "tipo_calificacion_old" RENAME TO "tipo_calificacion";

-- ── Inscripciones ───────────────────────────────────────────────────────────
ALTER TABLE "inscripciones" DROP CONSTRAINT "inscripciones_fecha_baja_chk";
ALTER TABLE "inscripciones" DROP COLUMN "fecha_baja";
ALTER TABLE "inscripciones" ALTER COLUMN "estado" DROP DEFAULT;
CREATE TYPE "estado_inscripcion_old" AS ENUM ('CURSANDO', 'APROBADA', 'REPROBADA', 'BAJA');
ALTER TABLE "inscripciones" ALTER COLUMN "estado" TYPE "estado_inscripcion_old" USING ("estado"::text::"estado_inscripcion_old");
DROP TYPE "estado_inscripcion";
ALTER TYPE "estado_inscripcion_old" RENAME TO "estado_inscripcion";
ALTER TABLE "inscripciones" ALTER COLUMN "estado" SET DEFAULT 'CURSANDO';

-- ── Periodos (el estado se deriva de las fechas: no se pierde informacion) ──
DROP INDEX "periodos_academicos_estado_idx";
ALTER TABLE "periodos_academicos" DROP COLUMN "estado";
DROP TYPE "estado_periodo";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261202000000_informacion_academica';

COMMIT;
