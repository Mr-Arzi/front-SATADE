-- ════════════════════════════════════════════════════════════════════════════
-- Migracion 2 · Consolidacion del modelo de datos (Bloque 3)
--
--  1. Resultados de intervencion: MEJORO | SIN_CAMBIOS | EMPEORO | NO_DETERMINADO.
--  2. Estado de intervencion EN_PROCESO.
--  3. Cada materia pertenece a una carrera (con migracion de datos).
--  4. Alertas AUTOMATICAS y MANUALES.
--  5. Integridad adicional de inscripciones, asignaciones y roles.
--
-- Partes generadas con `prisma migrate diff` y completadas a mano con la
-- migracion de datos, las verificaciones, los CHECK y los triggers.
-- Todo se ejecuta en UNA transaccion: si una verificacion falla, no se
-- aplica ningun cambio.
-- Reversion documentada: prisma/rollback/20261130180000_consolidacion_modelo.down.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. Verificaciones previas ───────────────────────────────────────────────
DO $$
BEGIN
  -- NO_MEJORO desaparece y no tiene un equivalente unico (SIN_CAMBIOS o
  -- EMPEORO): requeriria una decision explicita sobre cada registro.
  IF EXISTS (SELECT 1 FROM "intervenciones" WHERE "resultado" = 'NO_MEJORO') THEN
    RAISE EXCEPTION 'Hay intervenciones con resultado NO_MEJORO. Decida su nuevo valor (SIN_CAMBIOS o EMPEORO) antes de aplicar esta migracion.';
  END IF;
END $$;

-- ── 1. Resultado de intervencion (reemplazo del enum) ───────────────────────
CREATE TYPE "resultado_intervencion_new" AS ENUM ('MEJORO', 'SIN_CAMBIOS', 'EMPEORO', 'NO_DETERMINADO');
ALTER TABLE "intervenciones" ALTER COLUMN "resultado" TYPE "resultado_intervencion_new" USING ("resultado"::text::"resultado_intervencion_new");
ALTER TYPE "resultado_intervencion" RENAME TO "resultado_intervencion_old";
ALTER TYPE "resultado_intervencion_new" RENAME TO "resultado_intervencion";
DROP TYPE "resultado_intervencion_old";

-- ── 2. Estado EN_PROCESO ────────────────────────────────────────────────────
-- (No se usa dentro de esta transaccion, como exige PostgreSQL.)
ALTER TYPE "estado_intervencion" ADD VALUE 'EN_PROCESO' BEFORE 'REALIZADA';

-- Los CHECK existentes ya cubren las reglas de estado/resultado y no cambian:
--   intervenciones_resultado_chk : resultado solo con estado REALIZADA
--                                  (PROGRAMADA, EN_PROCESO y CANCELADA sin resultado).
--   intervenciones_realizada_chk : fecha_realizada si y solo si REALIZADA.
-- Una intervencion REALIZADA puede quedar sin resultado: no hay valor por defecto.

-- ── 3. Materias por carrera ─────────────────────────────────────────────────
ALTER TABLE "materias" ADD COLUMN "carrera_id" INTEGER;

-- 3a. Decision explicita (Bloque 3): PRG-101 no tiene inscripciones de las que
--     deducir su carrera; se asigna a Ingenieria de software. Si la materia o
--     la carrera no existen con esos datos exactos, no hace nada.
UPDATE "materias" m
SET "carrera_id" = c."id"
FROM "carreras" c
WHERE m."clave" = 'PRG-101'
  AND m."nombre" = 'Fundamentos de programación'
  AND m."carrera_id" IS NULL
  AND c."nombre" = 'Ingeniería de software'
  AND NOT EXISTS (SELECT 1 FROM "inscripciones" i WHERE i."materia_id" = m."id");

-- 3b. Materias con inscripciones: la carrera se deduce de los estudiantes
--     inscritos (no se inventa). Si la cursan estudiantes de varias carreras,
--     la fila original queda para la carrera de menor id y se crea una copia
--     (misma clave y nombre) para cada carrera restante; cada inscripcion pasa
--     a la materia de la carrera de su estudiante. Calificaciones y
--     asistencias cuelgan de la inscripcion y no cambian.
CREATE TEMP TABLE "_materia_carrera" ON COMMIT DROP AS
SELECT DISTINCT i."materia_id", e."carrera_id"
FROM "inscripciones" i
JOIN "estudiantes" e ON e."id" = i."estudiante_id"
JOIN "materias" m ON m."id" = i."materia_id"
WHERE m."carrera_id" IS NULL;

