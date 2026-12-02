-- ════════════════════════════════════════════════════════════════════════════
-- Migracion 4 · Gestion de estudiantes (Bloque 5)
--
-- Solo reglas de integridad (sin columnas nuevas). Respaldan en la base las
-- reglas que aplica EstudiantesService, de modo que se cumplan aunque haya
-- peticiones concurrentes o escrituras fuera de la API:
--   1. Un estudiante inactivo no tiene tutor (decision del Bloque 5: la baja
--      cierra la asignacion vigente).
--   2. Una asignacion vigente exige un estudiante activo.
--   3. No se da de baja a un estudiante con asignacion vigente (se cierra antes).
--   4. No se cambia la carrera de un estudiante con inscripciones en materias
--      de otra carrera.
-- Reversion: prisma/rollback/20261201000000_gestion_estudiantes.down.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. Los datos existentes deben cumplir las reglas ───────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "estudiantes" WHERE NOT "activo" AND "tutor_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'Hay estudiantes inactivos con tutor asignado. Decida si se cierra su asignacion antes de aplicar esta migracion.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "asignaciones_tutor" a JOIN "estudiantes" e ON e."id" = a."estudiante_id"
    WHERE a."fecha_fin" IS NULL AND NOT e."activo"
  ) THEN
    RAISE EXCEPTION 'Hay asignaciones de tutor vigentes de estudiantes inactivos.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "inscripciones" i
    JOIN "estudiantes" e ON e."id" = i."estudiante_id"
    JOIN "materias" m ON m."id" = i."materia_id"
    WHERE m."carrera_id" <> e."carrera_id"
  ) THEN
    RAISE EXCEPTION 'Hay inscripciones en materias de otra carrera.';
  END IF;
END $$;

-- ── 1. Inactivo => sin tutor ────────────────────────────────────────────────
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_inactivo_sin_tutor_chk" CHECK ("activo" OR "tutor_id" IS NULL);

-- ── 2. Asignacion vigente => estudiante activo ──────────────────────────────
CREATE FUNCTION "satade_asignacion_estudiante_activo"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."fecha_fin" IS NULL AND NOT EXISTS (
    SELECT 1 FROM "estudiantes" e WHERE e."id" = NEW."estudiante_id" AND e."activo"
  ) THEN
    RAISE EXCEPTION 'El estudiante % esta dado de baja y no puede tener una asignacion vigente', NEW."estudiante_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'asignaciones_tutor_estudiante_activo_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "asignaciones_tutor_estudiante_activo_trg"
  BEFORE INSERT OR UPDATE OF "fecha_fin", "estudiante_id" ON "asignaciones_tutor"
  FOR EACH ROW EXECUTE FUNCTION "satade_asignacion_estudiante_activo"();

-- ── 3. Baja => sin asignacion vigente ───────────────────────────────────────
CREATE FUNCTION "satade_estudiante_baja_sin_asignacion"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."activo" AND NOT NEW."activo" AND EXISTS (
    SELECT 1 FROM "asignaciones_tutor" a WHERE a."estudiante_id" = NEW."id" AND a."fecha_fin" IS NULL
  ) THEN
    RAISE EXCEPTION 'El estudiante % tiene una asignacion de tutor vigente; cierrela antes de darlo de baja', NEW."id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'estudiantes_baja_sin_asignacion_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "estudiantes_baja_sin_asignacion_trg"
  BEFORE UPDATE OF "activo" ON "estudiantes"
  FOR EACH ROW EXECUTE FUNCTION "satade_estudiante_baja_sin_asignacion"();

-- ── 4. Cambio de carrera compatible con las inscripciones ───────────────────
CREATE FUNCTION "satade_estudiante_cambio_carrera"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."carrera_id" IS DISTINCT FROM OLD."carrera_id" AND EXISTS (
    SELECT 1 FROM "inscripciones" i JOIN "materias" m ON m."id" = i."materia_id"
    WHERE i."estudiante_id" = NEW."id" AND m."carrera_id" <> NEW."carrera_id"
  ) THEN
    RAISE EXCEPTION 'El estudiante % tiene inscripciones en materias de otra carrera; no puede cambiar de carrera', NEW."id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'estudiantes_cambio_carrera_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "estudiantes_cambio_carrera_trg"
  BEFORE UPDATE OF "carrera_id" ON "estudiantes"
  FOR EACH ROW EXECUTE FUNCTION "satade_estudiante_cambio_carrera"();

COMMIT;
