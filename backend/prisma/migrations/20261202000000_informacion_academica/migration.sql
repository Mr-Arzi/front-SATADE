-- ════════════════════════════════════════════════════════════════════════════
-- Migracion 5 · Informacion academica (Bloque 6)
--
--  1. Estado de los periodos (PLANIFICADO, EN_CURSO, FINALIZADO, CANCELADO).
--  2. Inscripciones: estado INSCRITA y fecha de baja.
--  3. Calificaciones: nombre de la evaluacion, calificacion maxima por
--     evaluacion, ponderacion, fecha y observaciones; nuevos tipos.
--  4. Asistencias: varias sesiones por dia, hora y observaciones.
--  5. Historiales inmutables de cambios (periodos, inscripciones,
--     calificaciones y asistencias).
--  6. Reglas en la base: transiciones de periodo, operaciones solo en periodos
--     e inscripciones vigentes, fechas de asistencia dentro del periodo.
--
-- Decisiones (Bloque 6): estado de los periodos existentes derivado de sus
-- fechas; calificacion maxima por evaluacion (las existentes: 10, la regla
-- vigente); correcciones en periodos cerrados solo por ADMINISTRADOR (se
-- aplica en el servicio y queda marcada en el historial).
-- Reversion: prisma/rollback/20261202000000_informacion_academica.down.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 0. Verificaciones previas ───────────────────────────────────────────────
DO $$
BEGIN
  -- La fecha de baja no se puede deducir: no se inventa.
  IF EXISTS (SELECT 1 FROM "inscripciones" WHERE "estado" = 'BAJA') THEN
    RAISE EXCEPTION 'Hay inscripciones en BAJA sin fecha de baja registrada. Defina su fecha antes de aplicar esta migracion.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "asistencias" a
    JOIN "inscripciones" i ON i."id" = a."inscripcion_id"
    JOIN "periodos_academicos" p ON p."id" = i."periodo_id"
    WHERE a."fecha" NOT BETWEEN p."fecha_inicio" AND p."fecha_fin"
  ) THEN
    RAISE EXCEPTION 'Hay asistencias fuera de las fechas de su periodo.';
  END IF;
END $$;

-- ── 1. Enumeraciones ────────────────────────────────────────────────────────
-- (Los valores nuevos no se usan dentro de esta transaccion, como exige PostgreSQL.)
CREATE TYPE "estado_periodo" AS ENUM ('PLANIFICADO', 'EN_CURSO', 'FINALIZADO', 'CANCELADO');
ALTER TYPE "estado_inscripcion" ADD VALUE 'INSCRITA' BEFORE 'CURSANDO';
ALTER TYPE "tipo_calificacion" ADD VALUE 'PROYECTO';
ALTER TYPE "tipo_calificacion" ADD VALUE 'PRACTICA';
ALTER TYPE "tipo_calificacion" ADD VALUE 'OTRA';

-- ── 2. Periodos: estado derivado de las fechas (dato objetivo) ──────────────
ALTER TABLE "periodos_academicos" ADD COLUMN "estado" "estado_periodo" NOT NULL DEFAULT 'PLANIFICADO';
UPDATE "periodos_academicos" SET "estado" = CASE
  WHEN "fecha_fin" < CURRENT_DATE THEN 'FINALIZADO'::"estado_periodo"
  WHEN "fecha_inicio" <= CURRENT_DATE THEN 'EN_CURSO'::"estado_periodo"
  ELSE 'PLANIFICADO'::"estado_periodo"
END;
CREATE INDEX "periodos_academicos_estado_idx" ON "periodos_academicos"("estado");

-- ── 3. Inscripciones: fecha de baja ─────────────────────────────────────────
ALTER TABLE "inscripciones" ADD COLUMN "fecha_baja" TIMESTAMPTZ(6);
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_fecha_baja_chk" CHECK (("estado" = 'BAJA') = ("fecha_baja" IS NOT NULL));

-- ── 4. Calificaciones ───────────────────────────────────────────────────────
ALTER TABLE "calificaciones"
  ADD COLUMN "nombre" VARCHAR(100),
  ADD COLUMN "valor_maximo" DECIMAL(6,2) NOT NULL DEFAULT 10,
  ADD COLUMN "ponderacion" DECIMAL(5,2),
  ADD COLUMN "fecha_evaluacion" DATE,
  ADD COLUMN "observaciones" VARCHAR(500),
  ALTER COLUMN "valor" SET DATA TYPE DECIMAL(6,2);