UPDATE "materias" m
SET "carrera_id" = x."carrera_id"
FROM (SELECT "materia_id", min("carrera_id") AS "carrera_id" FROM "_materia_carrera" GROUP BY "materia_id") x
WHERE m."id" = x."materia_id";

-- La clave deja de ser unica globalmente (pasa a ser unica por carrera).
DROP INDEX "materias_clave_key";

INSERT INTO "materias" ("carrera_id", "clave", "nombre", "activo")
SELECT mc."carrera_id", m."clave", m."nombre", m."activo"
FROM "_materia_carrera" mc
JOIN "materias" m ON m."id" = mc."materia_id"
WHERE mc."carrera_id" <> m."carrera_id";

-- Hasta aqui la clave era unica globalmente, asi que (clave, carrera) localiza la copia.
UPDATE "inscripciones" i
SET "materia_id" = copia."id"
FROM "estudiantes" e, "materias" original, "materias" copia
WHERE e."id" = i."estudiante_id"
  AND original."id" = i."materia_id"
  AND original."carrera_id" <> e."carrera_id"
  AND copia."clave" = original."clave"
  AND copia."carrera_id" = e."carrera_id";

DO $$
DECLARE
  pendientes TEXT;
BEGIN
  SELECT string_agg("clave" || ' (' || "nombre" || ')', ', ' ORDER BY "clave")
  INTO pendientes FROM "materias" WHERE "carrera_id" IS NULL;
  IF pendientes IS NOT NULL THEN
    RAISE EXCEPTION 'Materias sin carrera y sin inscripciones de las que deducirla: %. Asigne su carrera explicitamente antes de aplicar esta migracion.', pendientes;
  END IF;

  IF EXISTS (
    SELECT 1 FROM "inscripciones" i
    JOIN "estudiantes" e ON e."id" = i."estudiante_id"
    JOIN "materias" m ON m."id" = i."materia_id"
    WHERE m."carrera_id" <> e."carrera_id"
  ) THEN
    RAISE EXCEPTION 'Quedaron inscripciones en materias de otra carrera; la migracion se revierte.';
  END IF;
END $$;

ALTER TABLE "materias" ALTER COLUMN "carrera_id" SET NOT NULL;
CREATE UNIQUE INDEX "materias_carrera_id_clave_key" ON "materias"("carrera_id", "clave");
CREATE UNIQUE INDEX "materias_carrera_id_nombre_key" ON "materias"("carrera_id", "nombre");
ALTER TABLE "materias" ADD CONSTRAINT "materias_carrera_id_fkey" FOREIGN KEY ("carrera_id") REFERENCES "carreras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "materias" ADD CONSTRAINT "materias_clave_no_vacia_chk" CHECK (btrim("clave") <> '');
ALTER TABLE "materias" ADD CONSTRAINT "materias_nombre_no_vacio_chk" CHECK (btrim("nombre") <> '');

-- ── 4. Alertas automaticas y manuales ───────────────────────────────────────
CREATE TYPE "origen_alerta" AS ENUM ('AUTOMATICA', 'MANUAL');

ALTER TABLE "alertas"
  ADD COLUMN "origen" "origen_alerta",
  ADD COLUMN "registrado_por_id" INTEGER,
  ADD COLUMN "fuente_deteccion" VARCHAR(150),
  ALTER COLUMN "evaluacion_id" DROP NOT NULL;

-- Todas las alertas existentes provienen de una evaluacion (evaluacion_id era
-- obligatorio): son AUTOMATICAS. Sin valor por defecto en adelante, para que
-- el origen siempre se declare explicitamente.
UPDATE "alertas" SET "origen" = 'AUTOMATICA';
ALTER TABLE "alertas" ALTER COLUMN "origen" SET NOT NULL;

CREATE INDEX "alertas_origen_estado_idx" ON "alertas"("origen", "estado");
CREATE INDEX "alertas_registrado_por_id_idx" ON "alertas"("registrado_por_id");
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- La clave foranea compuesta (evaluacion_id, estudiante_id) se conserva: con
-- evaluacion_id NULL no se comprueba (MATCH SIMPLE) y, si existe, garantiza
-- que la evaluacion sea del mismo estudiante.
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_origen_automatica_chk" CHECK (
  "origen" <> 'AUTOMATICA'
  OR ("evaluacion_id" IS NOT NULL AND "registrado_por_id" IS NULL AND "fuente_deteccion" IS NULL)
);
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_origen_manual_chk" CHECK (
  "origen" <> 'MANUAL'
  OR ("registrado_por_id" IS NOT NULL AND btrim(coalesce("fuente_deteccion", '')) <> '')
);
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_motivo_no_vacio_chk" CHECK (btrim("motivo") <> '');

