-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "rol" AS ENUM ('ADMINISTRADOR', 'COORDINADOR', 'TUTOR');

-- CreateEnum
CREATE TYPE "nivel_riesgo" AS ENUM ('BAJO', 'MEDIO', 'ALTO');

-- CreateEnum
CREATE TYPE "estado_inscripcion" AS ENUM ('CURSANDO', 'APROBADA', 'REPROBADA', 'BAJA');

-- CreateEnum
CREATE TYPE "tipo_calificacion" AS ENUM ('PARCIAL', 'FINAL', 'EXTRAORDINARIO');

-- CreateEnum
CREATE TYPE "estado_asistencia" AS ENUM ('PRESENTE', 'AUSENTE', 'RETARDO', 'JUSTIFICADA');

-- CreateEnum
CREATE TYPE "estado_alerta" AS ENUM ('ABIERTA', 'EN_SEGUIMIENTO', 'CERRADA', 'DESCARTADA');

-- CreateEnum
CREATE TYPE "estado_intervencion" AS ENUM ('PROGRAMADA', 'REALIZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "resultado_intervencion" AS ENUM ('MEJORO', 'NO_MEJORO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "correo" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "rol" "rol" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carreras" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "carreras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estudiantes" (
    "id" SERIAL NOT NULL,
    "matricula" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "carrera_id" INTEGER NOT NULL,
    "grupo" VARCHAR(20) NOT NULL,
    "tutor_id" INTEGER,
    "correo_institucional" VARCHAR(254),
    "telefono" VARCHAR(20),
    "fecha_nacimiento" DATE,
    "semestre_actual" SMALLINT,
    "foto_url" VARCHAR(500),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estudiantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asignaciones_tutor" (
    "id" SERIAL NOT NULL,
    "estudiante_id" INTEGER NOT NULL,
    "tutor_id" INTEGER NOT NULL,
    "asignado_por_id" INTEGER NOT NULL,
    "fecha_inicio" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_fin" TIMESTAMPTZ(6),
    "motivo" VARCHAR(500),

    CONSTRAINT "asignaciones_tutor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "periodos_academicos" (
    "id" SERIAL NOT NULL,
    "clave" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "periodos_academicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materias" (
    "id" SERIAL NOT NULL,
    "clave" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "materias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inscripciones" (
    "id" SERIAL NOT NULL,
    "estudiante_id" INTEGER NOT NULL,
    "materia_id" INTEGER NOT NULL,
    "periodo_id" INTEGER NOT NULL,
    "estado" "estado_inscripcion" NOT NULL DEFAULT 'CURSANDO',
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calificaciones" (
    "id" SERIAL NOT NULL,
    "inscripcion_id" INTEGER NOT NULL,
    "tipo" "tipo_calificacion" NOT NULL,
    "numero" SMALLINT NOT NULL DEFAULT 1,
    "valor" DECIMAL(4,2) NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asistencias" (
    "id" SERIAL NOT NULL,
    "inscripcion_id" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "estado" "estado_asistencia" NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asistencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versiones_reglas_riesgo" (
    "id" SERIAL NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "descripcion" TEXT,
    "parametros" JSONB NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT false,
    "creado_por_id" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "versiones_reglas_riesgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluaciones_riesgo" (
    "id" SERIAL NOT NULL,
    "estudiante_id" INTEGER NOT NULL,
    "periodo_id" INTEGER,
    "version_reglas_id" INTEGER NOT NULL,
    "nivel" "nivel_riesgo" NOT NULL,
    "fecha_evaluacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluaciones_riesgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicadores_evaluacion" (
    "id" SERIAL NOT NULL,
    "evaluacion_id" INTEGER NOT NULL,
    "clave" VARCHAR(50) NOT NULL,
    "valor" DECIMAL(10,2) NOT NULL,
    "umbral" DECIMAL(10,2),
    "activado" BOOLEAN NOT NULL,
    "descripcion" VARCHAR(255),

    CONSTRAINT "indicadores_evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas" (
    "id" SERIAL NOT NULL,
    "estudiante_id" INTEGER NOT NULL,
    "evaluacion_id" INTEGER NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "nivel" "nivel_riesgo" NOT NULL,
    "estado" "estado_alerta" NOT NULL DEFAULT 'ABIERTA',
    "fecha_generacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_historial_estados" (
    "id" SERIAL NOT NULL,
    "alerta_id" INTEGER NOT NULL,
    "estado_anterior" "estado_alerta",
    "estado_nuevo" "estado_alerta" NOT NULL,
    "cambiado_por_id" INTEGER,
    "comentario" VARCHAR(500),
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_historial_estados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_intervencion" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tipos_intervencion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intervenciones" (
    "id" SERIAL NOT NULL,
    "estudiante_id" INTEGER NOT NULL,
    "alerta_id" INTEGER,
    "tipo_id" INTEGER NOT NULL,
    "responsable_id" INTEGER,
    "responsable_externo" VARCHAR(150),
    "registrado_por_id" INTEGER NOT NULL,
    "fecha_programada" DATE NOT NULL,
    "fecha_realizada" DATE,
    "estado" "estado_intervencion" NOT NULL DEFAULT 'PROGRAMADA',
    "descripcion" TEXT,
    "resultado" "resultado_intervencion",
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "intervenciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimientos_intervencion" (
    "id" SERIAL NOT NULL,
    "intervencion_id" INTEGER NOT NULL,
    "fecha" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "descripcion" TEXT NOT NULL,
    "registrado_por_id" INTEGER NOT NULL,

    CONSTRAINT "seguimientos_intervencion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE INDEX "usuarios_rol_activo_idx" ON "usuarios"("rol", "activo");

-- CreateIndex
CREATE UNIQUE INDEX "carreras_nombre_key" ON "carreras"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "estudiantes_matricula_key" ON "estudiantes"("matricula");

-- CreateIndex
CREATE UNIQUE INDEX "estudiantes_correo_institucional_key" ON "estudiantes"("correo_institucional");

-- CreateIndex
CREATE INDEX "estudiantes_carrera_id_grupo_idx" ON "estudiantes"("carrera_id", "grupo");

-- CreateIndex
CREATE INDEX "estudiantes_tutor_id_idx" ON "estudiantes"("tutor_id");

-- CreateIndex
CREATE INDEX "estudiantes_activo_idx" ON "estudiantes"("activo");

-- CreateIndex
CREATE INDEX "asignaciones_tutor_estudiante_id_fecha_inicio_idx" ON "asignaciones_tutor"("estudiante_id", "fecha_inicio" DESC);

-- CreateIndex
CREATE INDEX "asignaciones_tutor_tutor_id_fecha_fin_idx" ON "asignaciones_tutor"("tutor_id", "fecha_fin");

-- CreateIndex
CREATE INDEX "asignaciones_tutor_asignado_por_id_idx" ON "asignaciones_tutor"("asignado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "asignaciones_tutor_vigente_key" ON "asignaciones_tutor"("estudiante_id") WHERE ("fecha_fin" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "periodos_academicos_clave_key" ON "periodos_academicos"("clave");

-- CreateIndex
CREATE INDEX "periodos_academicos_fecha_inicio_fecha_fin_idx" ON "periodos_academicos"("fecha_inicio", "fecha_fin");

-- CreateIndex
CREATE UNIQUE INDEX "materias_clave_key" ON "materias"("clave");

-- CreateIndex
CREATE INDEX "inscripciones_periodo_id_estudiante_id_idx" ON "inscripciones"("periodo_id", "estudiante_id");

-- CreateIndex
CREATE INDEX "inscripciones_materia_id_idx" ON "inscripciones"("materia_id");

-- CreateIndex
CREATE UNIQUE INDEX "inscripciones_estudiante_id_materia_id_periodo_id_key" ON "inscripciones"("estudiante_id", "materia_id", "periodo_id");

-- CreateIndex
CREATE INDEX "calificaciones_registrado_por_id_idx" ON "calificaciones"("registrado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "calificaciones_inscripcion_id_tipo_numero_key" ON "calificaciones"("inscripcion_id", "tipo", "numero");

-- CreateIndex
CREATE INDEX "asistencias_registrado_por_id_idx" ON "asistencias"("registrado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "asistencias_inscripcion_id_fecha_key" ON "asistencias"("inscripcion_id", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "versiones_reglas_riesgo_version_key" ON "versiones_reglas_riesgo"("version");

-- CreateIndex
CREATE INDEX "versiones_reglas_riesgo_creado_por_id_idx" ON "versiones_reglas_riesgo"("creado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "versiones_reglas_riesgo_activa_key" ON "versiones_reglas_riesgo"("activa") WHERE ("activa" = true);

-- CreateIndex
CREATE INDEX "evaluaciones_riesgo_estudiante_id_fecha_evaluacion_idx" ON "evaluaciones_riesgo"("estudiante_id", "fecha_evaluacion" DESC);

-- CreateIndex
CREATE INDEX "evaluaciones_riesgo_nivel_fecha_evaluacion_idx" ON "evaluaciones_riesgo"("nivel", "fecha_evaluacion");

-- CreateIndex
CREATE INDEX "evaluaciones_riesgo_periodo_id_idx" ON "evaluaciones_riesgo"("periodo_id");

-- CreateIndex
CREATE INDEX "evaluaciones_riesgo_version_reglas_id_idx" ON "evaluaciones_riesgo"("version_reglas_id");

-- CreateIndex
CREATE UNIQUE INDEX "evaluaciones_riesgo_id_estudiante_id_key" ON "evaluaciones_riesgo"("id", "estudiante_id");

-- CreateIndex
CREATE INDEX "indicadores_evaluacion_clave_activado_idx" ON "indicadores_evaluacion"("clave", "activado");

-- CreateIndex
CREATE UNIQUE INDEX "indicadores_evaluacion_evaluacion_id_clave_key" ON "indicadores_evaluacion"("evaluacion_id", "clave");

-- CreateIndex
CREATE INDEX "alertas_estado_nivel_fecha_generacion_idx" ON "alertas"("estado", "nivel", "fecha_generacion" DESC);

-- CreateIndex
CREATE INDEX "alertas_estudiante_id_fecha_generacion_idx" ON "alertas"("estudiante_id", "fecha_generacion" DESC);

-- CreateIndex
CREATE INDEX "alertas_evaluacion_id_estudiante_id_idx" ON "alertas"("evaluacion_id", "estudiante_id");

-- CreateIndex
CREATE INDEX "alertas_historial_estados_alerta_id_fecha_idx" ON "alertas_historial_estados"("alerta_id", "fecha");

-- CreateIndex
CREATE INDEX "alertas_historial_estados_cambiado_por_id_idx" ON "alertas_historial_estados"("cambiado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_intervencion_nombre_key" ON "tipos_intervencion"("nombre");

-- CreateIndex
CREATE INDEX "intervenciones_estudiante_id_fecha_programada_idx" ON "intervenciones"("estudiante_id", "fecha_programada" DESC);

-- CreateIndex
CREATE INDEX "intervenciones_alerta_id_idx" ON "intervenciones"("alerta_id");

-- CreateIndex
CREATE INDEX "intervenciones_responsable_id_idx" ON "intervenciones"("responsable_id");

-- CreateIndex
CREATE INDEX "intervenciones_registrado_por_id_idx" ON "intervenciones"("registrado_por_id");

-- CreateIndex
CREATE INDEX "intervenciones_tipo_id_resultado_idx" ON "intervenciones"("tipo_id", "resultado");

-- CreateIndex
CREATE INDEX "intervenciones_estado_fecha_programada_idx" ON "intervenciones"("estado", "fecha_programada");

-- CreateIndex
CREATE INDEX "seguimientos_intervencion_intervencion_id_fecha_idx" ON "seguimientos_intervencion"("intervencion_id", "fecha");

-- CreateIndex
CREATE INDEX "seguimientos_intervencion_registrado_por_id_idx" ON "seguimientos_intervencion"("registrado_por_id");

-- AddForeignKey
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_carrera_id_fkey" FOREIGN KEY ("carrera_id") REFERENCES "carreras"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_tutor_id_fkey" FOREIGN KEY ("tutor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_tutor" ADD CONSTRAINT "asignaciones_tutor_estudiante_id_fkey" FOREIGN KEY ("estudiante_id") REFERENCES "estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_tutor" ADD CONSTRAINT "asignaciones_tutor_tutor_id_fkey" FOREIGN KEY ("tutor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_tutor" ADD CONSTRAINT "asignaciones_tutor_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_estudiante_id_fkey" FOREIGN KEY ("estudiante_id") REFERENCES "estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_materia_id_fkey" FOREIGN KEY ("materia_id") REFERENCES "materias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inscripciones" ADD CONSTRAINT "inscripciones_periodo_id_fkey" FOREIGN KEY ("periodo_id") REFERENCES "periodos_academicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "inscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "inscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asistencias" ADD CONSTRAINT "asistencias_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versiones_reglas_riesgo" ADD CONSTRAINT "versiones_reglas_riesgo_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluaciones_riesgo" ADD CONSTRAINT "evaluaciones_riesgo_estudiante_id_fkey" FOREIGN KEY ("estudiante_id") REFERENCES "estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluaciones_riesgo" ADD CONSTRAINT "evaluaciones_riesgo_periodo_id_fkey" FOREIGN KEY ("periodo_id") REFERENCES "periodos_academicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluaciones_riesgo" ADD CONSTRAINT "evaluaciones_riesgo_version_reglas_id_fkey" FOREIGN KEY ("version_reglas_id") REFERENCES "versiones_reglas_riesgo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indicadores_evaluacion" ADD CONSTRAINT "indicadores_evaluacion_evaluacion_id_fkey" FOREIGN KEY ("evaluacion_id") REFERENCES "evaluaciones_riesgo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_estudiante_id_fkey" FOREIGN KEY ("estudiante_id") REFERENCES "estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_evaluacion_id_estudiante_id_fkey" FOREIGN KEY ("evaluacion_id", "estudiante_id") REFERENCES "evaluaciones_riesgo"("id", "estudiante_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_historial_estados" ADD CONSTRAINT "alertas_historial_estados_alerta_id_fkey" FOREIGN KEY ("alerta_id") REFERENCES "alertas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_historial_estados" ADD CONSTRAINT "alertas_historial_estados_cambiado_por_id_fkey" FOREIGN KEY ("cambiado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_estudiante_id_fkey" FOREIGN KEY ("estudiante_id") REFERENCES "estudiantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_alerta_id_fkey" FOREIGN KEY ("alerta_id") REFERENCES "alertas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_tipo_id_fkey" FOREIGN KEY ("tipo_id") REFERENCES "tipos_intervencion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_intervencion" ADD CONSTRAINT "seguimientos_intervencion_intervencion_id_fkey" FOREIGN KEY ("intervencion_id") REFERENCES "intervenciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seguimientos_intervencion" ADD CONSTRAINT "seguimientos_intervencion_registrado_por_id_fkey" FOREIGN KEY ("registrado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ════════════════════════════════════════════════════════════════════════════
-- Restricciones adicionales (escritas a mano). Prisma no representa CHECK ni
-- triggers en schema.prisma y no los elimina en migraciones posteriores.
-- ════════════════════════════════════════════════════════════════════════════

-- Correos normalizados en minusculas: la unicidad no depende de mayusculas.
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_correo_minusculas_chk" CHECK ("correo" = lower("correo"));
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_nombre_no_vacio_chk" CHECK (btrim("nombre") <> '');

ALTER TABLE "carreras" ADD CONSTRAINT "carreras_nombre_no_vacio_chk" CHECK (btrim("nombre") <> '');

ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_matricula_no_vacia_chk" CHECK (btrim("matricula") <> '');
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_nombre_no_vacio_chk" CHECK (btrim("nombre") <> '');
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_grupo_no_vacio_chk" CHECK (btrim("grupo") <> '');
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_correo_minusculas_chk" CHECK ("correo_institucional" IS NULL OR "correo_institucional" = lower("correo_institucional"));
ALTER TABLE "estudiantes" ADD CONSTRAINT "estudiantes_semestre_rango_chk" CHECK ("semestre_actual" IS NULL OR "semestre_actual" BETWEEN 1 AND 20);

ALTER TABLE "asignaciones_tutor" ADD CONSTRAINT "asignaciones_tutor_fechas_chk" CHECK ("fecha_fin" IS NULL OR "fecha_fin" >= "fecha_inicio");

ALTER TABLE "periodos_academicos" ADD CONSTRAINT "periodos_academicos_fechas_chk" CHECK ("fecha_fin" > "fecha_inicio");

ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_valor_rango_chk" CHECK ("valor" BETWEEN 0 AND 10);
ALTER TABLE "calificaciones" ADD CONSTRAINT "calificaciones_numero_positivo_chk" CHECK ("numero" >= 1);

ALTER TABLE "alertas_historial_estados" ADD CONSTRAINT "alertas_historial_estados_cambio_chk" CHECK ("estado_anterior" IS DISTINCT FROM "estado_nuevo");

-- Responsable: usuario del sistema o persona externa, exactamente uno.
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_un_responsable_chk" CHECK (num_nonnulls("responsable_id", NULLIF(btrim("responsable_externo"), '')) = 1);
-- Fecha de realizacion y resultado solo existen en intervenciones realizadas.
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_realizada_chk" CHECK (("estado" = 'REALIZADA') = ("fecha_realizada" IS NOT NULL));
ALTER TABLE "intervenciones" ADD CONSTRAINT "intervenciones_resultado_chk" CHECK ("resultado" IS NULL OR "estado" = 'REALIZADA');

-- Una intervencion vinculada a una alerta debe ser del mismo estudiante.
CREATE FUNCTION "satade_intervencion_alerta_mismo_estudiante"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."alerta_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "alertas" a
    WHERE a."id" = NEW."alerta_id" AND a."estudiante_id" = NEW."estudiante_id"
  ) THEN
    RAISE EXCEPTION 'La alerta % no pertenece al estudiante %', NEW."alerta_id", NEW."estudiante_id"
      USING ERRCODE = 'check_violation', CONSTRAINT = 'intervenciones_alerta_estudiante_chk';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "intervenciones_alerta_estudiante_trg"
  BEFORE INSERT OR UPDATE OF "alerta_id", "estudiante_id" ON "intervenciones"
  FOR EACH ROW EXECUTE FUNCTION "satade_intervencion_alerta_mismo_estudiante"();

-- Solo usuarios con rol TUTOR pueden ser tutores de un estudiante.
CREATE FUNCTION "satade_verificar_rol_tutor"() RETURNS trigger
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

CREATE TRIGGER "estudiantes_tutor_rol_trg"
  BEFORE INSERT OR UPDATE OF "tutor_id" ON "estudiantes"
  FOR EACH ROW EXECUTE FUNCTION "satade_verificar_rol_tutor"();

CREATE TRIGGER "asignaciones_tutor_tutor_rol_trg"
  BEFORE INSERT OR UPDATE OF "tutor_id" ON "asignaciones_tutor"
  FOR EACH ROW EXECUTE FUNCTION "satade_verificar_rol_tutor"();
