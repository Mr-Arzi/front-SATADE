// ───────────── Estudiantes (contrato de backend/src/estudiantes/dto) ─────────────
// Las fechas llegan en JSON como cadenas ISO 8601.

/** Enum `NivelRiesgo` de Prisma. */
export type NivelRiesgo = 'BAJO' | 'MEDIO' | 'ALTO';

/** ReferenciaDto / OpcionDto: relación por identificador. */
export interface Referencia {
  id: number;
  nombre: string;
}

export interface RiesgoActual {
  nivel: NivelRiesgo;
  fechaEvaluacion: string;
}

/** EstudianteResumenDto: cada elemento del listado. */
export interface EstudianteResumen {
  id: number;
  matricula: string;
  nombre: string;
  grupo: string;
  activo: boolean;
  carrera: Referencia;
  tutor: Referencia | null;
  /** null si el estudiante no tiene evaluaciones de riesgo. */
  riesgoActual: RiesgoActual | null;
}

/** AsignacionTutorDto: historial de tutores (del más reciente al más antiguo). */
export interface AsignacionTutor {
  id: number;
  tutor: Referencia;
  asignadoPor: Referencia;
  fechaInicio: string;
  /** null: asignación vigente. */
  fechaFin: string | null;
  motivo: string | null;
}

/** EstudianteDetalleDto: GET /estudiantes/:id y respuesta de las escrituras. */
export interface EstudianteDetalle extends EstudianteResumen {
  correoInstitucional: string | null;
  telefono: string | null;
  /** 'AAAA-MM-DD'. */
  fechaNacimiento: string | null;
  semestreActual: number | null;
  fotoUrl: string | null;
  creadoEn: string;
  actualizadoEn: string;
  asignaciones: AsignacionTutor[];
}

