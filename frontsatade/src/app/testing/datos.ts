import { AlertaResumen, IntervencionResumen } from '../models';

/** Datos de prueba con la forma exacta de las respuestas del backend. */
export const estudianteRef = {
  id: 7,
  matricula: 'S7',
  nombre: 'Ana López',
  grupo: '101',
  activo: true,
  carrera: { id: 1, nombre: 'Medicina' },
};

export function alerta(parcial: Partial<AlertaResumen> = {}): AlertaResumen {
  return {
    id: 1,
    origen: 'AUTOMATICA',
    estado: 'ABIERTA',
    nivel: 'ALTO',
    motivo: 'Baja calificación',
    fuenteDeteccion: null,
    fechaGeneracion: '2026-03-16T12:05:00.000Z',
    actualizadoEn: '2026-03-16T12:05:00.000Z',
    evaluacionId: 4,
    estudiante: estudianteRef,
    registradoPor: null,
    totalIntervenciones: 0,
    ...parcial,
  };
}

export function intervencion(parcial: Partial<IntervencionResumen> = {}): IntervencionResumen {
  return {
    id: 10,
    estado: 'PROGRAMADA',
    resultado: null,
    fechaProgramada: '2026-03-20',
    fechaRealizada: null,
    descripcion: 'Metas semanales',
    tipo: { id: 1, nombre: 'Tutoría académica' },
    responsable: { id: 3, nombre: 'Laura Méndez' },
    responsableExterno: null,
    registradoPor: { id: 3, nombre: 'Laura Méndez' },
    alerta: null,
    estudiante: estudianteRef,
    totalSeguimientos: 0,
    creadoEn: '2026-03-16T12:05:00.000Z',
    actualizadoEn: '2026-03-16T12:05:00.000Z',
    ...parcial,
  };
}

export const pagina = <T>(data: T[], total = data.length) => ({
  data,
  meta: { total, page: 1, limit: 10, totalPages: Math.ceil(total / 10) },
});