-- ── 5. Integridad adicional (triggers) ──────────────────────────────────────

-- 5a. Un estudiante solo se inscribe en materias de su carrera.
CREATE FUNCTION "satade_inscripcion_misma_carrera"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "estudiantes" e JOIN "materias" m ON m."carrera_id" = e."carrera_id"
    WHERE e."id" = NEW."estudiante_id" AND m."id" = NEW."materia_id"
  ) THEN
    RAISE EXCEPTION 'La materia % no pertenece a la carrera del estudiante %', NEW."materia_id", NEW."estudiante_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inscripciones_misma_carrera_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "inscripciones_misma_carrera_trg"
  BEFORE INSERT OR UPDATE OF "estudiante_id", "materia_id" ON "inscripciones"
  FOR EACH ROW EXECUTE FUNCTION "satade_inscripcion_misma_carrera"();

-- 5b. Una materia con inscripciones no puede cambiar de carrera (romperia la
--     regla anterior y el historial academico).
CREATE FUNCTION "satade_materia_carrera_inmutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."carrera_id" IS DISTINCT FROM OLD."carrera_id"
     AND EXISTS (SELECT 1 FROM "inscripciones" i WHERE i."materia_id" = OLD."id") THEN
    RAISE EXCEPTION 'La materia % tiene inscripciones y no puede cambiar de carrera', OLD."id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'materias_carrera_inmutable_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "materias_carrera_inmutable_trg"
  BEFORE UPDATE OF "carrera_id" ON "materias"
  FOR EACH ROW EXECUTE FUNCTION "satade_materia_carrera_inmutable"();

-- 5c. Solo un ADMINISTRADOR o COORDINADOR asigna tutores (decision del Bloque 1).
CREATE FUNCTION "satade_verificar_rol_asignador"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "usuarios" u
    WHERE u."id" = NEW."asignado_por_id" AND u."rol" IN ('ADMINISTRADOR', 'COORDINADOR')
  ) THEN
    RAISE EXCEPTION 'El usuario % no puede asignar tutores (requiere rol ADMINISTRADOR o COORDINADOR)', NEW."asignado_por_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'asignaciones_tutor_asignador_rol_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "asignaciones_tutor_asignador_rol_trg"
  BEFORE INSERT OR UPDATE OF "asignado_por_id" ON "asignaciones_tutor"
  FOR EACH ROW EXECUTE FUNCTION "satade_verificar_rol_asignador"();

-- 5d. Un tutor con estudiantes a su cargo (tutor actual o asignacion vigente)
--     no puede perder el rol TUTOR ni desactivarse: primero se reasignan.
CREATE FUNCTION "satade_tutor_con_estudiantes"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."rol" = 'TUTOR'
     AND (NEW."rol" <> 'TUTOR' OR (OLD."activo" AND NOT NEW."activo"))
     AND (
       EXISTS (SELECT 1 FROM "estudiantes" e WHERE e."tutor_id" = OLD."id")
       OR EXISTS (SELECT 1 FROM "asignaciones_tutor" a WHERE a."tutor_id" = OLD."id" AND a."fecha_fin" IS NULL)
     ) THEN
    RAISE EXCEPTION 'El tutor % tiene estudiantes asignados; reasignelos antes de cambiar su rol o desactivarlo', OLD."id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'usuarios_tutor_con_estudiantes_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "usuarios_tutor_con_estudiantes_trg"
  BEFORE UPDATE OF "rol", "activo" ON "usuarios"
  FOR EACH ROW EXECUTE FUNCTION "satade_tutor_con_estudiantes"();

-- 5e. Ademas del rol TUTOR, el tutor asignado debe estar activo.
CREATE OR REPLACE FUNCTION "satade_verificar_rol_tutor"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."tutor_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "usuarios" u WHERE u."id" = NEW."tutor_id" AND u."rol" = 'TUTOR' AND u."activo"
  ) THEN
    RAISE EXCEPTION 'El usuario % no tiene rol TUTOR o esta inactivo', NEW."tutor_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_tutor_rol_chk';
  END IF;
  RETURN NEW;
END;
$$;

-- ── 6. Verificacion final de los datos existentes ───────────────────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "asignaciones_tutor" a JOIN "usuarios" u ON u."id" = a."asignado_por_id"
    WHERE u."rol" NOT IN ('ADMINISTRADOR', 'COORDINADOR')
  ) THEN
    RAISE EXCEPTION 'Hay asignaciones de tutor realizadas por usuarios sin rol ADMINISTRADOR o COORDINADOR.';
  END IF;
END $$;

COMMIT;