-- Nombre derivado de (tipo, numero), que ya era unico por inscripcion.
UPDATE "calificaciones" SET "nombre" = CASE "tipo"::text
  WHEN 'PARCIAL' THEN 'Parcial ' || "numero"
  WHEN 'FINAL' THEN CASE WHEN "numero" = 1 THEN 'Final' ELSE 'Final ' || "numero" END
  WHEN 'EXTRAORDINARIO' THEN CASE WHEN "numero" = 1 THEN 'Extraordinario' ELSE 'Extraordinario ' || "numero" END
END;
ALTER TABLE "calificaciones" ALTER COLUMN "nombre" SET NOT NULL;
CREATE UNIQUE INDEX "calificaciones_inscripcion_id_nombre_key" ON "calificaciones"("inscripcion_id", "nombre");

-- La escala deja de ser fija (0-10): 0 <= valor <= valor_maximo. Se conserva el
-- nombre de la restriccion.
ALTER TABLE "calificaciones" DROP CONSTRAINT "calificaciones_valor_rango_chk";
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_valor_rango_chk" CHECK ("valor" >= 0 AND "valor" <= "valor_maximo");
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_valor_maximo_positivo_chk" CHECK ("valor_maximo" > 0);
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_ponderacion_rango_chk" CHECK ("ponderacion" IS NULL OR ("ponderacion" > 0 AND "ponderacion" <= 100));
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_nombre_no_vacio_chk" CHECK (btrim("nombre") <> '');

-- ── 5. Asistencias: varias sesiones por dia ─────────────────────────────────
ALTER TABLE "asistencias"
  ADD COLUMN "numero_sesion" SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN "hora_inicio" TIME(0),
  ADD COLUMN "observaciones" VARCHAR(500);
-- Los registros existentes eran unicos por dia: todos son la sesion 1.
DROP INDEX "asistencias_inscripcion_id_fecha_key";
CREATE UNIQUE INDEX "asistencias_inscripcion_id_fecha_numero_sesion_key" ON "asistencias"("inscripcion_id", "fecha", "numero_sesion");
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_numero_sesion_positivo_chk" CHECK ("numero_sesion" >= 1);