export interface MetaPaginacion {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** PaginaEstudiantesDto: GET /estudiantes. */
export interface PaginaEstudiantes {
  data: EstudianteResumen[];
  meta: MetaPaginacion;
}

/** ESTADOS_ESTUDIANTE del backend (solo ADMINISTRADOR y COORDINADOR). */
export type EstadoEstudiante = 'activos' | 'inactivos' | 'todos';

/** ListarEstudiantesQueryDto. */
export interface FiltrosEstudiantes {
  page?: number;
  limit?: number;
  q?: string;
  carreraId?: number | null;
  grupo?: string | null;
  tutorId?: number | null;
  estado?: EstadoEstudiante;
}

/** CrearEstudianteDto (solo los campos que gestiona el formulario actual). */
export interface CrearEstudiante {
  matricula: string;
  nombre: string;
  carreraId: number;
  grupo: string;
  tutorId?: number;
}

/** ActualizarEstudianteDto: edición parcial; no incluye tutor ni estado. */
export type ActualizarEstudiante = Partial<Omit<CrearEstudiante, 'tutorId'>>;

/** AsignarTutorDto: `tutorId: null` deja al estudiante sin tutor. */
export interface AsignarTutor {
  tutorId: number | null;
  motivo?: string;
}

// ───────────────── Catálogos (backend/src/catalogos) ─────────────────

export type CarreraOpcion = Referencia;

export interface TutorOpcion extends Referencia {
  correo: string;
}

// ───────── Historial académico (backend/src/academico/historial) ─────────

export type EstadoPeriodo = 'PLANIFICADO' | 'EN_CURSO' | 'FINALIZADO' | 'CANCELADO';
export type EstadoInscripcion = 'INSCRITA' | 'CURSANDO' | 'APROBADA' | 'REPROBADA' | 'BAJA';

export interface PeriodoReferencia {
  id: number;
  clave: string;
  nombre: string;
  estado: EstadoPeriodo;
  fechaInicio: string;
  fechaFin: string;
}

export interface CalificacionHistorial {
  id: number;
  tipo: string;
  numero: number;
  nombre: string;
  valor: number;
  valorMaximo: number;
  ponderacion: number | null;
  fechaEvaluacion: string | null;
}

export interface ConteoAsistencias {
  sesionesRegistradas: number;
  PRESENTE: number;
  AUSENTE: number;
  RETARDO: number;
  JUSTIFICADA: number;
}

export interface MateriaHistorial {
  inscripcionId: number;
  estado: EstadoInscripcion;
  fechaInscripcion: string;
  fechaBaja: string | null;
  materia: { id: number; clave: string; nombre: string };
  calificaciones: CalificacionHistorial[];
  asistencias: ConteoAsistencias;
}

/** HistorialAcademicoDto: GET /estudiantes/:id/historial-academico. */
export interface HistorialAcademico {
  estudiante: { id: number; nombre: string; matricula: string; carrera: Referencia };
  /** Del periodo más reciente al más antiguo. */
  periodos: { periodo: PeriodoReferencia; materias: MateriaHistorial[] }[];
}

// ─────────────── Alertas (contrato de backend/src/alertas/dto) ───────────────

export type OrigenAlerta = 'AUTOMATICA' | 'MANUAL';
export type EstadoAlerta = 'ABIERTA' | 'EN_SEGUIMIENTO' | 'CERRADA' | 'DESCARTADA';

/** Referencia del estudiante en alertas e intervenciones. */
export interface EstudianteRef {
  id: number;
  matricula: string;
  nombre: string;
  grupo: string;
  activo: boolean;
  carrera: Referencia;
}

export interface AlertaResumen {
  id: number;
  origen: OrigenAlerta;
  estado: EstadoAlerta;
  nivel: NivelRiesgo;
  motivo: string;
  fuenteDeteccion: string | null;
  fechaGeneracion: string;
  actualizadoEn: string;
  evaluacionId: number | null;
  estudiante: EstudianteRef;
  /** null en las alertas automáticas. */
  registradoPor: Referencia | null;
  totalIntervenciones: number;
}

export interface CambioEstadoAlerta {
  id: number;
  estadoAnterior: EstadoAlerta | null;
  estadoNuevo: EstadoAlerta;
  /** null = cambio hecho por el sistema. */
  cambiadoPor: Referencia | null;
  comentario: string | null;
  fecha: string;
}

export interface IndicadorEvaluacion {
  clave: string;
  valor: number;
  umbral: number | null;
  activado: boolean;
  descripcion: string | null;
}

export interface AlertaDetalle extends AlertaResumen {
  historial: CambioEstadoAlerta[];
  evaluacion: {
    id: number;
    nivel: NivelRiesgo;
    fechaEvaluacion: string;
    versionReglas: string;
    indicadores: IndicadorEvaluacion[];
  } | null;
  intervenciones: {
    id: number;
    tipo: Referencia;
    estado: EstadoIntervencion;
    fechaProgramada: string;
    resultado: ResultadoIntervencion | null;
  }[];
}

export interface Pagina<T> {
  data: T[];
  meta: MetaPaginacion;
}

export interface FiltrosAlertas {
  q?: string;
  carreraId?: number | null;
  grupo?: string | null;
  estudianteId?: number | null;
  nivel?: NivelRiesgo | null;
  estado?: EstadoAlerta | null;
  origen?: OrigenAlerta | null;
  page?: number;
  limit?: number;
}

export interface CrearAlerta {
  estudianteId: number;
  motivo: string;
  nivel: NivelRiesgo;
  fuenteDeteccion: string;
  evaluacionId?: number;
}

// ─────────── Intervenciones (contrato de backend/src/intervenciones/dto) ───────────

export type EstadoIntervencion = 'PROGRAMADA' | 'EN_PROCESO' | 'REALIZADA' | 'CANCELADA';
export type ResultadoIntervencion = 'MEJORO' | 'SIN_CAMBIOS' | 'EMPEORO' | 'NO_DETERMINADO';

export interface IntervencionResumen {
  id: number;
  estado: EstadoIntervencion;
  resultado: ResultadoIntervencion | null;
  fechaProgramada: string;
  fechaRealizada: string | null;
  descripcion: string | null;
  tipo: Referencia;
  responsable: Referencia | null;
  responsableExterno: string | null;
  registradoPor: Referencia;
  alerta: {
    id: number;
    motivo: string;
    nivel: NivelRiesgo;
    estado: EstadoAlerta;
    origen: OrigenAlerta;
  } | null;
  estudiante: EstudianteRef;
  totalSeguimientos: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface Seguimiento {
  id: number;
  fecha: string;
  descripcion: string;
  registradoPor: Referencia;
}

export interface IntervencionDetalle extends IntervencionResumen {
  seguimientos: Seguimiento[];
}

export interface FiltrosIntervenciones {
  q?: string;
  estudianteId?: number | null;
  alertaId?: number | null;
  tipoId?: number | null;
  carreraId?: number | null;
  grupo?: string | null;
  estado?: EstadoIntervencion | null;
  resultado?: ResultadoIntervencion | null;
  desde?: string | null;
  hasta?: string | null;
  page?: number;
  limit?: number;
}

export interface CrearIntervencion {
  estudianteId: number;
  tipoId: number;
  fechaProgramada: string;
  alertaId?: number | null;
  responsableId?: number;
  responsableExterno?: string;
  descripcion?: string | null;
}

export type ActualizarIntervencion = Partial<Omit<CrearIntervencion, 'estudianteId'>>;

export interface CambiarEstadoIntervencion {
  estado: EstadoIntervencion;
  fechaRealizada?: string;
  resultado?: ResultadoIntervencion;
  comentario?: string;
}

export interface ResponsableOpcion extends Referencia {
  rol: Rol;
}

// ─────────────── Dashboard y reportes ───────────────

export interface ConteoNiveles {
  ALTO: number;
  MEDIO: number;
  BAJO: number;
  SIN_EVALUACION: number;
}

export interface Dashboard {
  generadoEn: string;
  estudiantes: { activos: number; porNivel: ConteoNiveles };
  alertas: { porEstado: Record<EstadoAlerta, number>; recientes: AlertaResumen[] };
  intervenciones: { porEstado: Record<EstadoIntervencion, number>; proximas: number };
  carrerasConMayorRiesgo: { carrera: Referencia; activos: number; alto: number; medio: number }[];
}

export interface FiltrosReporte {
  carreraId?: number | null;
  grupo?: string | null;
}

export interface EfectividadIntervencion {
  tipo: Referencia;
  total: number;
  realizadas: number;
  estudiantesAtendidos: number;
  mejoraron: number;
  sinCambios: number;
  empeoraron: number;
  noDeterminado: number;
  sinResultado: number;
  pendientes: number;
  canceladas: number;
}

export interface Reporte {
  generadoEn: string;
  filtros: FiltrosReporte;
  estudiantesActivos: number;
  distribucionRiesgo: ConteoNiveles;
  alertasPorPeriodo: {
    periodo: { id: number; clave: string; nombre: string };
    total: number;
    automaticas: number;
    manuales: number;
  }[];
  bajasPorCarrera: { carrera: Referencia; total: number; inactivos: number; porcentaje: number }[];
  factores: { clave: string; etiqueta: string; activados: number; evaluados: number; umbral: number | null }[];
  fuentesAlertasManuales: { fuente: string; total: number }[];
  efectividad: EfectividadIntervencion[];
}

// ─────────────── Autenticación (contrato de backend/src/auth/dto) ───────────────

/** Enum `Rol` de Prisma. */
export type Rol = 'ADMINISTRADOR' | 'COORDINADOR' | 'TUTOR';

/** UsuarioSesionDto: respuesta de GET /auth/profile y `usuario` del login. */
export interface UsuarioSesion {
  id: number;
  nombre: string;
  correo: string;
  rol: Rol;
  iniciales: string;
}

/** LoginRespuestaDto: respuesta de POST /auth/login. */
export interface LoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  /** Vigencia del token en segundos. */
  expiresIn: number;
  usuario: UsuarioSesion;
}

/** ErrorResponse: formato único de los errores de la API (AllExceptionsFilter). */
export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  method: string;
  timestamp: string;
}