-- ── 6. Historiales ──────────────────────────────────────────────────────────
-- CreateTable
CREATE TABLE "periodos_historial_estados" (
    "id" SERIAL NOT NULL,
    "periodo_id" INTEGER NOT NULL,
    "estado_anterior" "estado_periodo",
    "estado_nuevo" "estado_periodo" NOT NULL,
    "cambiado_por_id" INTEGER NOT NULL,
    "motivo" VARCHAR(500),
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "periodos_historial_estados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inscripciones_historial_estados" (
    "id" SERIAL NOT NULL,
    "inscripcion_id" INTEGER NOT NULL,
    "estado_anterior" "estado_inscripcion",
    "estado_nuevo" "estado_inscripcion" NOT NULL,
    "cambiado_por_id" INTEGER NOT NULL,
    "motivo" VARCHAR(500),
    "correccion_administrativa" BOOLEAN NOT NULL DEFAULT false,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inscripciones_historial_estados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calificaciones_historial" (
    "id" SERIAL NOT NULL,
    "calificacion_id" INTEGER NOT NULL,
    "cambios" JSONB NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "cambiado_por_id" INTEGER NOT NULL,
    "correccion_administrativa" BOOLEAN NOT NULL DEFAULT false,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calificaciones_historial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asistencias_historial" (
    "id" SERIAL NOT NULL,
    "asistencia_id" INTEGER NOT NULL,
    "cambios" JSONB NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "cambiado_por_id" INTEGER NOT NULL,
    "correccion_administrativa" BOOLEAN NOT NULL DEFAULT false,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asistencias_historial_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "periodos_historial_estados_periodo_id_fecha_idx" ON "periodos_historial_estados"("periodo_id", "fecha");

-- CreateIndex
CREATE INDEX "periodos_historial_estados_cambiado_por_id_idx" ON "periodos_historial_estados"("cambiado_por_id");

-- CreateIndex
CREATE INDEX "inscripciones_historial_estados_inscripcion_id_fecha_idx" ON "inscripciones_historial_estados"("inscripcion_id", "fecha");

-- CreateIndex
CREATE INDEX "inscripciones_historial_estados_cambiado_por_id_idx" ON "inscripciones_historial_estados"("cambiado_por_id");

-- CreateIndex
CREATE INDEX "calificaciones_historial_calificacion_id_fecha_idx" ON "calificaciones_historial"("calificacion_id", "fecha");

-- CreateIndex
CREATE INDEX "calificaciones_historial_cambiado_por_id_idx" ON "calificaciones_historial"("cambiado_por_id");

-- CreateIndex
CREATE INDEX "asistencias_historial_asistencia_id_fecha_idx" ON "asistencias_historial"("asistencia_id", "fecha");

-- CreateIndex
CREATE INDEX "asistencias_historial_cambiado_por_id_idx" ON "asistencias_historial"("cambiado_por_id");

-- AddForeignKey
ALTER TABLE "periodos_historial_estados" ADD CONSTRAINT "periodos_historial_estados_periodo_id_fkey" FOREIGN KEY ("periodo_id") REFERENCES "periodos_academicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periodos_historial_estados" ADD CONSTRAINT "periodos_historial_estados_cambiado_por_id_fkey" FOREIGN KEY ("cambiado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones_historial_estados" ADD CONSTRAINT "inscripciones_historial_estados_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "inscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones_historial_estados" ADD CONSTRAINT "inscripciones_historial_estados_cambiado_por_id_fkey" FOREIGN KEY ("cambiado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calificaciones_historial" ADD CONSTRAINT "calificaciones_historial_calificacion_id_fkey" FOREIGN KEY ("calificacion_id") REFERENCES "calificaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calificaciones_historial" ADD CONSTRAINT "calificaciones_historial_cambiado_por_id_fkey" FOREIGN KEY ("cambiado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asistencias_historial" ADD CONSTRAINT "asistencias_historial_asistencia_id_fkey" FOREIGN KEY ("asistencia_id") REFERENCES "asistencias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asistencias_historial" ADD CONSTRAINT "asistencias_historial_cambiado_por_id_fkey" FOREIGN KEY ("cambiado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "periodos_historial_estados" ADD CONSTRAINT "periodos_historial_estados_cambio_chk" CHECK ("estado_anterior" IS DISTINCT FROM "estado_nuevo");
ALTER TABLE "inscripciones_historial_estados" ADD CONSTRAINT "inscripciones_historial_estados_cambio_chk" CHECK ("estado_anterior" IS DISTINCT FROM "estado_nuevo");
ALTER TABLE "calificaciones_historial" ADD CONSTRAINT "calificaciones_historial_motivo_chk" CHECK (btrim("motivo") <> '');
ALTER TABLE "asistencias_historial" ADD CONSTRAINT "asistencias_historial_motivo_chk" CHECK (btrim("motivo") <> '');

-- Los historiales son de solo insercion.
CREATE FUNCTION "satade_historial_inmutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'El historial (%) no se puede modificar ni eliminar', TG_TABLE_NAME
    USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_inmutable_chk';
END;
$$;
CREATE TRIGGER "periodos_historial_estados_inmutable_trg" BEFORE UPDATE OR DELETE ON "periodos_historial_estados" FOR EACH ROW EXECUTE FUNCTION "satade_historial_inmutable"();
CREATE TRIGGER "inscripciones_historial_estados_inmutable_trg" BEFORE UPDATE OR DELETE ON "inscripciones_historial_estados" FOR EACH ROW EXECUTE FUNCTION "satade_historial_inmutable"();
CREATE TRIGGER "calificaciones_historial_inmutable_trg" BEFORE UPDATE OR DELETE ON "calificaciones_historial" FOR EACH ROW EXECUTE FUNCTION "satade_historial_inmutable"();
CREATE TRIGGER "asistencias_historial_inmutable_trg" BEFORE UPDATE OR DELETE ON "asistencias_historial" FOR EACH ROW EXECUTE FUNCTION "satade_historial_inmutable"();

-- ── 7. Reglas de periodos ───────────────────────────────────────────────────
CREATE FUNCTION "satade_periodo_estado"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."estado" NOT IN ('PLANIFICADO', 'EN_CURSO') THEN
      RAISE EXCEPTION 'Un periodo nuevo debe estar PLANIFICADO o EN_CURSO'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'periodos_academicos_estado_chk';
    END IF;
  ELSIF NEW."estado" IS DISTINCT FROM OLD."estado" AND NOT (
       (OLD."estado" = 'PLANIFICADO' AND NEW."estado" IN ('EN_CURSO', 'CANCELADO'))
    OR (OLD."estado" = 'EN_CURSO'    AND NEW."estado" IN ('FINALIZADO', 'CANCELADO'))
  ) THEN
    RAISE EXCEPTION 'Transicion de periodo no permitida: % -> %', OLD."estado", NEW."estado"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'periodos_academicos_estado_chk';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "periodos_academicos_estado_trg"
  BEFORE INSERT OR UPDATE OF "estado" ON "periodos_academicos"
  FOR EACH ROW EXECUTE FUNCTION "satade_periodo_estado"();

-- Las fechas de un periodo no pueden dejar fuera asistencias ya registradas.
CREATE FUNCTION "satade_periodo_fechas"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "asistencias" a JOIN "inscripciones" i ON i."id" = a."inscripcion_id"
    WHERE i."periodo_id" = NEW."id" AND a."fecha" NOT BETWEEN NEW."fecha_inicio" AND NEW."fecha_fin"
  ) THEN
    RAISE EXCEPTION 'Las nuevas fechas del periodo % dejarian asistencias fuera del periodo', NEW."id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'periodos_academicos_fechas_asistencias_chk';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "periodos_academicos_fechas_trg"
  BEFORE UPDATE OF "fecha_inicio", "fecha_fin" ON "periodos_academicos"
  FOR EACH ROW EXECUTE FUNCTION "satade_periodo_fechas"();

-- ── 8. Reglas de inscripciones ──────────────────────────────────────────────
-- Una inscripcion nueva: periodo PLANIFICADO o EN_CURSO, estudiante activo,
-- materia activa y estado inicial INSCRITA o CURSANDO.
CREATE FUNCTION "satade_inscripcion_nueva"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "periodos_academicos" p WHERE p."id" = NEW."periodo_id" AND p."estado" IN ('PLANIFICADO', 'EN_CURSO')) THEN
    RAISE EXCEPTION 'El periodo % no admite inscripciones (debe estar PLANIFICADO o EN_CURSO)', NEW."periodo_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inscripciones_periodo_abierto_chk';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "estudiantes" e WHERE e."id" = NEW."estudiante_id" AND e."activo") THEN
    RAISE EXCEPTION 'El estudiante % esta dado de baja', NEW."estudiante_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inscripciones_estudiante_activo_chk';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "materias" m WHERE m."id" = NEW."materia_id" AND m."activo") THEN
    RAISE EXCEPTION 'La materia % esta inactiva', NEW."materia_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inscripciones_materia_activa_chk';
  END IF;
  IF NEW."estado"::text NOT IN ('INSCRITA', 'CURSANDO') THEN
    RAISE EXCEPTION 'Una inscripcion nueva debe iniciar como INSCRITA o CURSANDO'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inscripciones_estado_inicial_chk';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "inscripciones_nueva_trg"
  BEFORE INSERT ON "inscripciones"
  FOR EACH ROW EXECUTE FUNCTION "satade_inscripcion_nueva"();

-- ── 9. Calificaciones y asistencias nuevas ──────────────────────────────────
-- Solo en inscripciones CURSANDO, de un periodo EN_CURSO y de un estudiante
-- activo. (Las correcciones administrativas son ediciones, no registros nuevos.)
CREATE FUNCTION "satade_registro_academico_nuevo"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "inscripciones" i
    JOIN "periodos_academicos" p ON p."id" = i."periodo_id"
    JOIN "estudiantes" e ON e."id" = i."estudiante_id"
    WHERE i."id" = NEW."inscripcion_id" AND i."estado" = 'CURSANDO' AND p."estado" = 'EN_CURSO' AND e."activo"
  ) THEN
    RAISE EXCEPTION 'La inscripcion % no admite registros nuevos (requiere inscripcion CURSANDO, periodo EN_CURSO y estudiante activo)', NEW."inscripcion_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_inscripcion_vigente_chk';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "calificaciones_nueva_trg"
  BEFORE INSERT ON "calificaciones"
  FOR EACH ROW EXECUTE FUNCTION "satade_registro_academico_nuevo"();
CREATE TRIGGER "asistencias_nueva_trg"
  BEFORE INSERT ON "asistencias"
  FOR EACH ROW EXECUTE FUNCTION "satade_registro_academico_nuevo"();

-- La fecha de una asistencia debe estar dentro de su periodo.
CREATE FUNCTION "satade_asistencia_en_periodo"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "inscripciones" i JOIN "periodos_academicos" p ON p."id" = i."periodo_id"
    WHERE i."id" = NEW."inscripcion_id" AND NEW."fecha" BETWEEN p."fecha_inicio" AND p."fecha_fin"
  ) THEN
    RAISE EXCEPTION 'La fecha de la asistencia esta fuera del periodo academico'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'asistencias_fecha_en_periodo_chk';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "asistencias_fecha_en_periodo_trg"
  BEFORE INSERT OR UPDATE OF "fecha", "inscripcion_id" ON "asistencias"
  FOR EACH ROW EXECUTE FUNCTION "satade_asistencia_en_periodo"();

COMMIT;
